import { getRestaurantById } from "./data.ts";
import { computeSimulatedStatus } from "./orders.ts";
import { buildSystemPrompt } from "./prompt.ts";
import { listOrders } from "./store.ts";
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
const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
const GEMINI_TIMEOUT_MS = Math.max(
  1000,
  Number(process.env.GEMINI_TIMEOUT_MS) || 15000
);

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

function isHinglish(text: string): boolean {
  return /\b(me|mein|karo|dhundho|batao|dikhao|chahiye|mera|kya|hai|haan|nahi|khana|kuch|andar|tak|rupaye|sabse|sasti|liye|order\s+kar|add\s+kar)\b/i.test(
    text
  );
}

function parseBudgetFromText(text: string): number | undefined {
  const prefix =
    /(?:under|below|within|max)\s*(?:rs\.?|₹)?\s*(\d+)/i.exec(text);
  if (prefix) return Number(prefix[1]);

  const postfix =
    /\b(\d+)\s*(?:rs\.?|₹|rupaye|rupees)?\s*(?:ke\s*andar|se\s*kam|me|mein|tak)\b/i.exec(
      text
    );
  if (postfix) return Number(postfix[1]);

  return undefined;
}

const KNOWN_ALLERGENS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
];

function parseExcludedAllergens(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const a of KNOWN_ALLERGENS) {
    const label = a.replace(/_/g, " ");
    if (
      new RegExp(`(?:without|no|bina|free\\s+of)\\s+${label}s?`, "i").test(
        lower
      )
    ) {
      found.push(a);
    }
  }
  return found;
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
  const hinglish = isHinglish(lastMsg);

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
  if (
    /^(something\s+nice|anything|surprise\s+me|kuch\s+bhi|kuch\s+accha)$/i.test(
      lower
    ) ||
    /\bmake\s+it\s+two\b/i.test(lower)
  ) {
    return hinglish
      ? "Kaunsi cuisine ya dish chahiye? Jaise veg biryani, dosa, ya kuch Rs 300 ke andar?"
      : "What kind of food are you in the mood for — for example, dosa, biryani, or something under Rs 300?";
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

  // Repeat usual order -> use last order's restaurant in the same city, or return honest empty state
  if (/\b(repeat|usual|previous\s+order)\b/i.test(lower)) {
    const orders = await listOrders(user.id);
    const sameCityOrder = orders.find(
      (o) =>
        getRestaurantById(o.restaurantId)?.city.toLowerCase() ===
        user.city.toLowerCase()
    );
    const prev = sameCityOrder ?? orders[0];
    if (!prev) {
      return hinglish
        ? "Aapka koi pichla order nahi mila. Pehle kuch search karke order karein."
        : "You have no previous orders yet. Ask me to find food nearby to place your first order.";
    }
    const menu = await runTool("get_menu", { restaurant_id: prev.restaurantId });
    if (menu.ok) {
      const lastItems = prev.items.map((i) => `${i.dishName} x${i.quantity}`).join(", ");
      return hinglish
        ? `Aapka usual order (${lastItems}) ${prev.restaurantName} se tha. Menu ye raha, Add dabao.`
        : `Your previous order (${lastItems}) was from ${prev.restaurantName}. Here is the menu — tap Add.`;
    }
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
  const extraAllergens = parseExcludedAllergens(lower);
  const effectiveUser: UserProfile =
    extraAllergens.length > 0
      ? {
          ...user,
          allergens: Array.from(new Set([...user.allergens, ...extraAllergens])),
        }
      : user;

  const vegOnly =
    /\bveg\b/i.test(lower) || user.diet === "veg" || user.diet === "jain";

  const searchRes = await runTool("search_restaurants", {
    city,
    cuisine: cuisineMatch?.[1],
    veg_only: vegOnly,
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
      const inBudget = await executeCoreTool(effectiveUser, "get_menu", {
        restaurant_id: candidate.id,
        max_price: maxPrice,
      });
      const inBudgetDishes =
        (inBudget.data.dishes as Array<{ price: number; not_orderable?: boolean }>) ?? [];
      const orderableInBudget = inBudgetDishes.filter((d) => !d.not_orderable);
      if (orderableInBudget.length > 0 && !bestInBudget) {
        bestInBudget = { restaurant: candidate, dishes: orderableInBudget };
        break;
      }

      const fullMenu = await executeCoreTool(effectiveUser, "get_menu", {
        restaurant_id: candidate.id,
      });
      const allDishes =
        (fullMenu.data.dishes as Array<Record<string, unknown> & { price: number }>) ??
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
      const menuRes = await executeCoreTool(effectiveUser, "get_menu", {
        restaurant_id: bestInBudget.restaurant.id,
        max_price: maxPrice,
      });
      emit({
        type: "tool_result",
        tool: "get_menu",
        summary: menuRes.summary,
        ok: menuRes.ok,
        data: menuRes.data,
      });
      emit({ type: "cards", tool: "get_menu", data: menuRes.data });
      const shown = (menuRes.data.dishes as Array<{ price: number }>) ?? [];
      const cheapest = shown[0]?.price ?? maxPrice;
      const cuisineLabel = cuisineMatch ? ` ${cuisineMatch[1]}` : "";
      return hinglish
        ? `${city} me Rs ${maxPrice} ke andar${cuisineLabel} ke liye ${shown.length} dish mile (${bestInBudget.restaurant.name} se, shuruat Rs ${cheapest}). Add dabao.`
        : `Found ${shown.length}${cuisineLabel} dish(es) under Rs ${maxPrice} at ${bestInBudget.restaurant.name} (starting at Rs ${cheapest}). Tap Add on any dish.`;
    }

    if (overallCheapest) {
      return hinglish
        ? `Rs ${maxPrice} ke andar koi dish available nahi hai (sabse sasti dish Rs ${overallCheapest.minPrice} ki hai). Apna budget badhakar try karein.`
        : `No dishes available within ₹${maxPrice}. Try increasing your budget.`;
    }
  }

  const chosen = restaurants[0];
  const menuRes = await executeCoreTool(effectiveUser, "get_menu", {
    restaurant_id: chosen.id,
  });
  emit({
    type: "tool_result",
    tool: "get_menu",
    summary: menuRes.summary,
    ok: menuRes.ok,
    data: menuRes.data,
  });
  emit({ type: "cards", tool: "get_menu", data: menuRes.data });
  const dishCount = ((menuRes.data.dishes as unknown[]) ?? []).length;

  return hinglish
    ? `${city} me ${restaurants.length} khule restaurant mile. ${chosen.name} ki ${dishCount} dishes ye rahi, Add dabao.`
    : `Found ${restaurants.length} open restaurants in ${city}. Showing ${dishCount} dishes from ${chosen.name} — tap Add on any dish.`;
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

  const contents: GeminiContent[] = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const systemPrompt = buildSystemPrompt(user);

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    let json: GeminiResponse;
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            tools: [{ functionDeclarations: GEMINI_TOOL_DECLARATIONS }],
          }),
        }
      );

      if (!response.ok) {
        // Fall back to demo mode if Gemini quota/key fails so chat stays usable.
        return runDemoAgent(user, messages, emit);
      }

      json = (await response.json()) as GeminiResponse;
    } catch {
      return runDemoAgent(user, messages, emit);
    }

    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const functionCalls = parts.filter((p) => p.functionCall);

    if (functionCalls.length === 0) {
      const replyText = parts
        .map((p) => p.text ?? "")
        .join("")
        .trim();
      return replyText || "Done.";
    }

    contents.push({ role: "model", parts });

    const responseParts: GeminiPart[] = [];
    for (const part of functionCalls) {
      const call = part.functionCall!;
      const toolArgs = call.args ?? {};
      emit({
        type: "tool_start",
        tool: call.name,
        summary: `Running ${call.name}`,
      });

      const result = await executeCoreTool(user, call.name, toolArgs);
      emit({
        type: "tool_result",
        tool: call.name,
        summary: result.summary,
        ok: result.ok,
        data: result.data,
      });

      if (call.name === "search_restaurants" || call.name === "get_menu") {
        emit({ type: "cards", tool: call.name, data: result.data });
      }

      responseParts.push({
        functionResponse: {
          name: call.name,
          response: result.data,
        },
      });
    }

    contents.push({ role: "user", parts: responseParts });
  }

  return "I hit the tool step limit for this turn. Please tell me what you would like to do next.";
}
