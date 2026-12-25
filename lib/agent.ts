import { viewCart } from "./cart.ts";
import {
  reconcileTurnCards,
  type CanonicalDishCard,
  type CanonicalMenuRecord,
} from "./card-sync.ts";
import { parseIndianCurrencyAmount } from "./currency.ts";
import { detectConversationLanguage } from "./language.ts";
import { computeSimulatedStatus } from "./orders.ts";
import { hasAllergenConflict, normalizeAllergen } from "./guardrails.ts";
import { getUsualRecommendation } from "./preferences.ts";
import { buildSystemPrompt } from "./prompt.ts";
import { listOrders, updateUserProfile } from "./store.ts";
import {
  executeCoreTool,
  GEMINI_TOOL_DECLARATIONS,
  type ToolExecutionResult,
} from "./tools.ts";
import type { UserProfile } from "./types.ts";

export interface ChatTurnMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AgentEvent {
  type: "mode" | "tool_start" | "tool_result" | "cards" | "token";
  mode?: "gemini" | "demo";
  tool?: string;
  summary?: string;
  ok?: boolean;
  data?: Record<string, unknown>;
  text?: string;
}

const MAX_TOOL_ROUNDS = 8;
const MAX_HISTORY_MESSAGES = 12;
const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
const GEMINI_TIMEOUT_MS = Math.max(
  1000,
  Number(process.env.GEMINI_TIMEOUT_MS) || 15000
);
const READ_ONLY_TOOLS = new Set(["search_restaurants", "get_menu", "view_cart"]);

interface GeminiPart {
  text?: string;
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
}

interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: GeminiPart[] };
  }>;
  error?: { message?: string };
}

function parseBudgetFromText(text: string): number | undefined {
  if (
    /(?:under|below|within|max|budget|worth|sirf|only|ke\s*andar|se\s*kam|tak|lakh|lac|crore|thousand|haza+r|rs\.?|₹)/i.test(
      text
    )
  ) {
    const parsed = parseIndianCurrencyAmount(text);
    if (parsed.ok && parsed.amount !== undefined) {
      return parsed.amount;
    }
  }

  const postfix =
    /\b(\d[\d,]*)\s*(?:rs\.?|₹|rupaye|rupees)?\s*(?:ke\s*andar|se\s*kam|me|mein|tak|hain|hi)\b/i.exec(
      text
    );
  if (postfix) return Number(postfix[1].replace(/,/g, ""));

  return undefined;
}

const CONTEXTUAL_BUDGET_REF_RE =
  /\b(?:same\s+budget|that\s+budget|same\s+price|same\s+limit|another\s+option|other\s+options?|more\s+options?|alternatives?|cheaper|us\s+hi\s+budget|usi\s+budget|utne\s+(?:hi\s+)?(?:me|mein))\b/i;

/**
 * Resolves an explicit temporary budget for the current turn without mutating
 * the user's saved profile budget. Independent new requests do not inherit a
 * prior temporary budget unless they clearly refer to the previous constraint.
 */
export function resolveTurnBudget(
  userMsgs: string[],
  savedBudget: number
): number | undefined {
  const lastMsg = userMsgs[userMsgs.length - 1]?.trim() ?? "";
  if (!lastMsg) return undefined;

  const explicitCurrent = parseBudgetFromText(lastMsg);
  if (explicitCurrent !== undefined) {
    return Math.min(savedBudget, explicitCurrent);
  }

  const isShortReply = lastMsg.split(/\s+/).length <= 2;
  if (!CONTEXTUAL_BUDGET_REF_RE.test(lastMsg) && !isShortReply) {
    return undefined;
  }

  for (let i = userMsgs.length - 2; i >= 0; i--) {
    const b = parseBudgetFromText(userMsgs[i]);
    if (b !== undefined) {
      return Math.min(savedBudget, b);
    }
  }
  return undefined;
}

const ALLERGEN_SYNONYMS: Record<string, string[]> = {
  peanut: ["peanut", "peanuts", "groundnut", "groundnuts", "moongfali"],
  tree_nut: ["tree nut", "tree nuts", "tree_nut", "almond", "cashew", "walnut", "pistachio"],
  dairy: ["dairy", "milk", "lactose", "paneer", "cheese"],
  gluten: ["gluten", "wheat"],
  soy: ["soy", "soya"],
  egg: ["egg", "eggs", "anda"],
  shellfish: ["shellfish", "prawn", "prawns", "shrimp", "crab"],
};

