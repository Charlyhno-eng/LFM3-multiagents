import test from "node:test";
import assert from "node:assert/strict";
import { research } from "../server/search.js";
import { weights, localAssessment } from "../server/watch.js";

const question = "Regarde le dernier modèle de Qwen et donne ton avis.";
const team = { goal: "Veille", agents: [{ role: "Linux 16 Go de RAM" }] };
const file = (path, size = 19 * 2 ** 30) => ({ type: "file", path, size });
const base = "Qwen/Test-2_5";
const card = [
  "Test 2.5 is an example of a 24B-A2B MoE architecture designed for an illustrative test of technical model research.",
  "An optimized memory footprint (26 → 7.58 GiB) and decision latency from 2.28 s to 0.88 s on M4 iPad.",
  "Evaluation scoring 70 on DemoEval, 40 on Other, surpassing Model-A (64), Model-B (32), respectively.",
  "| On-Device Inference | llama.cpp |",
  "title={Test 1.5: introduction}",
].join("\n");
async function run(fail = false) {
  const urls = [];
  const data = await research(
    null,
    AbortSignal.timeout(3000),
    question,
    () => {},
    async (url) => {
      urls.push(url);
      if (url.includes("author="))
        return Response.json([
          { id: base, tags: ["license:mit"] },
          { id: base + "-GGUF", tags: [] },
        ]);
      if (url.includes("Test-2_5/raw")) return new Response(card);
      if (fail) return new Response("", { status: 404 });
      if (url.includes("/tree/main"))
        return Response.json([
          file("other-Q4_K_M.gguf"),
          file("Test-2_5-Q4_K_M.gguf"),
        ]);
      return new Response(
        "Test 1.5 is a small model with a total of 8B parameters.",
      );
    },
  );
  assert.ok(
    urls.every(
      (u) => !u.includes("Linux") && !u.includes("16") && !u.endsWith(".gguf"),
    ),
  );
  return data;
}
test("Factual decision separates weights, device memory and vendor benchmarks", async () => {
  const data = await run();
  const report = localAssessment(data, question, team).join(" ");
  for (const re of [
    /Je déconseille/,
    /19,00 Gio/,
    /16 Go/,
    /7,58 Gio annoncés sur M4 iPad/,
    /70 contre 64 pour Model-A/,
    /8 milliards/,
    /24 milliards/,
    /2 milliards actifs/,
    /mit/,
  ])
    assert.match(report, re);
  for (const [, n] of report.matchAll(/\[(\d+)\]/g))
    assert.ok(data.hits[n - 1]);
  assert.doesNotMatch(
    localAssessment(data, "32 Go de RAM", team).join(" "),
    /Je déconseille/,
  );
  assert.doesNotMatch(
    localAssessment(data, "16 Go de RAM ou 32 Go de RAM", team).join(" "),
    /Je déconseille/,
  );
});
test("Missing tree and prior card never imply a fit or previous size", async () => {
  const data = await run(true);
  const report = localAssessment(data, question, team).join(" ");
  assert.match(report, /n’a pas pu être vérifiée/);
  assert.doesNotMatch(report, /Je déconseille|8 milliards/);
});
test("Reject shards, projectors and ambiguous files", () => {
  for (const fs of [
    [file("x-Q4_K_M-00001-of-00002.gguf")],
    [file("mmproj-Q4_K_M.gguf")],
    [file("a-Q4_K_M.gguf"), file("b-Q4_K_M.gguf")],
  ])
    assert.equal(weights(fs, base), undefined);
});
import { followupCatalog } from "../server/watch.js";
test("Follow-up hardware requests only reuse complete public evidence in scope", async () => {
  const search = await run();
  const ask = "Et avec 32 Go de RAM ?";
  const first = { agent: "user", search };
  const answer = { final: true };
  const lookup = (q, a, contextStart = 0) =>
    followupCatalog({ messages: [q, a], contextStart }, ask);
  assert.equal(lookup(first, answer).reused, true);
  assert.equal(lookup(first, answer, 2), undefined);
  assert.equal(lookup({ ...first, target: "private" }, answer), undefined);
  assert.equal(lookup(first, { ...answer, partial: true }), undefined);
  assert.equal(lookup({ ...first, interruption: true }, answer), undefined);
});
import { reviewOpinion } from "../server/watch.js";
test("Remove unsupported privacy promises and recalculate follow-up headroom", async () => {
  const data = await run();
  const text = "Ce modèle est plus réactif et plus privé [1].";
  assert.equal(reviewOpinion(text, data), "");
  data.hits[0].text = "Full-duplex video and audio with tool use";
  assert.match(reviewOpinion(text, data), /assistance à distance/);
  const followup = localAssessment(
    { ...data, reused: true },
    "Et avec 32 Go ?",
    team,
  ).join(" ");
  assert.match(followup, /13,00 Gio/);
  assert.doesNotMatch(followup, /Je déconseille/);
});
