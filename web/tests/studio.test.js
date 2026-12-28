import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

test(
  "Studio local avec LFM3",
  { skip: !process.env.MINI_MODEL, timeout: 300000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "studio-"));
    const server = spawn(process.execPath, ["server/index.js"], {
      env: { ...process.env, LFM_DATA: dir, PORT: "3437" },
      stdio: ["ignore", "pipe", "inherit"],
    });
    t.after(() => {
      server.kill();
      rmSync(dir, { recursive: true, force: true });
    });
    await once(server.stdout, "data");
    const base = "http://127.0.0.1:3437";
    const state = async () => await (await fetch(base + "/api/state")).json();
    assert.equal((await state()).teams.length, 0);
    assert.equal(
      (
        await fetch(base + "/api/state", {
          headers: { Origin: "https://example.org" },
        })
      ).status,
      403,
    );
    const browser = await chromium.launch({
      executablePath: process.env.CHROME,
    });
    t.after(() => browser.close());
    const p = await browser.newPage();
    p.setDefaultTimeout(180000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const click = (text) => p.getByText(text, { exact: true }).first().click();
    const wait = (text) => p.getByText(text, { exact: true }).first().waitFor();
    await p.goto(base);
    await click("Gestion de boutique");
    await click("Créer mon équipe");
    await wait("Configurer");
    const team = (await state()).teams[0];
    console.log(
      team.name,
      team.agents.map((a) => a.name),
    );
    assert(team.agents.length >= 2);
    assert.match(JSON.stringify(team.agents), /stock/i);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.fill(
      "textarea",
      "Je vends 10 sacs à 20 euros. Réponds en une phrase de 10 mots.",
    );
    await click("Envoyer");
    await p.locator("article").first().waitFor();
    await wait("Envoyer");
    const history = (await state()).teams[0].messages;
    assert.equal(history.length, team.agents.length + 2);
    assert.equal(history.at(-1).agent, "summary");
    await p.reload();
    await click("Configurer");
    await click("Ajouter un agent");
    await p.locator(".panel input").last().fill("Testeur");
    await p.locator(".panel textarea").last().fill("Tester");
    await click("Enregistrer");
    await p.selectOption("select", { label: "Testeur" });
    await p.fill("textarea", "Raconte une longue histoire.");
    await click("Envoyer");
    await wait("Arrêter");
    await p.waitForTimeout(500);
    await click("Arrêter");
    await wait("Envoyer");
    assert.equal((await state()).teams[0].messages.length, history.length);
    await p.fill("textarea", "Dis seulement bonjour.");
    await click("Envoyer");
    await wait("Arrêter");
    await wait("Envoyer");
    assert.equal((await state()).teams[0].messages.at(-1).name, "Testeur");
    p.on("dialog", (d) => d.accept());
    await click("Configurer");
    await p.getByLabel("Retirer cet agent").last().click();
    await click("Enregistrer");
    await wait("Configurer");
    assert.equal((await state()).teams[0].agents.length, team.agents.length);
    await click("Configurer");
    await click("Supprimer l’équipe");
    await wait("Créer mon équipe");
    assert.equal((await state()).teams.length, 0);
    assert.deepEqual(errors, []);
  },
);