const ALLERGY_NEGATION_RE =
  /\b(?:don't|do\s+not|doesn't|does\s+not|didn't|did\s+not|never|not|no\s+longer)\s+(?:have\s+(?:a|an|any)?\s*|allergic)|(?:\bno\b[^.!?;,\n]{0,20}\ballerg(?:y|ies|ic)\b)|(?:\ballerg(?:y|ies|ic)\s+(?:nahi|nhi)\b)/i;

const THIRD_PERSON_ALLERGY_RE =
  /\b(?:my\s+(?:friend|brother|sister|mom|dad|mother|father|wife|husband|partner|colleague|cousin|son|daughter|roommate)|a\s+friend|someone\s+else)\s+(?:has|have|is|got)\b/i;

export function parseConversationAllergens(texts: string[]): string[] {
  const found = new Set<string>();
  const clauses = texts
    .flatMap((t) => t.split(/[.!?;,\n]+/))
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);

  for (const clause of clauses) {
    // Skip negations ("I don't have a peanut allergy") and third-person statements ("My friend has a peanut allergy").
    if (ALLERGY_NEGATION_RE.test(clause) || THIRD_PERSON_ALLERGY_RE.test(clause)) {
      continue;
    }
    for (const [canonical, terms] of Object.entries(ALLERGEN_SYNONYMS)) {
      for (const term of terms) {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(
          `(?:\\b${escaped}(?:\\s+(?:se|ki|ka|ko))?(?:\\s+(?:severe|mild|slight|high))?\\s*(?:allergy|allergies|allergic|bilkul\\s+nahi|nahi(?:\\s+chahiye)?|mat|avoid|free)|\\b(?:allergic\\s+to|allergy\\s+to|without|no|bina|free\\s+of|avoid|exclude|skip)\\s+(?:any\\s+)?${escaped}\\b)`,
          "i"
        );
        if (re.test(clause)) {
          found.add(canonical);
          break;
        }
      }
    }
  }
  return Array.from(found);
}

async function resolveEffectiveUser(
  user: UserProfile,
  userMsgs: string[]
): Promise<UserProfile> {
  const extra = parseConversationAllergens(userMsgs);
  if (extra.length === 0) return user;
  const existingNorm = new Set(user.allergens.map(normalizeAllergen));
  const missing = extra.filter((a) => !existingNorm.has(normalizeAllergen(a)));
  const merged = Array.from(new Set([...user.allergens.map(normalizeAllergen), ...extra]));
  if (missing.length > 0) {
    await updateUserProfile(user.id, { allergens: merged });
  }
  return { ...user, allergens: merged };
}

export function isAmbiguousFoodRequest(text: string): boolean {
  const lower = text.trim().toLowerCase().replace(/[.!?।]+$/g, "").trim();
  return (
    /^(something\s+nice|anything|surprise\s+me|kuch\s+bhi|kuch\s+accha|kuch\s+achha(\s+sa\s+khila\s+do)?|kya\s+khau)$/i.test(
      lower
    ) || /\bmake\s+it\s+two\b/i.test(lower)
  );
}

export function isIrrelevantOrInvalidRequest(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (/^[^a-zA-Z0-9\u0900-\u097F]+$/.test(trimmed)) return true;
  if (/^(.)\1{4,}$/i.test(trimmed)) return true;

  const lower = trimmed.toLowerCase();
  const hasFoodOrOrderWord =
    /\b(food|khana|eat|lunch|dinner|breakfast|snack|veg|jain|egg|nonveg|non-veg|spicy|sweet|biryani|dosa|paneer|chicken|salad|soup|noodles|rice|roti|naan|chaat|dessert|menu|restaurant|cart|order|preview|confirm|cancel|track|status|budget|rs|₹|rupaye|hinglish|dish|recommend|usual|repeat|suggest|options|khila|dikhao|dhundho|chahiye)\b/i.test(
      lower
    ) ||
    /\b(R\d{3}|D\d{4})\b/i.test(trimmed) ||
    /[\u0900-\u097F]/.test(trimmed);

  if (hasFoodOrOrderWord) return false;

  if (
    /\b(weather|forecast|cricket|score|stock|bitcoin|crypto|python|javascript|code|math|capital\s+of|president|homework|poem|joke|news|movie|song|translate)\b/i.test(
      lower
    )
  ) {
    return true;
  }

  // Single random/gibberish token with no vowels or >= 8 chars of random letters
  if (/^[bcdfghjklmnpqrstvwxyz]{5,}$/i.test(lower) || lower.length <= 2) {
    return true;
  }

  return true;
}

