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
