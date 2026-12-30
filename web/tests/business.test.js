import { test } from "node:test";
import assert from "node:assert/strict";
import { order, orderIssue } from "../server/orders.js";
import {
  documents,
  retrieve,
  referencesFor,
  citationIssue,
  compareDurations,
} from "../server/references.js";
import { history, fictional, previousWork } from "../server/team.js";
import {
  communicationIssue,
  sentenceIssue,
  timingIssue,
  trimCommitments,
  neutralMail,
} from "../server/quality.js";
import { webQuery } from "../server/search.js";
import { route } from "../server/route.js";
import { templates } from "../src/templates.js";

test("Order total rounds the net once, supports cent prices and decimal discounts", () => {
  const calc = order("137 pièces à 18,75 € HT avec remise de 7 %.");
  assert.equal(calc.net, "2388,94");
  assert.match(calc.text, /2568,75.*\n.*179,81/);
  assert.equal(
    orderIssue(calc, "2 568,75 × 0,07 = 179,81 €. Net HT : 2 388,94 €.", true),
    "",
  );
  assert.ok(orderIssue(calc, "Net : 1953,44 €", true));
  assert.ok(orderIssue(calc, "137 pièces", true));
  assert.ok(orderIssue(calc, "Brut 2388,94 €. Net HT : **2 568,75 €**", true));
  assert.equal(
    orderIssue(calc, "Net HT : 2 568,75 € − 179,81 € = 2388,94 €", true),
    "",
  );
  assert.equal(order("3 boîtes à 0.05 euros HT, remise 10 %").net, "0,14");
  assert.equal(
    order("125 articles à 77 € HT, réduction de 2,50 %").net,
    "9384,38",
  );
  assert.equal(order("100 unités à 3,50 € HT").net, "350,00");
  for (const q of [
    "2 pots à 2 € TTC",
    "2 pots à 2 € HT et 3 sacs à 1 € HT",
    "6 lots à 3 € HT",
    "10 pièces à 5 € HT, remise 102 %",
    "-2 pots à 3 € HT",
    "3 produits à 1 € HT, frais inclus",
    "3 produits à 1 € HT, remise non précisée",
  ])
    assert.equal(order(q), undefined, q);
});
test("Documents are validated, ranked, bounded and attributable to an exact span", () => {
  const docs = documents([
    { name: "Accès.md", text: "Un badge temporaire." },
    {
      name: "Procédure.txt",
      text: "Texte sans rapport. ".repeat(600) + "Délai de retour de 24 jours.",
    },
  ]);
  const hits = retrieve(docs, "Quels délais de retour ?");
  assert.ok(hits.length > 0 && hits.length <= 4);
  assert.match(hits[0].text, /24 jours/);
  for (const h of hits)
    assert.equal(
      docs[1].text.slice(h.offset, h.offset + h.text.length),
      h.text,
    );
  assert.equal(citationIssue(hits, "24 jours [D1]", "French"), "");
  for (const text of ["24 jours [D8]", "24 jours"])
    assert.ok(citationIssue(hits, text, "French"));
  assert.deepEqual(retrieve(docs, "Mutuelle obligatoire ?"), []);
  for (const bad of [
    null,
    [null],
    Array(9).fill(docs[0]),
    [{ name: "a", text: "à".repeat(48001) }],
    [{ name: "a", text: "\0" }],
  ])
    assert.throws(() => documents(bad));
});
test("Durations compare matching units without treating business days as calendar days", () => {
  assert.equal(
    compareDurations("après 19 jours", "14 jours ou 30 jours et 4 heures"),
    "19 jours > 14 jours. 19 jours < 30 jours.",
  );
  assert.equal(compareDurations("après 5 jours", "4 jours ouvrés"), "");
  assert.equal(compareDurations("5 days or 3 days", "4 days"), "");
  assert.equal(compareDurations("8 hours", "8 hours"), "8 hours = 8 hours.");
});
test("A recipient can consult a targeted exchange only on a targeted turn", () => {
  const team = {
    messages: [
      { agent: "user", target: "a", text: "secret" },
      { agent: "a", text: "private" },
      { agent: "user", text: "public" },
      { agent: "a", text: "shared" },
      { agent: "user", text: "demo", example: "fiction" },
      { agent: "a", text: "invented" },
      { agent: "user", text: "failed", interruption: "Stopped" },
      { agent: "a", text: "incomplete" },
    ],
  };
  assert.match(history(team, "a"), /secret/);
  assert.equal(
    history(team, "a", true, ""),
    "public\nYour previous answer (unverified): shared",
  );
  assert.equal(previousWork(team, "b", "Use this title"), "");
});
test("Fiction requires an affirmative request and confidential queries stay local", () => {
  for (const q of [
    "N’invente rien.",
    "Sans inventer de prix.",
    "Do not invent data",
    "Fais l’inventaire",
    "Montre un exemple réel.",
    "Ne simule pas de commande.",
    "Comment ça marche ?",
  ])
    assert.equal(fictional(q), false, q);
  assert.equal(fictional("Simule une vente"), true);
  assert.equal(
    webQuery("Cherche sur le web le projet confidentiel"),
    undefined,
  );
  assert.equal(
    webQuery("/web météo Lyon\nRéférence de dossier AB"),
    "météo Lyon",
  );
  assert.equal(webQuery("/web\nsecret"), undefined);
});
test("The business templates route independent and dependent tasks", async () => {
  for (const [i, q, expected] of [
    [
      0,
      "Le client peut-il retourner son article après 19 jours ? Cite la règle exacte.",
      [[0]],
    ],
    [
      1,
      "Commande de 137 pièces à 18,75 € HT chacune. Remise de 7 % sur le total. Calcule le net HT puis rédige un message de confirmation sans annoncer de date.",
      [[0], [1]],
    ],
    [2, "Liste les décisions puis les actions et responsables.", [[0], [1]]],
  ]) {
    const agents = templates[i].roles.map(([name, role], j) => ({
      name,
      role,
      id: j,
    }));
    const plan = await route(
      null,
      new AbortController().signal,
      { agents, messages: [] },
      q,
    );
    assert.deepEqual(
      plan.map((g) => g.map((a) => a.id)),
      expected,
    );
    if (i === 1) assert.match(plan[0][0].task, /18,75/);
  }
});

