import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { DatabaseSync } from "node:sqlite";

test(
  "Follow one writer, two parallel specialists and the final synthesis",
  { skip: !process.env.CHROME || !process.env.MINI_MODEL, timeout: 180000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "navigation-"));
    const db = new DatabaseSync(join(dir, "studio.sqlite"));
    db.exec("CREATE TABLE items (id TEXT PRIMARY KEY,value TEXT NOT NULL)");
    const team = {
      id: crypto.randomUUID(),
      version: 1,
      name: "Nuit des étoiles",
      goal: "Organize a stargazing evening for families in France.",
      brief:
        "La Nuit des Pins : observation gratuite des étoiles au parc des Pins, samedi à 21 h.",
      messages: [],
      agents: [
        [
          "Copywriter",
          "Write a concise French invitation. Keep the event name unchanged.",
        ],
        [
          "Marketing",
          "Write a short, inviting French tagline for the chosen title.",
        ],
        ["Designer", "Choose two contrasting colors for the event in French."],
      ].map(([name, role]) => ({ name, role, id: crypto.randomUUID() })),
    };
    db.prepare("INSERT INTO items VALUES (?,?)").run(
      team.id,
      JSON.stringify(team),
    );
    // The test requires two simultaneous speakers. Auto can legitimately
    // select one worker when other inference jobs are using the CPU.
    db.prepare("INSERT INTO items VALUES (?,?)").run("workers", "2");
    db.close();
    const server = spawn(process.execPath, ["server/index.js"], {
      env: { ...process.env, LFM_DATA: dir, PORT: "3441" },
    });
    t.after(() => {
      server.kill();
      rmSync(dir, { recursive: true, force: true });
    });
    await once(server.stdout, "data");
    const browser = await chromium.launch({
      executablePath: process.env.CHROME,
    });
    t.after(() => browser.close());
    const p = await browser.newPage({ viewport: { width: 1440, height: 800 } });
    p.setDefaultTimeout(90000);
    await p.goto("http://127.0.0.1:3441/team/" + team.id);
    const heads = () => p.locator(".thread-head b").allTextContents();
    await p.getByLabel("Work mode").selectOption("direct");
    await p.fill(
      "textarea",
      "Rédige une invitation courte pour La Nuit des Pins puis propose une accroche marketing pour les familles et choisis deux couleurs pour le design de l’affiche. Réponse finale en trois puces très courtes.",
    );
    await p.getByText("Send", { exact: true }).click();
    await p.locator(".thread-head b", { hasText: "Copywriter" }).waitFor();
    assert.deepEqual(await heads(), ["Copywriter"]);
    await p.locator(".thread-head b", { hasText: "Designer" }).waitFor();
    assert.deepEqual(await heads(), ["Marketing", "Designer"]);
    await p.locator(".thread-head b", { hasText: "Final answer" }).waitFor();
    await p.getByText("Send", { exact: true }).waitFor();
    const result = (
      await (await p.request.get("http://127.0.0.1:3441/api/state")).json()
    ).teams[0];
    assert.deepEqual(
      result.messages.map((m) => m.agent),
      ["user", ...team.agents.map((a) => a.id), "summary"],
    );
    assert(result.messages.every((m) => m.text && !m.partial));
    if (process.env.DEMO_OUTPUT)
      (await import("node:fs")).writeFileSync(
        process.env.DEMO_OUTPUT,
        JSON.stringify(result),
      );
    await p.reload();
    await p
      .getByText("Team synthesis · Copywriter + Marketing + Designer")
      .waitFor();
    const answer = await p
      .locator(".entries article")
      .last()
      .locator(".markdown")
      .innerText();
    await p.getByText("Parallel", { exact: true }).click();
    assert.equal(await p.locator(".combined .markdown").innerText(), answer);
    assert.deepEqual(
      await heads(),
      team.agents.map((a) => a.name),
    );
    await p.setViewportSize({ width: 390, height: 844 });
    await p.getByLabel("Next agents").waitFor();
    assert(await p.locator(".combined").isVisible());
  },
);
