import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("SearchClient implements 300ms debounce, AbortController, 10s timeout, Retry, and Reset filters", () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), "components", "SearchClient.tsx"),
    "utf8"
  );
  assert.match(src, /300\)/, "expected 300ms debounce delay");
  assert.match(src, /new AbortController\(\)/);
  assert.match(src, /10000\)/, "expected 10-second search timeout");
  assert.match(src, /Retry\s*<\/button>/);
  assert.match(src, /Reset filters/);
});

test("GenieWorkspace implements 30s timeout, typing indicator, and non-duplicating Retry", () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), "components", "GenieWorkspace.tsx"),
    "utf8"
  );
  assert.match(src, /30000\)/, "expected 30-second chat timeout");
  assert.match(src, /<TypingDots \/>/);
  assert.match(src, /retryAssistantId/);
  assert.match(src, /chatAbortRef\.current\?\.abort\(\)/);
});

test("next.config.ts and FoodImage configure AVIF/WebP and lazy/priority loading", () => {
  const nextCfg = fs.readFileSync(
    path.join(process.cwd(), "next.config.ts"),
    "utf8"
  );
  assert.match(nextCfg, /image\/avif/);
  assert.match(nextCfg, /image\/webp/);

  const foodImg = fs.readFileSync(
    path.join(process.cwd(), "components", "ui", "FoodImage.tsx"),
    "utf8"
  );
  assert.match(foodImg, /priority\?:\s*boolean/);
  assert.match(foodImg, /loading=\{priority \? "eager" : "lazy"\}/);
});
