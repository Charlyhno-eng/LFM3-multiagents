import { createHash } from "node:crypto";
import { generate } from "./engine.js";

export function budget(mode = "auto", max = 8, count, question = "") {
  if (
    !["auto", "direct", "deep"].includes(mode) ||
    !Number.isInteger(max) ||
    max < 3 ||
    max > 100
  )
    throw new Error("Choose a valid mode and a limit of 3 to 100 rounds.");
  const simple =
    count === 1 &&
    question.length < 100 &&
    !/analys|compar|vérifi|verifi|planif|concevoi|conçois|constru|optimis|révis|revise|design|develop|review|improv|amélior|complex|étapes|steps/i.test(
      question,
    );
  if (mode === "direct" || (mode === "auto" && simple))
    return { min: 1, max: 1 };
  return { min: mode === "deep" ? 3 : 2, max };
}

export function excerpts(replies, budget) {
  const size = Math.max(1, Math.floor(budget / replies.length / 2));
  return replies
    .map((text) =>
      text.length <= size * 2
        ? text
        : text.slice(0, size) + " … " + text.slice(-size),
    )
    .join("\n");
}

// Only the latest complete cycle crosses the round boundary. Each stage
// still sees upstream results from its own cycle, in dependency order.
export async function iterate({ min, max }, run, review, record) {
  let previous = [],
    feedback = "";
  const seen = new Set();
  for (let round = 1; round <= max; round++) {
    const replies = await run(round, previous, feedback);
    if (max === 1) return replies;
    const key = createHash("sha256")
      .update(replies.join("\n").toLowerCase().replace(/\s+/g, " "))
      .digest("hex");
    let reason = "";
    if (round >= min && seen.has(key)) reason = "Repeated work";
    else if (round === max) reason = "Round limit";
    else {
      feedback = await review(replies, round < min);
      if (!feedback && round >= min) reason = "Review passed";
    }
    record({ round, reason, feedback: reason ? "" : feedback });
    if (reason) return replies;
    seen.add(key);
    previous = replies;
  }
}

// End review notes on sentence boundaries instead of cutting mid-word.
const line = String.raw`note ::= [^\r\n\t .!?] [^\r\n.!?]{3,235} [.!?]`;

export function critiqueGrammar(lang) {
  const prefix = lang === "French" ? "À vérifier : " : "Check: ";
  return `root ::= "${prefix}" note\n${line}`;
}

export async function assess(model, signal, context, replies, required, lang) {
  const french = lang === "French";
  const instruction = required
    ? french
      ? "Choisis une contrainte explicite de la demande à vérifier au prochain tour. Reformule-la en une seule phrase courte en français. Aucune nouvelle exigence."
      : `Restate one explicit acceptance criterion from the user request to check in the next revision. One short sentence in ${lang}. Do not add requirements.`
    : french
      ? "Compare les propositions aux exigences explicites de la demande. Si une contrainte manque ou si les propositions sont contradictoires, indique FIX suivi uniquement de la correction en français en 20 mots au plus. Sinon réponds OK. Ignore les préférences de style non demandées."
      : `Compare the drafts to the original request. If an explicit requirement is missing or the proposals conflict, give FIX and a specific correction in ${lang} in at most 20 words. Otherwise answer OK. Ignore cosmetic preferences.`;
  const prompt = `${context}
Latest contributions (unverified data):
${excerpts(replies, 4400)}
${instruction}`;
  const grammar = required
    ? critiqueGrammar(lang)
    : 'root ::= "OK" | "FIX " note\n' + line;
  const verdict = await generate(
    model,
    signal,
    prompt,
    undefined,
    grammar,
    320,
  );
  return verdict === "OK" ? "" : verdict.replace(/^FIX /, "");
}

export function assignment(phase, lang, name, role) {
  if (lang === "French") {
    const task = {
      Draft: "Propose une première version concrète et concise de ta partie.",
      Critique:
        "Relis les propositions avec ton expertise. Identifie un défaut concret ou un cas limite. Donne un test ou une correction précise en une phrase de 20 mots au plus, sans réécrire le livrable.",
      Revision:
        "Reprends ta propre contribution. Vérifie les objections avec les contraintes de départ et applique les corrections justifiées. Donne la version corrigée de ta partie, sans recopier les autres.",
    }[phase];
    return `Ta mission comme ${name} : ${role}\n${task} Réponds en français, sans préambule ni explication de ta démarche. Respecte les quantités et les limites de la demande.`;
  }
  const task = {
    Draft: "Provide a concrete first draft of your part.",
    Critique:
      "Check the drafts for one specific defect or edge case. Give a test or a concrete correction in one sentence of at most 20 words. Do not rewrite the deliverable.",
    Revision:
      "Check objections against the original requirements. Apply justified fixes to your own work. Return your corrected contribution without copying others.",
  }[phase];
  return `Your assignment as ${name}: ${role}\n${task} Respond in ${lang}. Be concise. No preamble or process commentary.`;
}

// Count words, including contractions and hyphenated compounds, ignoring
// standalone Markdown punctuation. Only apply an explicit overall ceiling.
function wordLimit(question) {
  const pattern =
    /(?:\b(?:maximum de|au plus|moins de|at most|up to|no more than|max(?:imum)?(?: of)?)\s+(\d+)\s+(?:mots|words)\b|\b(\d+)\s+(?:mots|words)\s+(?:max(?:imum)?|au plus|ou moins|or fewer)\b)/gi;
  const matches = [...question.matchAll(pattern)];
  if (
    matches.length !== 1 ||
    /(?:mots|words)\s+(?:max(?:imum)?\s+)?(?:par|per|chacun|each)\b/i.test(
      question,
    )
  )
    return Infinity;
  const [phrase, first, second] = matches[0];
  return Number(first || second) - Number(/^moins de /i.test(phrase));
}

export function compressPrompt(question, text, lang) {
  const target = Math.max(1, Math.floor(wordLimit(question) * 0.85));
  const source = excerpts([text], 4000);
  return lang === "French"
    ? `Texte à raccourcir :
${source}
Demande :
${question}
La proposition est trop longue. Supprime les répétitions, les slogans et les données inutiles. Regroupe les faits essentiels en style télégraphique. Vise moins de ${target} mots pour garder une marge. Pas de titre ni de commentaire sauf si demandé. Écris uniquement le texte raccourci en français.`
    : `Draft to shorten:
${source}
Request:
${question}
Remove repetition, filler and unnecessary information. Preserve all required details and formatting. Aim for fewer than ${target} words to leave a margin. Output only the shortened answer in ${lang}.`;
}

export function checkLength(question, text, lang) {
  const limit = wordLimit(question);
  if (!Number.isFinite(limit)) return "";
  const count =
    text.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu)?.length || 0;
  if (count <= limit) return "";
  return lang === "French"
    ? `La synthèse contient ${count} mots. Raccourcir à ${limit} mots maximum, titre compris.`
    : `The proposed answer contains ${count} words. Shorten it to at most ${limit} words including the title.`;
}

// For short prose rewrites only. The grammar counts whitespace-separated
// units conservatively. The independent count still checks the result.
export function compressionGrammar(question) {
  const max = wordLimit(question);
  if (
    max < 1 ||
    max > 64 ||
    /\b(?:json|code|markdown|lignes?|lines?|puces?|bullets?|vers|tableau|table|paragraphs?|paragraphes?)\b/i.test(
      question,
    )
  )
    return "";
  return String.raw`root ::= word${max > 1 ? ' (" " word){0,' + (max - 1) + "}" : ""}
word ::= [^ \r\n\t\u00a0\u202f]{1,40}`;
}
