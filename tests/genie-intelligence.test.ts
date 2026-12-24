import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isAmbiguousFoodRequest,
  isIrrelevantOrInvalidRequest,
  runAgentTurn,
  type AgentEvent,
} from "../lib/agent.ts";
import {
  detectConversationLanguage,
  detectMessageLanguage,
} from "../lib/language.ts";
import { buildSystemPrompt } from "../lib/prompt.ts";
import type { UserProfile } from "../lib/types.ts";

const sampleUser: UserProfile = {
  id: "usr_lang_test",
  email: "lang@test.local",
  name: "Test User",
  address: "MG Road",
  city: "Bengaluru",
  diet: "veg",
  allergens: ["peanut"],
  budget: 500,
  createdAt: new Date().toISOString(),
};

describe("Hinglish detection, clarification, and invalid query handling", () => {
  it("detects Hinglish, Devanagari Hindi, and English accurately", () => {
    assert.equal(
      detectMessageLanguage("Mujhe ₹300 ke andar spicy veg khana chahiye."),
      "hinglish"
    );
    assert.equal(
      detectMessageLanguage("Bengaluru mein paneer options dikhao."),
      "english"
    );
    assert.equal(
      detectMessageLanguage("मुझे 300 के अंदर वेज खाना चाहिए।"),
      "hindi"
    );
  });

  it("preserves Hinglish across short multi-turn follow-up messages", () => {
    const lang = detectConversationLanguage([
      "Mujhe ₹300 ke andar veg khana chahiye",
      "confirm",
    ]);
    assert.equal(lang, "hinglish");
    const prompt = buildSystemPrompt(sampleUser, [
      "Mujhe ₹300 ke andar veg khana chahiye",
      "confirm",
    ]);
    assert.match(prompt, /detected=hinglish/);
  });

  it("asks one clarifying question for ambiguous requests without returning cards", async () => {
    assert.equal(isAmbiguousFoodRequest("Kuch achha sa khila do."), true);
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const events: AgentEvent[] = [];
      const reply = await runAgentTurn(
        sampleUser,
        [{ role: "user", content: "Kuch achha sa khila do" }],
        (ev) => events.push(ev)
      );
      assert.match(reply, /veg|non-veg|budget/i);
      assert.equal(events.some((e) => e.type === "cards"), false);
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }
  });

  it("handles irrelevant or gibberish queries politely without stale cards", async () => {
    assert.equal(isIrrelevantOrInvalidRequest("What is the weather in Tokyo?"), true);
    assert.equal(isIrrelevantOrInvalidRequest("!!!???"), true);
    assert.equal(isIrrelevantOrInvalidRequest("asdfghjkl"), true);

    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const events: AgentEvent[] = [];
      const reply = await runAgentTurn(
        sampleUser,
        [{ role: "user", content: "What is the weather in Tokyo?" }],
        (ev) => events.push(ev)
      );
      assert.match(reply, /restaurants|orders/i);
      assert.equal(events.some((e) => e.type === "cards"), false);
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }
  });
});