/**
 * Rule-based demo fallback when GEMINI_API_KEY is not configured.
 * Supports common English and Hinglish ordering intents using the same core tools.
 */
async function runDemoAgent(
  user: UserProfile,
  messages: ChatTurnMessage[],
  emit: (event: AgentEvent) => void
): Promise<string> {
  emit({ type: "mode", mode: "demo" });

  const lastMsg = messages[messages.length - 1]?.content.trim() ?? "";
  const lower = lastMsg.toLowerCase();
  const userMsgs = messages.filter((m) => m.role === "user").map((m) => m.content);
  const lang = detectConversationLanguage(userMsgs);
  const hinglish = lang === "hinglish" || lang === "hindi";

  const runTool = async (
    tool: string,
    args: Record<string, unknown>
  ): Promise<ToolExecutionResult> => {
    emit({ type: "tool_start", tool, summary: `Running ${tool}` });
    const res = await executeCoreTool(user, tool, args);
    emit({
      type: "tool_result",
      tool,
      summary: res.summary,
      ok: res.ok,
      data: res.data,
    });
    if (tool === "search_restaurants" || tool === "get_menu") {
      emit({ type: "cards", tool, data: res.data });
    }
    return res;
  };

  // Ambiguous / vague requests -> ask one short clarifying question
  if (isAmbiguousFoodRequest(lastMsg)) {
    return hinglish
      ? "Veg chahiye ya non-veg? Aur budget kitna rakhein?"
      : "Would you like veg or non-veg, and what budget should I keep in mind?";
  }

  // Invalid or irrelevant off-topic requests -> polite capability explanation, no stale cards
  if (isIrrelevantOrInvalidRequest(lastMsg)) {
    return hinglish
      ? "Main sirf khana dhundhne, menu/allergen check karne, cart manage karne aur order place/track karne me madad kar sakta hoon. Aap kya khana chahenge?"
      : "I can help you discover restaurants, check dietary and allergen rules, manage your cart, and place or track food orders. What would you like to eat?";
  }

  // Cancel order
  if (/\bcancel\b/i.test(lower)) {
    const orders = await listOrders(user.id);
    const latest = orders[0];
    if (!latest) {
      return hinglish
        ? "Abhi koi active order nahi mila."
        : "I could not find an order to cancel.";
    }
    const res = await runTool("cancel_order", { order_id: latest.id });
    return res.ok
      ? `Order ${latest.id} cancelled.`
      : String(res.data.error ?? "Could not cancel order.");
  }

  // Track order
  if (/\b(track|status|kahan|kidhar)\b/i.test(lower)) {
    const orders = await listOrders(user.id);
    const latest = orders[0];
    if (!latest) {
      return hinglish
        ? "Abhi koi order nahi hai track karne ke liye."
        : "You do not have any orders to track yet.";
    }
    const res = await runTool("track_order", { order_id: latest.id });
    return res.ok
      ? `Order ${latest.id} from ${latest.restaurantName} is currently ${String(res.data.status)}.`
      : String(res.data.error ?? "Could not track order.");
  }

  // Place order (after preview)
  if (/\b(place\s+order|confirm|haan\s+order|yes\s+place|order\s+karo)\b/i.test(lower)) {
    const preview = await runTool("preview_order", {});
    if (!preview.ok) {
      return String(preview.data.error ?? "Your cart is empty.");
    }
    const confId = String(preview.data.confirmation_id ?? "");
    const placed = await runTool("place_order", {
      confirmation_id: confId,
      reconfirm_over_limit: true,
    });
    if (!placed.ok) {
      return String(placed.data.error ?? "Could not place order.");
    }
    return hinglish
      ? `Order ${String(placed.data.order_id)} place ho gaya! Status: ${String(placed.data.status)}.`
      : `Order ${String(placed.data.order_id)} placed! Status: ${String(placed.data.status)}.`;
  }

  // Preview order
  if (/\b(preview|checkout|bill)\b/i.test(lower)) {
    const preview = await runTool("preview_order", {});
    if (!preview.ok) {
      return String(preview.data.error ?? "Your cart is empty.");
    }
    return hinglish
      ? `Bill ready hai: Rs ${String(preview.data.total)} (${String(preview.data.restaurant_name)}), ETA ${String(preview.data.delivery_eta_minutes)} min. Order place karne ke liye 'confirm' bolein.`
      : `Order preview ready: Rs ${String(preview.data.total)} from ${String(preview.data.restaurant_name)}, ETA ${String(preview.data.delivery_eta_minutes)} min. Reply 'confirm' to place it.`;
  }

  // View cart
  if (/\b(cart|basket|thela)\b/i.test(lower)) {
    const res = await runTool("view_cart", {});
    const cart = res.data.cart as { items?: unknown[]; subtotal?: number } | undefined;
    if (!cart?.items?.length) {
      return hinglish ? "Aapka cart abhi khali hai." : "Your cart is empty.";
    }
    return hinglish
      ? `Cart me ${cart.items.length} item(s) hain, total Rs ${cart.subtotal}.`
      : `Your cart has ${cart.items.length} item(s) for Rs ${cart.subtotal}.`;
  }

  // View menu for a specific restaurant ID (e.g. from clicking "View menu")
  const restIdMatch = /\b(R\d{3})\b/i.exec(lastMsg);
  if (restIdMatch) {
    const restId = restIdMatch[1].toUpperCase();
    const menu = await runTool("get_menu", { restaurant_id: restId });
    return menu.ok
      ? `Here is the menu for ${String(menu.data.restaurant_name)}. Tap Add on any dish.`
      : String(menu.data.error ?? `Restaurant ${restId} not found.`);
  }

  // View previous orders list
  if (/\b(previous\s+orders|my\s+orders|order\s+history|pichle\s+order)\b/i.test(lower)) {
    const orders = await listOrders(user.id);
    if (orders.length === 0) {
      return hinglish
        ? "Aapne abhi tak koi order place nahi kiya hai."
        : "You have not placed any orders yet.";
    }
    const summary = orders
      .slice(0, 5)
      .map((o) => `${o.restaurantName} (₹${o.totalAmount}, ${computeSimulatedStatus(o)})`)
      .join("; ");
    return hinglish
      ? `Aapke pichle orders: ${summary}.`
      : `Your previous orders: ${summary}.`;
  }

  // Add to cart by explicit dish ID, or ask which dish if ambiguous
  if (/\badd\b.*\b(cart|dish)\b/i.test(lower)) {
    const dishIdMatch = /\b(D\d{4})\b/i.exec(lastMsg);
    if (!dishIdMatch) {
      return hinglish
        ? "Kaunsi dish cart me add karni hai? Dish card par ADD dabaye ya dish ka naam batayein."
        : "Which dish would you like to add to your cart? Tap ADD on any dish card or tell me the dish name.";
    }
    const res = await runTool("add_to_cart", {
      dish_id: dishIdMatch[1].toUpperCase(),
      quantity: 1,
    });
    return res.ok
      ? res.summary
      : String(res.data.error ?? "Could not add dish to cart.");
  }

  // Evidence-based usual recommendation (never auto-places, respects current diet/allergens)
  if (/\b(repeat|usual|previous\s+order)\b/i.test(lower)) {
    const usual = await getUsualRecommendation(user);
    if (!usual.available || !usual.restaurantId) {
      return usual.message;
    }
    await runTool("get_menu", { restaurant_id: usual.restaurantId });
    return usual.message;
  }

  // Search restaurants + show top restaurant's menu
  const cityMatch = /\b(bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai)\b/i.exec(
    lower
  );
  const city = cityMatch
    ? cityMatch[1].toLowerCase() === "bangalore"
      ? "Bengaluru"
      : cityMatch[1][0].toUpperCase() + cityMatch[1].slice(1).toLowerCase()
    : user.city;

  const cuisineMatch =
    /\b(biryani|south indian|north indian|chinese|street food|pizza|chaat)\b/i.exec(
      lower
    );
  const maxPrice = parseBudgetFromText(lower);
  const effectiveUser = await resolveEffectiveUser(user, userMsgs);
  const jainRequested = /\bjain\b/i.test(lower) || effectiveUser.diet === "jain";
  const demoTurnUser: UserProfile = jainRequested
    ? { ...effectiveUser, diet: "jain" }
    : effectiveUser;

  const vegOnly =
    /\bveg\b/i.test(lower) ||
    demoTurnUser.diet === "veg" ||
    demoTurnUser.diet === "jain";

  const searchRes = await runTool("search_restaurants", {
    city,
    cuisine: cuisineMatch?.[1],
    veg_only: vegOnly,
    jain_only: jainRequested,
    open_only: true,
  });

  const restaurants =
    (searchRes.data.restaurants as Array<{ id: string; name: string }>) ?? [];

  if (restaurants.length === 0) {
    if (cuisineMatch) {
      return hinglish
        ? `${city} me abhi koi khula ${cuisineMatch[1]} restaurant nahi mila.`
        : `No open ${cuisineMatch[1]} restaurants found in ${city} right now.`;
    }
    return hinglish
      ? `${city} me abhi koi khula restaurant nahi mila.`
      : `No open restaurants found in ${city}.`;
  }

  // If a budget was given, look for a restaurant with dishes <= maxPrice.
  if (maxPrice !== undefined) {
    let bestInBudget: {
      restaurant: { id: string; name: string };
      dishes: Array<{ price: number }>;
    } | null = null;

    let overallCheapest: {
      restaurant: { id: string; name: string };
      minPrice: number;
      closest: Array<Record<string, unknown>>;
    } | null = null;

    for (const candidate of restaurants) {
      const inBudget = await executeCoreTool(demoTurnUser, "get_menu", {
        restaurant_id: candidate.id,
        max_price: maxPrice,
        jain_only: jainRequested,
      });
      const safeInBudget = filterSafeCardData(inBudget.data, demoTurnUser);
      const orderableInBudget =
        (safeInBudget.dishes as Array<{ price: number }> | undefined) ?? [];
      if (orderableInBudget.length > 0 && !bestInBudget) {
        bestInBudget = { restaurant: candidate, dishes: orderableInBudget };
        break;
      }

      const fullMenu = await executeCoreTool(demoTurnUser, "get_menu", {
        restaurant_id: candidate.id,
        jain_only: jainRequested,
      });
      const safeFull = filterSafeCardData(fullMenu.data, demoTurnUser);
      const allDishes =
        (safeFull.dishes as Array<Record<string, unknown> & { price: number }>) ??
        [];
      if (allDishes.length > 0) {
        const sorted = [...allDishes].sort((a, b) => a.price - b.price);
        const minPrice = sorted[0].price;
        if (!overallCheapest || minPrice < overallCheapest.minPrice) {
          overallCheapest = {
            restaurant: candidate,
            minPrice,
            closest: sorted.slice(0, 3).map((d) => ({
              ...d,
              over_budget_note: `Over Rs ${maxPrice} budget (Rs ${d.price})`,
            })),
          };
        }
      }
    }

    if (bestInBudget) {
      const menuRes = await executeCoreTool(demoTurnUser, "get_menu", {
        restaurant_id: bestInBudget.restaurant.id,
        max_price: maxPrice,
        jain_only: jainRequested,
      });
      const safeCards = filterSafeCardData(menuRes.data, demoTurnUser);
      emit({
        type: "tool_result",
        tool: "get_menu",
        summary: menuRes.summary,
        ok: menuRes.ok,
        data: menuRes.data,
      });
      emit({
        type: "cards",
        tool: "get_menu",
        data: {
          ...safeCards,
          applied_max_price: maxPrice,
        },
      });
      const shown = (safeCards.dishes as Array<{ price: number }>) ?? [];
      const cheapest = shown[0]?.price ?? maxPrice;
      const cuisineLabel = cuisineMatch ? ` ${cuisineMatch[1]}` : "";
      return hinglish
        ? `${city} me Rs ${maxPrice} ke andar${cuisineLabel} ke liye ${shown.length} dish mile (${bestInBudget.restaurant.name} se, shuruat Rs ${cheapest}). Add dabao.`
        : `Found ${shown.length}${cuisineLabel} dish(es) under Rs ${maxPrice} at ${bestInBudget.restaurant.name} (starting at Rs ${cheapest}). Tap Add on any dish.`;
    }

    if (overallCheapest) {
      return hinglish
        ? `Rs ${maxPrice} ke andar koi dish available nahi hai (sabse sasti dish Rs ${overallCheapest.minPrice} ki hai). Kya aap budget badhana chahenge?`
        : `No dishes available within ₹${maxPrice} (cheapest available is ₹${overallCheapest.minPrice}). Would you like to increase your budget?`;
    }
  }

  for (const candidate of restaurants) {
    const menuRes = await executeCoreTool(demoTurnUser, "get_menu", {
      restaurant_id: candidate.id,
      jain_only: jainRequested,
    });
    const safeCards = filterSafeCardData(menuRes.data, demoTurnUser);
    const dishCount = ((safeCards.dishes as unknown[]) ?? []).length;
    if (dishCount === 0) continue;
    emit({
      type: "tool_result",
      tool: "get_menu",
      summary: menuRes.summary,
      ok: menuRes.ok,
      data: menuRes.data,
    });
    emit({
      type: "cards",
      tool: "get_menu",
      data: {
        ...safeCards,
        applied_max_price: demoTurnUser.budget,
      },
    });

    return hinglish
      ? `${city} me ${restaurants.length} khule restaurant mile. ${candidate.name} ki ${dishCount} dishes ye rahi, Add dabao.`
      : `Found ${restaurants.length} open restaurants in ${city}. Showing ${dishCount} dishes from ${candidate.name} — tap Add on any dish.`;
  }

  return hinglish
    ? `${city} me aapke ${demoTurnUser.diet} profile ke hisaab se abhi koi safe dish nahi mili.`
    : `No safe ${demoTurnUser.diet} dishes found in ${city} right now.`;
}

