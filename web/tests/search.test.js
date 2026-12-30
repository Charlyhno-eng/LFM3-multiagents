import { test } from "node:test";
import assert from "node:assert/strict";
import { search, research, htmlResults } from "../server/search.js";
test("HTML snippets decode redirect links and reject unsafe protocols", () => {
  const hit = (url) =>
    `<a rel="nofollow" class="result__a" href="${url}">A &amp; B</a><a class="result__snippet">An <b>example</b></a>`;
  assert.deepEqual(
    htmlResults(
      hit("//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org%2F") +
        hit("javascript:alert(1)"),
    ),
    [{ title: "A & B", url: "https://example.org/", text: "An example" }],
  );
});
test("A challenge falls back to clearly labelled DuckDuckGo instant answers", async () => {
  const urls = [];
  const data = await search(
    "C++",
    new AbortController().signal,
    async (url) => {
      urls.push(url);
      return urls.length === 1
        ? new Response("challenge", { status: 202 })
        : Response.json({
            Heading: "C++",
            AbstractURL: "https://example.org",
            AbstractText: "Language",
          });
    },
  );
  assert.equal(data.hits.length, 1);
  assert.match(data.source, /limited/);
  assert.equal(urls.length, 2);
  for (const u of urls) assert.equal(new URL(u).searchParams.get("q"), "C++");
});
test("Network failure is visible and cancellation stops fallback", async () => {
  const c = new AbortController();
  const result = await search("test", c.signal, async () => {
    throw Error();
  });
  assert.match(result.source, /unavailable/);
  let calls = 0;
  await assert.rejects(
    search("test", c.signal, async () => {
      calls++;
      c.abort();
      throw Error();
    }),
    { name: "AbortError" },
  );
  assert.equal(calls, 1);
});
test("Skip automatic planning for private details and explicit offline requests", async () => {
  for (const q of [
    "Search the web for a@b.com",
    "Sans internet explique Linux",
    "Do not search the web",
  ]) {
    let planned = false;
    await research(
      null,
      new AbortController().signal,
      q,
      () => (planned = true),
    );
    assert.equal(planned, false);
  }
});

import { webQuery } from "../server/search.js";
const watch =
  "Regarde le dernier modèle sorti par OpenBmB et dis-moi ce que t'en penses.";
test("Automatic search covers model releases, current versions and ordinary requests", () => {
  assert.ok(webQuery("Prépare une veille technologique sur les LLM"));
  assert.equal(webQuery(watch), "openbmb latest model release");
  assert.equal(
    webQuery("Quel modèle de Qwen est sorti hier ?"),
    "Qwen latest model release",
  );
  assert.match(
    webQuery("What is the latest version of llama.cpp?"),
    /llama\.cpp/,
  );
  assert.equal(
    webQuery("Recherche sur internet Vulkan\nNotes de dossier"),
    "Vulkan",
  );
  for (const q of [
    "Explique les LLM",
    "Rédige un nouveau modèle de courrier",
    "Dernier modèle de facture",
    "La dernière facture du client",
    "Dernier modèle OpenBMB sans internet",
    watch + "\nNe cherche pas sur le web",
    "Latest model for a@b.com",
    "Recherche sur internet le projet confidentiel",
  ])
    assert.equal(webQuery(q), undefined, q);
});
test("Model watch fetches public publisher metadata and base card before conversions", async () => {
  const urls = [];
  const data = await research(
    null,
    new AbortController().signal,
    watch,
    () => {},
    async (url) => {
      urls.push(url);
      return urls.length === 1
        ? Response.json([
            { id: "openbmb/V-gguf", tags: [] },
            {
              id: "openbmb/V",
              tags: ["license:apache-2.0"],
              createdAt: "2026-01-02",
            },
            { id: "evil/V", tags: [] },
          ])
        : new Response(
            "A model card describing a new model with a long paragraph about useful features and local inference.",
          );
    },
  );
  assert.equal(data.source, "Hugging Face");
  assert.equal(data.hits.length, 3);
  assert.match(data.hits[1].text, /apache-2.0/);
  assert.equal(urls[1], "https://huggingface.co/openbmb/V/raw/main/README.md");
  assert.equal(new URL(urls[0]).searchParams.get("author"), "openbmb");
});
test("Empty model catalog falls back to web search without sharing the full request", async () => {
  const urls = [];
  const data = await research(
    null,
    new AbortController().signal,
    watch,
    () => {},
    async (url) => {
      urls.push(url);
      return urls.length === 1
        ? Response.json([])
        : new Response(
            '<a class="result__a" href="https://example.org/">Model</a><a class="result__snippet">Description</a>',
          );
    },
  );
  assert.equal(data.hits.length, 1);
  assert.equal(
    new URL(urls[1]).searchParams.get("q"),
    "openbmb latest model release",
  );
});
import { checkWebAnswer } from "../server/search.js";
test("Remove unknown web citations and flag unsupported CPU claims", () => {
  const result = checkWebAnswer(
    "Compatible CPU [1][7].",
    { source: "Hugging Face", hits: [{ text: "GGUF" }] },
    "French",
  );
  assert.equal(result.text, "Compatible CPU [1].");
  assert.match(result.warning, /CPU/);
});

test("French web requests and recently released models", () => {
  assert.equal(webQuery("Regarde sur internet Vulkan"), "Vulkan");
  assert.equal(
    webQuery("Regarde sur internet et vois ce que tu peux trouver concernant le modèle de OpenBMB, ils ont sorti un récemment, j'aimerais que tu me donnes toutes les specs techniques en lien avec ce modèle."),
    "openbmb latest model release",
  );
  assert.equal(webQuery("Quel modèle de Qwen est sorti récemment ?"), "Qwen latest model release");
  assert.equal(webQuery("Regarde sur internet ce dossier confidentiel"), undefined);
});
