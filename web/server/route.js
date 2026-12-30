import { generate } from "./engine.js";

const concepts = [
  "stock stocks inventory inventaire supply restock reorder replenishment reapprovisionner reassort",
  "sales vente ventes revenue chiffre commercial",
  "devis remise remises prix ht montant montants tarif tarifs marge marges calcul calcule",
  "courriel mail email message messages rediger reponse",
  "procedures procedure regle regles retour retours retourner garantie garanties",
  "planification planning action actions echeance echeances responsable responsables",
  "reunion reunions decisions decision compte rendu",
  "accounting accounts comptabilite comptable invoice invoices facture factures payable",
  "developer programmer developpeur code coding function fonction javascript python implementation implement fix debug corrige",
  "testing tests test tester qa bug validation",
  "architecture architect architecte infrastructure",
  "writing writer redaction redacteur redige article articles copywriter",
  "seo referencement ranking",
  "marketing campaign campagne promotion",
  "design designer ux ui maquette",
].map((s) => s.split(" "));
const words = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .match(/[\p{L}\p{N}]+/gu) || [];
function match(agents, task) {
  const terms = words(task).filter(
    (w) =>
      ![
        "this",
        "that",
        "with",
        "from",
        "pour",
        "avec",
        "dans",
        "your",
        "have",
        "what",
        "comment",
        "make",
        "give",
        "help",
        "about",
      ].includes(w),
  );
  const score = (text) => {
    const tokens = words(text);
    return terms.reduce((n, w) => {
      if (w.length >= 4 && tokens.includes(w)) return n + 2;
      return (
        n +
        Number(
          concepts.some(
            (group) =>
              group.includes(w) && tokens.some((t) => group.includes(t)),
          ),
        )
      );
    }, 0);
  };
  const scores = agents.map((a) => score(a.name) * 3 + score(a.role));
  const max = Math.max(...scores);
  if (max && scores.indexOf(max) === scores.lastIndexOf(max))
    return agents[scores.indexOf(max)];
}

export function demonstration(question) {
  return /(?:un exemple|une d.monstration|comment .a (?:marche|fonctionne)|show me how|an example|a demo|walk me through)/i.test(
    question,
  );
}

export async function route(model, signal, team, question, target) {
  const agents = team.agents;
  if (target && target !== "all") {
    const agent = agents.find((a) => a.id === target);
    if (!agent) throw new Error("Select an existing agent.");
    return [[agent]];
  }
  if (target === "all" || agents.length === 1) return [agents];
  const labels = agents.map(
    (a, i) => a.name.replace(/[^a-zA-Z0-9 ]/g, "").trim() || String(i + 1),
  );
  const previous = team.messages
    .slice(team.contextStart || 0)
    .findLast((m) => m.agent === "user" && !m.target);
  const last = previous?.route?.at(-1);
  if (
    /\b(all agents|everyone|whole team|tous les agents|chaque agent|toute l['’]équipe)\b/i.test(
      question,
    )
  )
    return [agents];
  if (
    (demonstration(question) && !match(agents, question)) ||
    /(?:bilan global|vue d.ensemble|bilan complet|overall review|full overview|whole project|simule une journ.e)/i.test(
      question,
    )
  )
    return [agents];
  if (
    /^(?:et donc |et )?(?:quelle est la suite|la suite|what.s next|what next)/i.test(
      question,
    ) &&
    previous &&
    demonstration(previous.text)
  )
    return [agents];
  const prior = agents.filter((a) => last?.includes(a.id));
  if (
    prior.length &&
    /^(continue|go on|more details|shorter|résume|reformule|plus court|détaille|précise|développe|encore|oui|yes)\b/i.test(
      question,
    ) &&
    question.length < 35
  )
    return [prior];
  const steps = [],
    seen = new Map();
  let budget = 5;
  for (const step of question
    .split(/\s+(?:and then|then|puis|ensuite|et après)[:,]?\s+|→/i)
    .filter((s) => s.trim())
    .slice(0, 4)) {
    const group = [];
    const list = step.split(/(?<!\d)[,/]+|[,/]+(?!\d)/).filter((x) => x.trim());
    const separate =
      list.length > 1 &&
      list.every((x) => match(agents, x) || / (?:et|and) /i.test(x));
    for (const task of (separate ? list.join(";") : step)
      .split(/\s+(?:and|et)\s+|;|\n/i)
      .filter((s) => s.trim())
      .slice(0, 4)) {
      if (budget <= 0) break;
      budget--;
      let a = match(agents, task);
      let inferred;
      if (!a && group.length && task.trim().split(/\s+/).length < 3)
        a = group.at(-1);
      if (
        !a &&
        prior.length &&
        question.length < 60 &&
        /^(et |and |what about|why|pourquoi|peux.tu|can you|how about|ça |it )/i.test(
          question,
        )
      )
        a = prior[0];
      if (!a) {
        const prompt = `Select the smallest set of relevant job titles. Usually one specialist is enough. Select multiple jobs when distinct skills are needed.
${agents.map((a, i) => labels[i] + " - " + a.role.slice(0, 100)).join("\n")}
Request: ${task}
Return JSON with the topic in English and a list of matching jobs.`;
        const result = await generate(
          model,
          signal,
          prompt,
          undefined,
          String.raw`root ::= "{\"topic\":\"" [A-Za-z ]{2,24} "\",\"jobs\":[" title ("," title){0,2} "]}"
title ::= "\"" job "\""
job ::= ${labels.map((x) => JSON.stringify(x)).join(" | ")}`,
          180,
        );
        const jobs = JSON.parse(result).jobs;
        inferred = agents.filter((_, i) => jobs.includes(labels[i]));
      }
      for (const candidate of inferred || [a]) {
        const a = candidate;
        const existing = seen.get(a.id);
        if (existing) existing.task += "; " + task;
        else {
          const assignment = { ...a, task };
          seen.set(a.id, assignment);
          group.push(assignment);
        }
      }
    }
    if (group.length) steps.push(group);
  }
  return steps.length ? steps : [[agents[0]]];
}