test("Flag unsupported commitments and missing deadline qualifiers", () => {
  const q = "Rédige un courriel sans promettre de délai.";
  assert.ok(communicationIssue(q, "", "Nous vous rappellerons sous peu."));
  assert.ok(communicationIssue(q, "", "La facture est prête."));
  assert.equal(
    communicationIssue(q, "La facture est prête.", "Votre facture est prête."),
    "",
  );
  assert.equal(
    communicationIssue(q, "", "Nous vous proposons un point de suivi."),
    "",
  );
  assert.ok(timingIssue("Tableau des actions avant jeudi", "jeudi"));
  assert.equal(
    timingIssue("Tableau des actions avant jeudi", "Avant jeudi"),
    "",
  );
});

test("Remove only standalone promises in substantial plain correspondence", () => {
  const q = "Rédige un courriel sans promettre de délai. Propose un suivi.";
  const message =
    "Bonjour,\n\nVotre demande est bien reçue. Nous vous rappellerons sous peu. Un point de suivi vous conviendrait-il ?";
  assert.equal(
    trimCommitments(q, "", message),
    "Bonjour,\n\nVotre demande est bien reçue. Un point de suivi vous conviendrait-il ?",
  );
  const short = "Nous vous rappellerons sous peu.";
  assert.equal(trimCommitments(q, "", short), short);
});
test("Email drafts inside a Markdown block can lose an invented shipping claim", () => {
  const q = "Rédige un message de confirmation sans date.";
  const original =
    "**Confirmation**\n\n> Merci pour votre commande de lampes. Le total est de 112 euros. Votre commande est prête à expédier.";
  assert.equal(
    trimCommitments(q, "", original),
    original.split(" Votre commande")[0],
  );
});
test("A checked synthesis supersedes drafts in follow-ups, warnings suppress reuse", () => {
  const team = {
    messages: [
      { agent: "user", text: "Rédige", route: [["a"]] },
      { agent: "a", text: "Brouillon" },
      { agent: "summary", final: true, text: "Version corrigée" },
    ],
  };
  assert.match(history(team, "a"), /Version corrigée/);
  assert.match(
    previousWork(team, "b", "Reprends ce texte"),
    /Version corrigée/,
  );
  team.messages.at(-1).warning = "wrong amount";
  assert.doesNotMatch(history(team, "a"), /Brouillon|Version corrigée/);
  assert.equal(previousWork(team, "b", "Reprends ce texte"), "");
});
test("Explicit deadlines include computed status for elapsed time only", () => {
  assert.match(
    compareDurations("après 5 semaines", "délai de 3 semaines"),
    /délai dépassé/,
  );
  assert.match(
    compareDurations("depuis 24 heures", "délai de 30 heures"),
    /délai non dépassé/,
  );
  assert.equal(
    compareDurations("5 semaines offertes", "délai de 3 semaines"),
    "5 semaines > 3 semaines.",
  );
  assert.equal(order("2,5 kg à 3 € HT"), undefined);
});
test("Short rewrites reuse only references visible within this conversation", () => {
  const team = {
    docs: [],
    messages: [
      { agent: "user", references: [{ id: "D1", name: "shared" }] },
      {
        agent: "user",
        target: "a",
        references: [{ id: "D1", name: "targeted" }],
      },
    ],
  };
  assert.equal(referencesFor(team, { text: "Plus court." })[0].name, "shared");
  assert.equal(
    referencesFor(team, { text: "Reformule", target: "a" })[0].name,
    "targeted",
  );
  assert.deepEqual(
    referencesFor({ ...team, contextStart: 2 }, { text: "Plus court." }),
    [],
  );
});