function filterSafeCardData(
  data: Record<string, unknown>,
  user: UserProfile
): Record<string, unknown> {
  if (!Array.isArray(data.dishes)) return data;
  const safeDishes = (
    data.dishes as Array<{ name: string; allergens?: string[]; not_orderable?: boolean }>
  ).filter(
    (d) =>
      !d.not_orderable &&
      !hasAllergenConflict(
        { name: d.name ?? "", allergens: Array.isArray(d.allergens) ? d.allergens : [] },
        user.allergens
      )
  );
  return { ...data, dishes: safeDishes };
}

async function streamGeminiTurn(
  apiKey: string,
  systemPrompt: string,
  contents: GeminiContent[],
  onToken: (text: string) => void
): Promise<{ ok: true; parts: GeminiPart[] } | { ok: false }> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        tools: [{ functionDeclarations: GEMINI_TOOL_DECLARATIONS }],
        generationConfig: {
          temperature: 0.2,
        },
      }),
    }
  );

  if (!response.ok || !response.body) {
    console.warn(`Gemini stream fallback: HTTP ${response.status}`);
    return { ok: false };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const collectedParts: GeminiPart[] = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr || jsonStr === "[DONE]") continue;
      try {
        const chunk = JSON.parse(jsonStr) as GeminiResponse;
        const parts = chunk.candidates?.[0]?.content?.parts ?? [];
        for (const part of parts) {
          collectedParts.push(part);
          if (part.text) {
            onToken(part.text);
          }
        }
      } catch {
        // Ignore partial or non-JSON SSE keepalives.
      }
    }
  }

  return { ok: true, parts: collectedParts };
}

