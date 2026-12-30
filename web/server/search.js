import { inspectCard } from "./watch.js";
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

const publishers = new Map([
  ["openbmb", "openbmb"],
  ["minicpm", "openbmb"],
  ["mistral", "mistralai"],
  ["mistralai", "mistralai"],
  ["qwen", "Qwen"],
  ["deepseek", "deepseek-ai"],
  ["liquidai", "LiquidAI"],
  ["lfm3", "LiquidAI"],
  ["google", "google"],
  ["gemma", "google"],
  ["meta", "meta-llama"],
  ["llama", "meta-llama"],
  ["microsoft", "microsoft"],
  ["huggingfacetb", "HuggingFaceTB"],
]);
function publisher(text) {
  if (/llama\.cpp/i.test(text)) return;
  const names = new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .map((x) => publishers.get(x))
      .filter(Boolean),
  );
  if (names.size === 1) return [...names][0];
}

export function webQuery(question) {
  const first = question.split(/[\r\n]/, 1)[0].trim();
  const manual = first.match(/^\/web[ \t]+(.+)/i);
  if (manual) return manual[1].trim().slice(0, 160);
  const normalized = question
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  if (
    /^\/|@|https?:|www\.|\d{7}|\b(confidentiel\w*|private|privee?s?|interne[s]?|client[s]?|secret[s]?|password|token|api key|cle api|mot de passe|offline|reste hors ligne|hors ligne seulement|sans connexion|sans acces au web|sans acces a internet)\b|(?:sans|pas de|aucune?|without|no|never|do not|don't|ne .*pas).{0,35}\b(web|recherch\w*|internet|search|en ligne|online)\b|uniquement (?:les |mes |ces )?(documents|fichiers|sources fournies)/i.test(
      normalized,
    )
  )
    return;
  const line = normalized.split(/[\r\n]/, 1)[0];
  const explicit =
    /\b(?:regarde|cherche|recherche|trouve|verifie|consulte|search|look up|find|check)\b.{0,30}\b(?:web|internet|en ligne|online|sur google)\b/.test(
      line,
    );
  if (
    !explicit &&
    !/\b(veille|actualites?|news|releases?|sortis?|sorties?)\b/.test(line) &&
    /\b(redige|ecris|prepare|cree|corrige|reformule|traduis|template|write|rewrite|draft|translate)\b/.test(
      line,
    )
  )
    return;
  const recent =
    /\b(dernier(?:e)?s?|nouve(?:au[x]?|lle[s]?)|nouveautes?|recemment|recent\w*|actualites?|actuel\w*|aujourd.hui|hier|cette semaine|vient de sortir|latest|newest|recently|current|today|yesterday|news)\b/.test(
      line,
    );
  const model = /\b(modeles?|models?|llms?|poids|gguf|ia|ai)\b/.test(line);
  if (
    !explicit &&
    /\bmodele (de |d.)(mail|courriel|lettre|facture|document|contrat|devis|message|rapport|reponse|email)\b/.test(
      line,
    )
  )
    return;
  const tech =
    model ||
    /\b(versions?|releases?|sorties?|mises? a jour|logiciels?|linux|python|ollama|llama\.cpp|technologiques?|gpu|cuda)\b/.test(
      line,
    );
  if (
    !explicit &&
    !(recent && (tech || publisher(line))) &&
    !/\b(veille technologique|actualites? (?:de|sur)|meteo)\b/.test(line)
  )
    return;
  const author = publisher(line);
  if (
    author &&
    model &&
    recent &&
    !/\b(compar\w*|vs|prix|tarifs?|benchmarks?)\b/.test(line)
  )
    return author + " latest model release";
  return (
    first
      .split(/[;!?]/, 1)[0]
      .replace(
        /^(?:peux-tu |please )?(?:regarde|cherche|recherche|trouve|vérifie|search|look up|find|check)(?: sur internet| sur le web| en ligne| the web| online)(?: for)?\s*/i,
        "",
      )
      .trim()
      .slice(0, 160) || undefined
  );
}

