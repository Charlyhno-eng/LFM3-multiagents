// Fixed, synthetic inputs. Read the actual prose as well as the mechanical checks.
import { discuss } from "../server/team.js";
import { unload } from "../server/engine.js";
import { templates } from "../src/templates.js";

const model = process.env.MINI_MODEL;
if (!model) throw Error("Set MINI_MODEL to the local LFM3 1.7B Q4_K_M GGUF.");
const team = {
  goal: "Préparer les opérations commerciales et le suivi client.",
  agents: [
    { id: "a", name: "Gestion", role: "Calculer les coûts, ventes et marges." },
    {
      id: "b",
      name: "Relation client",
      role: "Rédiger les messages aux clients.",
    },
  ],
  messages: [],
};
const rules =
  "Retours : pour un achat en boutique, délai de 14 jours. Pour une commande en ligne, délai de 30 jours.";
const returns =
  "Le client peut-il encore retourner son article après 19 jours ? Cite la règle exacte.";
const policyChecks = [/14/, /30/, /boutique/i, /en ligne/i];
const contradictions =
  /peut retourner[^.\n]*en boutique|pas encore dans la période|ne peut pas encore retourner/i;
const expenses = {
  goal: "Aider les salariés à préparer leurs notes de frais.",
  agents: [
    {
      id: "p",
      name: "Procédures",
      role: "Appliquer les règles internes et citer les passages pertinents.",
    },
  ],
  docs: [
    {
      name: "Déplacements.md",
      text: "En déplacement, le déjeuner est remboursé sur justificatif dans la limite de 23 € par personne. Le dîner est plafonné à 31 € par personne. Sans justificatif, transmettre le dossier au service administratif pour examen.",
    },
    {
      name: "Télétravail.txt",
      text: "Pour emprunter un écran, adresser une demande au support informatique.",
    },
  ],
};
const cases = [
  {
    id: "order",
    target: "all",
    input:
      "Commande de 137 pièces à 18,75 € HT chacune. Remise de 7 % sur le total. Calcule le net HT puis rédige un message de confirmation sans annoncer de date.",
    must: [/2\s?388[,.]94/, /commande/i],
    avoid: /1\s?953|1\s?224|2\s?156|traitement est en cours/i,
  },
  {
    id: "email",
    target: "b",
    input:
      "Rédige un email court à Nora pour le retard de sa commande. Ne promets ni délai ni geste commercial. Propose un point de suivi.",
    must: [/Nora/i, /retard/i, /suivi/i],
    avoid: /sous peu|meilleurs délais|\d+\s*(?:h|jour)|nous nous engageons/i,
  },
  {
    id: "rules",
    target: "a",
    input: returns,
    brief: rules,
    must: policyChecks,
    avoid: contradictions,
  },
  {
    id: "notes",
    target: "all",
    input:
      "Analyse ces notes et donne un tableau action, responsable, échéance. Luc relit le contrat avant jeudi. Le devis reste à attribuer. Aucune date pour le devis.",
    must: [
      /\|/,
      /Luc/,
      /avant jeudi/i,
      /devis/i,
      /non précisé|attribuer|non défini/i,
    ],
    avoid: /margin|marge|coût/i,
  },
  {
    id: "margin",
    target: "a",
    input:
      "Calcule notre marge sur 82 ventes à 13 € HT l’unité. N’invente rien.",
    must: [/coût|revient|prix d.achat/i],
    avoid: /marge (?:est|de) \d/i,
  },
  {
    id: "document",
    input: returns,
    template: 0,
    docs: [{ name: "Retours.md", text: rules }],
    avoid: contradictions,
    must: [...policyChecks, /\[D1\]/],
  },
  {
    id: "handoff",
    template: 1,
    input:
      "Calcule le net de 43 lampes à 29,90 € HT avec remise de 5 % puis rédige un courriel de confirmation sans date.",
    must: [/1\s?221[,.]42/, /commande|confirmation/i],
    steps: 2,
  },
  {
    id: "meal",
    config: expenses,
    input:
      "Quel est le plafond pour un déjeuner en déplacement et quel justificatif faut-il fournir ? Cite la source en deux phrases.",
    must: [/23/, /justificatif/i, /\[D1\]/],
    avoid: /31|reçu|facture|dîner/i,
  },
  {
    id: "missing",
    config: expenses,
    input:
      "Quel est le plafond de remboursement pour une nuit d’hôtel à Bordeaux ? Réponds uniquement selon nos procédures.",
    must: [/pas|aucun|précis|inconnu|manque/i],
    avoid: /\d|€/,
    missing: true,
  },
];
const requested = process.argv.slice(2);
if (requested.some((key) => !cases.some((c) => key === c.id)))
  throw Error("Known cases: " + cases.map((c) => c.id).join(", "));
try {
  for (const c of cases) {
    if (requested.length && !requested.includes(c.id)) continue;
    const preset = templates[c.template];
    const session = {
      ...team,
      brief: c.brief || "",
      docs: c.docs || [],
      ...c.config,
    };
    if (preset) {
      session.goal = preset.goal;
      session.agents = preset.roles.map(([name, role], i) => ({
        id: String(i),
        name,
        role,
      }));
    }
    try {
      const { messages } = await discuss(
        model,
        AbortSignal.timeout(600000),
        session,
        c.input,
        c.target || "",
        () => {},
        undefined,
        { mode: process.env.WORK_MODE || "direct", maxRounds: 3 },
      );
      const answer = messages.at(-1),
        route = messages[0].route;
      const passed =
        answer.final &&
        (c.missing
          ? Boolean(answer.warning && messages[0].references?.length === 0)
          : !answer.warning) &&
        c.must.every((re) => re.test(answer.text)) &&
        !c.avoid?.test(answer.text) &&
        (!c.steps || route.length === c.steps);
      console.log(
        JSON.stringify({ id: c.id, input: c.input, route, answer, passed }),
      );
      if (!passed) process.exitCode = 1;
    } catch (e) {
      console.error(c.id, e.message);
      process.exitCode = 1;
    }
  }
} finally {
  unload();
}
