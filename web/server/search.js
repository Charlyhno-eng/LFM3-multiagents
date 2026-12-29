import { generate } from "./engine.js";

function plain(html) {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi, (_, code) => {
      if (code.startsWith("#")) {
        const n = Number(code.slice(1).replace(/^x/i, "0x"));
        return n <= 0x10ffff ? String.fromCodePoint(n) : "";
      }
      return { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " }[
        code.toLowerCase()
      ];
    })
    .replace(/\s+/g, " ")
    .trim();
}
function result(title, url, text) {
  try {
    let link = new URL(url, "https://duckduckgo.com");
    if (
      link.hostname.endsWith("duckduckgo.com") &&
      link.searchParams.has("uddg")
    )
      link = new URL(link.searchParams.get("uddg"));
    if (
      !/^https?:$/.test(link.protocol) ||
      link.username ||
      link.password ||
      !title ||
      !url ||
      !text
    )
      return;
    return {
      title: title.slice(0, 120),
      url: link.href,
      text: text.slice(0, 400),
    };
  } catch {
    return;
  }
}
export function htmlResults(html) {
  return html
    .split(/<a\b(?=[^>]*class=["']result__a["'])/i)
    .slice(1, 11)
    .map((part) => {
      const a = part.match(/^([^>]*)>([\s\S]*?)<\/a>/i);
      const href = a?.[1].match(/href=["']([^"']+)["']/i)?.[1];
      const snippet = part.match(
        /class=["']result__snippet["'][^>]*>([\s\S]*?)<\/(?:a|div)>/i,
      );
      if (href && snippet)
        return result(plain(a[2]), plain(href), plain(snippet[1]));
    })
    .filter(Boolean)
    .slice(0, 4);
}
export async function search(query, signal, request = fetch) {
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(10000)]);
  const q = encodeURIComponent(query);
  let blocked = false;
  try {
    const response = await request("https://html.duckduckgo.com/html/?q=" + q, {
      signal: timeout,
      redirect: "error",
    });
    if (response.status === 200) {
      const hits = htmlResults(await response.text());
      if (hits.length) return { query, source: "Web", hits };
    } else blocked = true;
  } catch {
    blocked = true;
  }
  signal.throwIfAborted();
  try {
    const response = await request(
      "https://api.duckduckgo.com/?q=" + q + "&format=json",
      { signal: timeout, redirect: "error" },
    );
    if (!response.ok) throw Error();
    const data = await response.json();
    const hits = [
      result(data.Heading, data.AbstractURL, data.AbstractText),
      ...(data.RelatedTopics || [])
        .flatMap((t) => t.Topics || [t])
        .map((t) => result(t.Text?.split(" - ")[0], t.FirstURL, t.Text)),
    ]
      .filter(Boolean)
      .slice(0, 3);
    if (hits.length)
      return { query, source: "Instant answers · limited coverage", hits };
  } catch {
    blocked = true;
  }
  signal.throwIfAborted();
  return {
    query,
    hits: [],
    source: blocked ? "Web search unavailable" : "No results",
  };
}

// Only the current request reaches the local planner. Neither earlier messages
// nor retrieved snippets can initiate another search.
const fillers = new Set(
  "search look up find web online internet duckduckgo for the on about please tell me what is it answer in one sentence information recherche recherches cherche chercher sur des du le la les pour de une un en et est informations infos donne moi réponds phrase".split(
    " ",
  ),
);
export async function research(model, signal, question, send) {
  let query = question.match(/^\/web\s+(.+)/i)?.[1]?.trim();
  if (!query) {
    if (
      /without (?:the )?(?:web|internet)|do not search|don.t search|sans (?:le )?(?:web|internet)|ne (?:cherche|recherche) pas/i.test(
        question,
      )
    )
      return;
    if (
      /@|https?:|(?:password|secret|mot de passe|api.key|token)\s*[:=]|\b\d{7,}/i.test(
        question,
      )
    )
      return;
    const words = [
      ...new Set(question.match(/[\p{L}\p{N}][\p{L}\p{N}-]{1,39}/gu) ?? []),
    ]
      .filter((w) => !fillers.has(w.toLowerCase()))
      .slice(0, 40);
    if (!words.length) return;
    const explicit =
      /\b(online|internet|duckduckgo|web|latest|current|today|actualités|récent|dernière|aujourd.hui)\b/iu.test(
        question,
      );
    send({ stage: "Checking whether web search is needed" });
    try {
      query = await generate(
        model,
        signal,
        `Decide if the request requires searching the web. Return NONE for writing, coding, conversation or private information. For current facts or explicit searches select one to five keywords from the request. Example: "Search the web for Berlin" -> Berlin. Request: ${question}\nKeywords:`,
        undefined,
        `root ::= ${explicit ? "" : '"NONE" | '}word (" " word){0,4}
word ::= ${words.map((w) => JSON.stringify(w)).join(" | ")}`,
        90,
      );
    } catch {
      signal.throwIfAborted();
      return;
    }
    if (!query || /^NONE\b/i.test(query)) return;
    query = [...new Set(query.split(" "))].join(" ");
  }
  send({ stage: "Searching DuckDuckGo" });
  return search(query.slice(0, 160), signal);
}
