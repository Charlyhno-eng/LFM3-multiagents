import { test } from "node:test";
import assert from "node:assert/strict";
import { route } from "../server/route.js";
const shop = [
  "Inventory Analyst",
  "Sales Analyst",
  "Accounts Payable Specialist",
];
const software = ["Software Architect", "Developer", "QA Tester"];
const blog = ["Content writer", "SEO specialist", "Marketing"];
async function plan(names, question, target = "", messages = []) {
  const agents = names.map((name, i) => ({
    name,
    id: String(i + 1),
    role: name,
  }));
  const result = await route(
    null,
    new AbortController().signal,
    { agents, messages },
    question,
    target,
  );
  return result.map((group) => group.map((a) => a.id).join("+")).join(">");
}
for (const [names, q, expected] of [
  [shop, "Quels articles dois-je réapprovisionner ?", "1"],
  [shop, "Analyse mes ventes de juin", "2"],
  [shop, "Comment enregistrer une facture fournisseur ?", "3"],
  [shop, "Compare sales by region", "2"],
  [
    shop,
    "Calcule les ventes puis transmets le montant à la comptabilité",
    "2>3",
  ],
  [shop, "Analyse les ventes et vérifie les stocks", "2+1"],
  [shop, "Simule une journée entière avec toute l’équipe", "1+2+3"],
  [shop, "Sales and sales revenue", "2"],
  [software, "Write a JS function to reverse a string", "2"],
  [software, "Écris une fonction puis fais-la tester", "2>3"],
  [software, "Propose une architecture pour mon site", "1"],
  [software, "Test the login form", "3"],
  [software, "Fix the issue then test the patch", "2>3"],
  [blog, "Rédige un article puis optimise le référencement", "1>2"],
  [blog, "marketing and SEO", "3+2"],
])
  test(q, async () => assert.equal(await plan(names, q), expected));
test("follow-up continues with the last recipient and ignores direct messages", async () => {
  assert.equal(
    await plan(shop, "Plus court.", "", [
      { agent: "user", route: [["2"], ["3"]] },
      { agent: "user", target: "1", route: [["1"]] },
    ]),
    "3",
  );
});
test("manual overrides", async () => {
  assert.equal(await plan(shop, "stock", "3"), "3");
  assert.equal(await plan(shop, "stock", "all"), "1+2+3");
  await assert.rejects(plan(shop, "stock", "4"), /existing/);
});
for (const [q, expected] of [
  [
    "Je veux juste que tu me fasses un exemple pour voir comment ça fonctionne.",
    "1+2+3",
  ],
  ["Montre-moi un exemple de facture", "3"],
  ["Compare stocks, ventes et comptabilité", "1+2+3"],
  ["Inventory, sales, accounts", "1+2+3"],
  ["Stocks et ventes puis comptabilité", "1+2>3"],
  ["Fais un bilan global", "1+2+3"],
  ["Give me an example of a sales report", "2"],
])
  test(q, async () => assert.equal(await plan(shop, q), expected));
test(
  "Local classifier returns valid recipients for an implicit request",
  { skip: !process.env.MINI_MODEL },
  async (t) => {
    const { unload } = await import("../server/engine.js");
    t.after(unload);
    const agents = ["Inventory Analyst", "Sales Analyst", "Accountant"].map(
      (name) => ({ name, id: name, role: name }),
    );
    const groups = await route(
      process.env.MINI_MODEL,
      new AbortController().signal,
      { agents, messages: [] },
      "How many items should I order next week?",
    );
    assert(groups[0].some((a) => a.name === "Inventory Analyst"));
  },
);
