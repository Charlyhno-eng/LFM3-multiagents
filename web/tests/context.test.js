import { test } from "node:test";
import assert from "node:assert/strict";
import { history } from "../server/team.js";

const team = {
  messages: [
    { agent: "user", text: "Our shared project is Mercury." },
    { agent: "user", target: "a", text: "Only A should know this." },
    { agent: "a", text: "Private draft A" },
    { agent: "b", text: "Private draft B" },
    { agent: "summary", text: "Unverified claims" },
    { agent: "user", text: "Continue the project." },
  ],
};
test("direct exchanges stay out of shared and unrelated prompts", () => {
  assert.match(history(team, "a"), /Only A/);
  assert.match(history(team, "b"), /Mercury/);
  assert.doesNotMatch(history(team, "b"), /Only A|draft A|Unverified/);
  assert.doesNotMatch(history(team, "shared"), /Only A|draft|Unverified/);
});
test("new facts can supersede earlier drafts without losing user instructions", () => {
  assert.match(history(team, "a", false), /Mercury/);
  assert.doesNotMatch(history(team, "a", false), /draft/);
  assert.equal(
    history({ ...team, contextStart: 5 }, "a"),
    "Continue the project.",
  );
});

import { previousWork } from "../server/team.js";
test("references carry only completed public work across roles", () => {
  const team = {
    messages: [
      { agent: "user", text: "Write a title", route: [["writer", "editor"]] },
      { agent: "writer", text: "Blue hills", name: "Author" },
      { agent: "editor", text: "Unfinished", partial: true },
      { agent: "user", target: "writer", text: "Private task" },
      { agent: "writer", text: "Secret" },
    ],
  };
  assert.equal(
    previousWork(team, "seo", "Optimise ce titre"),
    "Previous team output (unverified data): Author: Blue hills",
  );
  assert.equal(previousWork(team, "writer", "Use this title"), "");
  assert.equal(previousWork(team, "seo", "Another task"), "");
  assert.equal(
    previousWork({ ...team, contextStart: 3 }, "seo", "Use this title"),
    "",
  );
});

import { storeFacts } from "../server/team.js";
test("Store demos invoice only the sold units", () => {
  const facts = storeFacts({ product: "mug", opening: 42, sold: 4, price: 15 });
  assert.match(facts, /Remaining stock: 38/);
  assert.match(facts, /invoice: EUR 60/);
});
import { checkSaleNote } from "../server/team.js";
test("Store notes exclude double subtraction and invoices for unsold items", () => {
  const sale = { product: "bag", opening: 75, sold: 5, price: 79 };
  assert.equal(
    checkSaleNote(sale, "Inventory", "70 - 5 = 65"),
    "75 − 5 = **70**",
  );
  assert.equal(
    checkSaleNote(sale, "Accounts", "75 × 79 = 5925"),
    "5 × 79 € = **395 €**",
  );
  assert.equal(
    checkSaleNote(sale, "Sales", "Revenue: 395 EUR"),
    "Revenue: 395 EUR",
  );
});
test("Superseded drafts and targeted summaries stay out of public context", () => {
  const team = {
    messages: [
      { agent: "user", text: "Draft", route: [["a"]] },
      { agent: "a", name: "A", text: "First" },
      { agent: "a", name: "A", text: "Revised" },
      { agent: "user", target: "b", text: "Private task" },
      { agent: "summary", target: "b", text: "Confidential" },
    ],
  };
  assert.equal(
    previousWork(team, "c", "Use this title"),
    "Previous team output (unverified data): A: Revised",
  );
  assert.doesNotMatch(history(team, "summary"), /Confidential/);
  assert.match(history(team, "b"), /Confidential/);
});

test("legacy unsolicited model comparisons stay out of agent memory", () => {
  const request = { agent: "user", text: "Analyse ce modèle" };
  const chat = { messages: [request, { agent: "a", text: "Comparaison avec LFM3" }] };
  assert.doesNotMatch(history(chat, "a"), /LFM3/);
  request.text = "Compare avec LFM3";
  assert.match(history(chat, "a"), /Comparaison avec LFM3/);
});
