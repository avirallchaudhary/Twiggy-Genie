import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import {
  appendChatMessage,
  listUserConversations,
} from "../lib/chat-store.ts";

describe("priority 5: chat history persistence and isolation", () => {
  it("persists messages in order and prevents cross-user conversation access", async () => {
    const userA = `usr_chatA_${crypto.randomUUID()}`;
    const userB = `usr_chatB_${crypto.randomUUID()}`;
    const convId = `conv_${crypto.randomUUID()}`;

    const r1 = await appendChatMessage(userA, convId, "Veg biryani", {
      role: "user",
      content: "Find veg biryani",
    });
    assert.equal(r1.ok, true);

    const r2 = await appendChatMessage(userA, convId, "Veg biryani", {
      role: "assistant",
      content: "Here are veg biryani options.",
      traces: [{ tool: "search_restaurants", summary: "Found 2", ok: true }],
    });
    assert.equal(r2.ok, true);

    // User A sees both messages in chronological order
    const listA = await listUserConversations(userA);
    assert.equal(listA.length, 1);
    assert.equal(listA[0].messages.length, 2);
    assert.equal(listA[0].messages[0].content, "Find veg biryani");
    assert.equal(listA[0].messages[1].content, "Here are veg biryani options.");

    // User B cannot read User A's conversation or append to it
    const listB = await listUserConversations(userB);
    assert.equal(listB.length, 0);

    const hijack = await appendChatMessage(userB, convId, "Hack", {
      role: "user",
      content: "Inject",
    });
    assert.equal(hijack.ok, false);
  });
});
