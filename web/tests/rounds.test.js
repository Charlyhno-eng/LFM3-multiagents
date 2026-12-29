import { test } from "node:test";
import assert from "node:assert/strict";
import {
  budget,
  iterate,
  checkLength,
  compressPrompt,
  compressionGrammar,
} from "../server/rounds.js";
import { estimate } from "../server/resources.js";

test("Direct and single-agent auto skip reviews, deep runs cover individual requests", () => {
  assert.equal(budget("auto", 8, 1).max, 1);
  assert.equal(budget("direct", 8, 4).max, 1);
  assert.equal(budget("auto", 8, 2).min, 2);
  assert.equal(budget("deep", 8, 1).min, 3);
  for (const n of [null, 2, 3.5, "8", 101])
    assert.throws(() => budget("deep", n, 1));
  assert.throws(() => budget("oops", 5, 2));
});
test("Review passes current drafts to the next round until the issue is resolved", async () => {
  const log = [];
  const results = await iterate(
    budget("auto", 10, 2),
    async (n, prev, feedback) => {
      if (n > 1) {
        assert.deepEqual(prev, ["A" + (n - 1), "B" + (n - 1)]);
        assert.equal(feedback, "fix " + (n - 1));
      }
      return ["A" + n, "B" + n];
    },
    async ([a], required) => {
      assert.equal(required, a === "A1");
      return a === "A4" ? "" : "fix " + a.slice(1);
    },
    (r) => log.push(r),
  );
  assert.deepEqual(results, ["A4", "B4"]);
  assert.equal(log.at(-1).reason, "Review passed");
  assert.equal(log.length, 4);
});
test("Repeated cycles and the requested limit stop unattended runs", async () => {
  for (const repeat of [true, false]) {
    const log = [];
    await iterate(
      budget("deep", 100, 2),
      async (n) => [String(repeat ? n % 2 : n)],
      async () => "retry",
      (r) => log.push(r),
    );
    assert.equal(log.length, repeat ? 3 : 100);
    assert.equal(log.at(-1).reason, repeat ? "Repeated work" : "Round limit");
  }
});
test("Automatic capacity reserves desktop headroom and responds to other apps", () => {
  const host = {
    cpu: 8,
    idle: 7.8,
    limit: 16 * 2 ** 30,
    available: 10 * 2 ** 30,
    modelBytes: 2 ** 30,
    running: 0,
    preference: "auto",
  };
  const capacity = (changes) => estimate({ ...host, ...changes });
  assert.equal(capacity({}).recommended, 2);
  assert.equal(capacity({ idle: 4 }).effective, 1);
  assert.equal(capacity({ idle: 0 }).effective, 1);
  assert.equal(capacity({ cpu: 2, idle: 2 }).effective, 1);
  assert.equal(capacity({ modelBytes: 0 }).effective, 0);
  assert.equal(capacity({ running: 2, idle: 3 }).additional, 0);
  assert.equal(capacity({ available: 3.5 * 2 ** 30 }).effective, 1);
  assert.equal(capacity({ available: 3 * 2 ** 30 }).effective, 0);
  assert.equal(capacity({ preference: 4 }).effective, 4);
  assert.equal(
    capacity({ preference: 4, available: 3.5 * 2 ** 30 }).effective,
    1,
  );
});

test("Only explicit overall word ceilings trigger a correction", () => {
  const text = "**L’invitation** de Jean-Paul !";
  for (const q of [
    "Deux phrases.",
    "en 2 mots par ligne",
    "2 mots maximum par ligne",
    "2 mots par personne",
    "at most 3 words",
    "3 mots max.",
    "en 3 mots maximum",
    "2 mots minimum",
    "2 mots maximum ou 5 mots max",
  ])
    assert.equal(checkLength(q, text, "French"), "");
  for (const q of [
    "au plus 2 mots",
    "2 mots maximum",
    "moins de 3 mots",
    "en 2 mots max.",
    "maximum de 2 mots",
  ])
    assert.match(checkLength(q, text, "French"), /3 mots.*2 mots maximum/);
  assert.match(checkLength("at most 2 words", text, "English"), /3 words/);
});
test("A demanding single-recipient question also gets automatic review", () => {
  assert.equal(
    budget("auto", 8, 1, "Analyse les contraintes du cahier des charges").min,
    2,
  );
});
test("Tightening a word limit retains the request and a bounded source", () => {
  const input = "Écris une annonce en 24 mots maximum.";
  const prompt = compressPrompt(
    input,
    "Début" + "texte ".repeat(1200) + "Fin",
    "French",
  );
  assert(prompt.includes(input));
  assert.match(prompt, /Début.*Fin/);
  assert.match(prompt, /moins de 20 mots/);
  assert(prompt.length < 4600);
});
test("Compression grammar is only applied to short, unstructured text", () => {
  assert.match(compressionGrammar("24 mots maximum"), /\{0,23\}/);
  for (const q of [
    "en trois puces, 24 mots maximum",
    "at most 24 words in JSON",
    "200 mots maximum",
    "Pas de limite",
  ])
    assert.equal(compressionGrammar(q), "");
});
