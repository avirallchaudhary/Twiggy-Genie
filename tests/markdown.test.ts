import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseMarkdownBlocks } from "../lib/markdown.ts";

describe("safe Markdown parser", () => {
  it("parses bold, bullet lists, numbered lists, and paragraphs", () => {
    const blocks = parseMarkdownBlocks(
      "Here is **Masala Dosa**:\n- Price: **₹150**\n- Veg\n\n1. Preview\n2. Place"
    );
    assert.equal(blocks[0]?.type, "paragraph");
    assert.equal(blocks[1]?.type, "ul");
    assert.equal(blocks[2]?.type, "ol");
    if (blocks[0]?.type === "paragraph") {
      assert.equal(blocks[0].segments[1]?.type, "bold");
      assert.equal(blocks[0].segments[1]?.text, "Masala Dosa");
    }
  });

  it("keeps HTML-like content as literal text nodes without executing or stripping", () => {
    const blocks = parseMarkdownBlocks("<script>alert(1)</script> **safe**");
    assert.equal(blocks[0]?.type, "paragraph");
    if (blocks[0]?.type === "paragraph") {
      assert.equal(blocks[0].segments[0]?.type, "text");
      assert.equal(blocks[0].segments[0]?.text, "<script>alert(1)</script> ");
      assert.equal(blocks[0].segments[1]?.type, "bold");
    }
  });
});
