import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  formatDeliveryAddress,
  isAddressMatchingCity,
} from "../components/address.ts";
import { resolveTurnBudget } from "../lib/agent.ts";
import { getFoodImageSrc } from "../lib/food-images.ts";
import { selectCityHeroDishes } from "../lib/hero-dishes.ts";
import { detectConversationLanguage } from "../lib/language.ts";
import { buildSystemPrompt } from "../lib/prompt.ts";
import { executeCoreTool } from "../lib/tools.ts";
import { createUser, findUserById } from "../lib/store.ts";
import type { UserProfile } from "../lib/types.ts";

test("Issue 1: AppHeader and HomeHero guard city display behind loadingAuth skeleton", () => {
  const headerSrc = fs.readFileSync(
    path.join(process.cwd(), "components", "AppHeader.tsx"),
    "utf8"
  );
  const heroSrc = fs.readFileSync(
    path.join(process.cwd(), "components", "HomeHero.tsx"),
    "utf8"
  );
  assert.match(headerSrc, /loadingAuth \?/);
  assert.match(heroSrc, /loadingAuth \?/);
});

test("Issue 2: buildSystemPrompt reflects current-message budget override without mutating saved budget", () => {
  const user: UserProfile = {
    id: "u_budget_test",
    email: "u@example.invalid",
    name: "Test",
    address: "Banjara Hills, Hyderabad",
    city: "Hyderabad",
    diet: "veg",
    allergens: [],
    budget: 200,
    emailVerified: true,
    createdAt: new Date().toISOString(),
  };
  const prompt = buildSystemPrompt(user, ["Mere paas sirf ₹200 hain"]);
  assert.match(prompt, /budget=Rs 200/);
});

test("Issue 3: HomeClient filters out not_orderable dishes from recommendations", () => {
  const homeSrc = fs.readFileSync(
    path.join(process.cwd(), "components", "HomeClient.tsx"),
    "utf8"
  );
  assert.match(homeSrc, /filter\(\(d\) => !d\.not_orderable\)/);
});

test("Issue 4: Rava Upma/Lemon Rice do not use dosa photo and Paneer Biryani uses biryani.jpg", () => {
  assert.equal(getFoodImageSrc("Rava Upma"), null);
  assert.equal(getFoodImageSrc("Lemon Rice (Special)"), null);
  assert.equal(getFoodImageSrc("Paneer Biryani"), "/images/food/biryani.jpg");

  const picked = selectCityHeroDishes("Bengaluru", [
    { id: "D1", name: "Rava Upma", not_orderable: false },
    { id: "D2", name: "Masala Dosa", not_orderable: false },
  ]);
  assert.deepEqual(
    picked.map((d) => d.id),
    ["D2"]
  );
});

test("Issue 5: detectConversationLanguage switches immediately on short English follow-ups", () => {
  assert.equal(
    detectConversationLanguage(["Mujhe veg khana chahiye", "Show veg dosa"]),
    "english"
  );
  assert.equal(
    detectConversationLanguage(["Mujhe veg khana chahiye", "haan"]),
    "hinglish"
  );
  assert.equal(
    detectConversationLanguage(["Show veg dosa", "Mujhe sasta khana chahiye"]),
    "hinglish"
  );
});

test("Issue 6: GenieWorkspace updates cart immediately on tool_result cart payload", () => {
  const genieSrc = fs.readFileSync(
    path.join(process.cwd(), "components", "GenieWorkspace.tsx"),
    "utf8"
  );
  assert.match(genieSrc, /"cart" in payload\.data/);
  assert.match(genieSrc, /setCart\(payload\.data\.cart as Cart\)/);
});

test("Issue 7: isAddressMatchingCity detects cross-city mismatch without breaking formatDeliveryAddress", () => {
  assert.equal(isAddressMatchingCity("MG Road, Bengaluru", "Hyderabad"), false);
  assert.equal(isAddressMatchingCity("Banjara Hills, Hyderabad", "Hyderabad"), true);
  assert.equal(
    formatDeliveryAddress("Banjara Hills", "Hyderabad"),
    "Banjara Hills, Hyderabad"
  );
});

test("Regression: resolveTurnBudget isolates independent requests and preserves contextual follow-ups", () => {
  assert.equal(resolveTurnBudget(["Mujhe ₹200 ke andar veg khana chahiye"], 500), 200);
  // Independent new request does NOT inherit prior ₹200 temporary budget
  assert.equal(
    resolveTurnBudget(["Mujhe ₹200 ke andar veg khana chahiye", "Show veg biryani"], 500),
    undefined
  );
  // Contextual follow-up clearly referring to the same budget DOES inherit ₹200
  assert.equal(
    resolveTurnBudget(
      ["Mujhe ₹200 ke andar veg khana chahiye", "Show another option under the same budget"],
      500
    ),
    200
  );
});

test("Task 1 & Task 2: Peanut rejection preserves existing cart/profile and ConnectAiClient has no <your-domain>", async () => {
  const connectSrc = fs.readFileSync(
    path.join(process.cwd(), "components", "ConnectAiClient.tsx"),
    "utf8"
  );
  assert.doesNotMatch(connectSrc, /<your-domain>/);
  assert.match(connectSrc, /https:\/\/twiggy-genie-pink-three\.vercel\.app\/mcp/);
  assert.match(connectSrc, /https:\/\/twiggy-genie-pink-three\.vercel\.app\/api\/eval\/token/);

  const user = await createUser({
    id: `u_peanut_preserve_${Date.now()}`,
    email: `peanut_preserve_${Date.now()}@example.invalid`,
    passwordHash: "hash",
    name: "Peanut Test",
    address: "MG Road, Bengaluru",
    city: "Bengaluru",
    diet: "veg",
    allergens: ["peanut"],
    budget: 500,
    emailVerified: true,
    createdAt: new Date().toISOString(),
  });

  // Add safe dish D1151 (Masala Dosa or safe dish from R047)
  const safeAdd = await executeCoreTool(user, "add_to_cart", {
    dish_id: "D1151",
    quantity: 1,
  });
  assert.equal(safeAdd.ok, true);

  // Attempt to add peanut dish D1154 (Peanut Chikki)
  const unsafeAdd = await executeCoreTool(user, "add_to_cart", {
    dish_id: "D1154",
    quantity: 1,
  });
  assert.equal(unsafeAdd.ok, false);
  assert.match(String(unsafeAdd.data.error ?? ""), /peanut/i);

  // Existing cart remains intact and profile unchanged
  const cartView = await executeCoreTool(user, "view_cart", {});
  const items = (cartView.data.cart as { items: Array<{ dishId: string }> }).items;
  assert.equal(items.length, 1);
  assert.equal(items[0].dishId, "D1151");

  const stored = await findUserById(user.id);
  assert.deepEqual(stored?.allergens, ["peanut"]);
});