export async function runAgentTurn(
  user: UserProfile,
  messages: ChatTurnMessage[],
  emit: (event: AgentEvent) => void
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return runDemoAgent(user, messages, emit);
  }

  emit({ type: "mode", mode: "gemini" });

  const trimmedMessages = messages.slice(-MAX_HISTORY_MESSAGES);
  const contents: GeminiContent[] = trimmedMessages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const userMsgs = trimmedMessages
    .filter((m) => m.role === "user")
    .map((m) => m.content);
  const effectiveUser = await resolveEffectiveUser(user, userMsgs);
  const requestedBudget = resolveTurnBudget(userMsgs, effectiveUser.budget);
  const detectedLang = detectConversationLanguage(userMsgs);
  const lastUserText = userMsgs[userMsgs.length - 1] ?? "";
  const jainRequested =
    effectiveUser.diet === "jain" || /\bjain\b/i.test(lastUserText);
  const turnUser: UserProfile = {
    ...effectiveUser,
    ...(requestedBudget !== undefined ? { budget: requestedBudget } : {}),
    ...(jainRequested ? { diet: "jain" as const } : {}),
  };
  const systemPrompt = buildSystemPrompt(turnUser, userMsgs);
  const turnToolCache = new Map<string, ToolExecutionResult>();
  const turnMenus: CanonicalMenuRecord[] = [];
  let turnRestaurants: Array<Record<string, unknown>> = [];
  const addedSummaries: string[] = [];
  const failedOps: string[] = [];
  let emptyMenuCount = 0;

  const runCachedTool = async (
    name: string,
    args: Record<string, unknown>
  ): Promise<ToolExecutionResult> => {
    const effectiveArgs = { ...args };
    if (
      requestedBudget !== undefined &&
      (name === "search_restaurants" || name === "get_menu")
    ) {
      effectiveArgs.max_price =
        typeof args.max_price === "number"
          ? Math.min(args.max_price, requestedBudget)
          : requestedBudget;
    }
    if (jainRequested && (name === "search_restaurants" || name === "get_menu")) {
      effectiveArgs.jain_only = true;
    }
    if (READ_ONLY_TOOLS.has(name)) {
      const key = `${name}:${JSON.stringify(effectiveArgs)}`;
      const cached = turnToolCache.get(key);
      if (cached) return cached;
      const res = await executeCoreTool(turnUser, name, effectiveArgs);
      turnToolCache.set(key, res);
      return res;
    }
    return executeCoreTool(turnUser, name, effectiveArgs);
  };

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    let parts: GeminiPart[];
    let streamedRoundText = "";
    try {
      const streamed = await streamGeminiTurn(
        apiKey,
        systemPrompt,
        contents,
        (delta) => {
          streamedRoundText += delta;
          emit({ type: "token", text: delta });
        }
      );
      if (!streamed.ok) {
        return runDemoAgent(user, messages, emit);
      }
      parts = streamed.parts;
    } catch {
      return runDemoAgent(user, messages, emit);
    }

    const functionCalls = parts.filter((p) => p.functionCall);

    if (functionCalls.length === 0) {
      const replyText = streamedRoundText.trim() || "Done.";
      const reconciled = reconcileTurnCards(
        replyText,
        turnMenus,
        turnRestaurants,
        turnUser.budget
      );
      if (reconciled) {
        emit({
          type: "cards",
          tool: reconciled.tool,
          data: reconciled.data,
        });
      }
      return replyText;
    }

    contents.push({ role: "model", parts });

    for (const part of functionCalls) {
      const call = part.functionCall!;
      emit({
        type: "tool_start",
        tool: call.name,
        summary: `Running ${call.name}`,
      });
    }

    // Run independent read-only tool calls in parallel; keep mutations sequential.
    const allReadOnly = functionCalls.every((p) =>
      READ_ONLY_TOOLS.has(p.functionCall!.name)
    );
    const toolResults: Array<{ name: string; result: ToolExecutionResult }> = [];
    if (allReadOnly && functionCalls.length > 1) {
      const resolved = await Promise.all(
        functionCalls.map(async (p) => {
          const call = p.functionCall!;
          return {
            name: call.name,
            result: await runCachedTool(call.name, call.args ?? {}),
          };
        })
      );
      toolResults.push(...resolved);
    } else {
      for (const p of functionCalls) {
        const call = p.functionCall!;
        const result = await runCachedTool(call.name, call.args ?? {});
        toolResults.push({ name: call.name, result });
      }
    }

    const responseParts: GeminiPart[] = [];
    for (const { name, result } of toolResults) {
      if (name === "add_to_cart") {
        if (result.ok) {
          addedSummaries.push(result.summary);
        } else {
          failedOps.push(String(result.data.error ?? result.summary));
        }
      } else if (!result.ok) {
        failedOps.push(`${name}: ${String(result.data.error ?? result.summary)}`);
      }
      emit({
        type: "tool_result",
        tool: name,
        summary: result.summary,
        ok: result.ok,
        data: result.data,
      });

      if (name === "search_restaurants" && Array.isArray(result.data.restaurants)) {
        turnRestaurants = result.data.restaurants as Array<Record<string, unknown>>;
      } else if (name === "get_menu" && result.ok) {
        const safeData = filterSafeCardData(result.data, turnUser);
        if (
          requestedBudget !== undefined &&
          Array.isArray(safeData.dishes)
        ) {
          safeData.dishes = (
            safeData.dishes as Array<Record<string, unknown> & { price: number }>
          ).filter((d) => d.price <= requestedBudget);
        }
        if (
          typeof safeData.restaurant_id === "string" &&
          typeof safeData.restaurant_name === "string" &&
          Array.isArray(safeData.dishes)
        ) {
          turnMenus.push({
            restaurant_id: safeData.restaurant_id,
            restaurant_name: safeData.restaurant_name,
            cuisine:
              typeof safeData.cuisine === "string" ? safeData.cuisine : undefined,
            rating:
              typeof safeData.rating === "number" ? safeData.rating : undefined,
            eta_minutes:
              typeof safeData.eta_minutes === "number"
                ? safeData.eta_minutes
                : undefined,
            is_open:
              typeof safeData.is_open === "boolean"
                ? safeData.is_open
                : undefined,
            dishes: safeData.dishes as CanonicalDishCard[],
          });
        }
      }

      let toolResponseData = result.data;
      if (
        name === "get_menu" &&
        Array.isArray(result.data.dishes) &&
        result.data.dishes.length === 0
      ) {
        emptyMenuCount += 1;
        toolResponseData = {
          ...result.data,
          budget_hint: `No dishes matched within Rs ${turnUser.budget} (${turnUser.diet} diet). Stop searching more menus and tell the user concisely in ${detectedLang}.`,
        };
      }

      responseParts.push({
        functionResponse: {
          name,
          response: toolResponseData,
        },
      });
    }

    if (emptyMenuCount >= 3 && addedSummaries.length === 0) {
      return detectedLang === "hinglish"
        ? `${turnUser.city} mein ₹${turnUser.budget} ke andar aapke ${turnUser.diet} profile ke hisaab se koi matching dish nahi mili. Kya aap budget badhana ya koi aur category dekhna chahenge?`
        : `No matching ${turnUser.diet} dishes were found in ${turnUser.city} within ₹${turnUser.budget}. Would you like to increase your budget or try another category?`;
    }

    contents.push({ role: "user", parts: responseParts });
  }

  if (addedSummaries.length > 0) {
    const cartState = await viewCart(user);
    const items = cartState.cart?.items ?? [];
    const totalQty = items.reduce((sum, i) => sum + i.quantity, 0);
    const subtotal = cartState.cart?.subtotal ?? 0;
    const failNote =
      failedOps.length > 0
        ? ` Some items could not be added: ${failedOps.slice(0, 3).join("; ")}.`
        : "";
    return `Added ${totalQty} item(s) to your cart (${items.length} unique dish(es), subtotal ₹${subtotal}).${failNote} Say 'preview order' when ready to checkout.`;
  }

  if (emptyMenuCount > 0) {
    return detectedLang === "hinglish"
      ? `${turnUser.city} mein ₹${turnUser.budget} ke andar aapke ${turnUser.diet} profile ke hisaab se koi matching dish nahi mili. Kya aap budget badhana ya koi aur category dekhna chahenge?`
      : `No matching ${turnUser.diet} dishes were found in ${turnUser.city} within ₹${turnUser.budget}. Would you like to increase your budget or try another category?`;
  }

  return "I hit the tool step limit for this turn. Please tell me what you would like to do next.";
}