test("Generic mail keeps supplied identities but never guesses a title or signs as a specialist", () => {
  const mail =
    "Madame,\n\nVotre demande est reçue.\n\nCordialement,  \nL’équipe Relation";
  assert.equal(
    neutralMail("Rédige un courriel.", "", mail),
    "Bonjour,\n\nVotre demande est reçue.\n\nCordialement,  \n[Signature]",
  );
  assert.equal(
    neutralMail(
      "Rédige un courriel à Madame. Signe au nom de l’équipe Relation.",
      "",
      mail,
    ),
    mail,
  );
});
test("Sentence constraints ignore citation IDs and per-agent requests", () => {
  assert.equal(
    sentenceIssue(
      "En deux phrases.",
      "Le seuil est fixé [D1]. La pièce est inconnue. [D1]",
      "French",
    ),
    "",
  );
  assert.ok(
    sentenceIssue(
      "En deux phrases.",
      "Un point. Deux points. Trois points.",
      "French",
    ),
  );
  assert.equal(
    sentenceIssue(
      "En une phrase par agent.",
      "Un point. Deux points.",
      "French",
    ),
    "",
  );
  assert.ok(sentenceIssue("In one sentence.", "Too many. Extra.", "English"));
});
test("A valid source number does not legitimize invented alternatives", () => {
  const hits = [{ id: "D1", text: "Présenter un justificatif." }];
  assert.ok(
    citationIssue(hits, "Un justificatif (reçu ou facture) [D1].", "French"),
  );
  assert.equal(
    citationIssue(
      hits,
      "Un justificatif (reçu ou facture) [D1].",
      "French",
      "Acceptez-vous un reçu ou une facture ?",
    ),
    "",
  );
});
