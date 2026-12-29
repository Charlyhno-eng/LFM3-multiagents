import { test } from "node:test";
import assert from "node:assert/strict";
import { discuss } from "../server/team.js";
import { unload } from "../server/engine.js";

test(
  "Sales passes a total to accounts, inventory reuses the quantity",
  { skip: !process.env.MINI_MODEL, timeout: 180000 },
  async (t) => {
    t.after(unload);
    const team = {
      goal: "I run a shop. I want to track inventory, analyze sales and prepare my accounts.",
      agents: [
        "Inventory Analyst",
        "Sales Analyst",
        "Accounts Payable Specialist",
      ].map((name) => ({ name, role: name, id: name })),
      messages: [],
    };
    const ask = async (question) => {
      const result = await discuss(
        process.env.MINI_MODEL,
        new AbortController().signal,
        team,
        question,
        "",
        () => {},
        undefined,
        { mode: "direct" },
      );
      const turn = result.messages.slice(team.messages.length);
      Object.assign(team, result);
      return turn;
    };
    const first = await ask(
      "Calcule le total des ventes de 3 sacs à 20 euros puis indique le montant à facturer en comptabilité. Une phrase par agent.",
    );
    assert.deepEqual(first[0].route, [
      [team.agents[1].id],
      [team.agents[2].id],
    ]);
    assert.match(first[1].text, /\b60\b/);
    assert.match(first[2].text, /\b60\b/);
    assert.equal(first.at(-1).agent, "summary");
    assert.match(first.at(-1).text, /\b60\b/);
    const second = await ask(
      "Avant cette vente il y avait 12 sacs en stock. Combien reste-t-il ? Une phrase.",
    );
    assert.equal(second.length, 2);
    assert.equal(second[1].agent, team.agents[0].id);
    assert.match(second[1].text, /\b9\b/);
  },
);