// Repository creation is not a public release date. Prefer base cards to conversions.
async function modelCards(author, signal, request) {
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(7000)]);
  const get = async (path) => {
    const response = await request("https://huggingface.co/" + path, {
      signal: timeout,
      redirect: "error",
    });
    if (!response.ok) throw Error();
    return response;
  };
  const rows = await (
    await get("api/models?author=" + author + "&sort=createdAt&limit=5")
  ).json();
  const valid = rows.filter(
    (m) =>
      m.id?.split("/")[0].toLowerCase() === author.toLowerCase() &&
      /^[\w-]+\/[\w.-]+$/.test(m.id) &&
      !m.id.includes("..") &&
      Array.isArray(m.tags),
  );
  const base = valid.find(
    (m) =>
      !m.tags.some((t) =>
        /^base_model:(quantized|finetune|adapter):/.test(t),
      ) && !/[-_](gguf|gptq|int\d|awq|fp8|dspark)\b/i.test(m.id),
  );
  const hits = [];
  let card = "";
  if (base) {
    try {
      card = await (await get(base.id + "/raw/main/README.md")).text();
      const intro = card
        .split(/\r?\n/)
        .find(
          (s) => /^[\p{L}]/u.test(s) && s.length > 90 && !s.includes("http"),
        );
      if (intro)
        hits.push(
          result(
            base.id + " · Model card",
            "https://huggingface.co/" + base.id,
            plain(intro).replace(/\*/g, ""),
          ),
        );
    } catch {
      signal.throwIfAborted();
    }
  }
  for (const m of base ? [base] : valid) {
    const license = m.tags.find((t) => t.startsWith("license:"));
    hits.push(
      result(
        m.id,
        "https://huggingface.co/" + m.id,
        "Repository created (not release date): " +
          (m.createdAt?.slice(0, 10) || "unknown") +
          ". " +
          (license || "") +
          " " +
          (m.pipeline_tag || ""),
      ),
    );
  }
  if (!base) return { hits };
  const metadata = hits.length;
  const details = await inspectCard(base, valid, card, get, hits, signal);
  details.metadata = metadata;
  if (!details.file) {
    const gguf = valid.find(
      (m) => m.id.toLowerCase() === base.id.toLowerCase() + "-gguf",
    );
    if (gguf)
      hits.push(
        result(
          gguf.id,
          "https://huggingface.co/" + gguf.id,
          "GGUF repository. File size unknown.",
        ),
      );
  }
  return { hits, details };
}
export async function research(
  _model,
  signal,
  question,
  send,
  request = fetch,
) {
  const query = webQuery(question);
  if (!query) return;
  const author = publisher(query);
  if (
    author &&
    query === author + " latest model release" &&
    !question.trimStart().startsWith("/")
  ) {
    send({ stage: "Checking Hugging Face model cards" });
    try {
      const catalog = await modelCards(author, signal, request);
      if (catalog.hits.length)
        return { query, source: "Hugging Face", ...catalog };
    } catch {
      signal.throwIfAborted();
    }
  }
  send({ stage: "Searching DuckDuckGo" });
  return search(query, signal, request);
}

// A numbered citation must point to an excerpt actually shown in the chat.
export function checkWebAnswer(text, lookup, lang) {
  const clean = text.replace(/\[(\d+)\](?!\()/g, (label, n) =>
    +n > 0 && +n <= lookup.hits.length ? label : "",
  );
  const warnings = [];
  if (clean !== text)
    warnings.push(
      lang === "French"
        ? "Référence web inexistante retirée."
        : "Removed a nonexistent web reference.",
    );
  if (
    lookup.source === "Hugging Face" &&
    /\bCPU\b/i.test(clean) &&
    !lookup.hits.some((h) => /\bCPU\b/i.test(h.text))
  )
    warnings.push(
      lang === "French"
        ? "Compatibilité CPU non vérifiée dans les extraits."
        : "CPU support unverified in retrieved excerpts.",
    );
  return { text: clean, warning: warnings.join(" ") };
}
