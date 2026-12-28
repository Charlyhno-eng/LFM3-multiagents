import test from "node:test";
import assert from "node:assert/strict";
import { complete } from "../server/engine.js";

test("Free text continues through multiple context windows until completion", async () => {
  const parts = ["An opening ", "and a middle ", "and an ending."];
  let index = 0;
  const text = await complete("Tell a story.", async (prompt) => {
    assert.match(prompt, /Tell a story/);
    if (index) assert(prompt.endsWith(parts[index - 1]));
    return { text: parts[index++], limited: index < parts.length };
  });
  assert.equal(text, parts.join(""));
  assert.equal(index, 3);
});
test("Cancellation interrupts a continuation", async () => {
  let calls = 0;
  await assert.rejects(
    complete("Continue", async () => {
      if (calls++) throw new Error("Stopped");
      return { text: "start", limited: true };
    }),
    /Stopped/,
  );
});
