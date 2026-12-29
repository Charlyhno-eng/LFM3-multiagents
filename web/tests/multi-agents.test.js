import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

test(
  "Local LFM3 Multi-Agents",
  { skip: !process.env.MINI_MODEL, timeout: 300000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "multi-agents-"));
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
    await p.getByLabel("Team name").fill("Shop");
    for (const [i, name] of ["Inventory", "Sales", "Accounting"].entries()) {
      if (i) await click("Add agent");
      await p.locator(".panel input").last().fill(name);
      await p
        .locator(".panel textarea")
        .last()
        .fill(name + " specialist");
    }
    await p
      .getByLabel("Shared goal")
      .fill(
        "I run a shop. I want to track inventory, analyze sales and prepare my accounts.",
      );
    assert.equal(await p.locator(".example").count(), 0);
    await click("Create team");
    await wait("Configure");
    const team = (await state()).teams[0];
    console.log(
      team.name,
      team.agents.map((a) => a.name),
    );
    assert(team.agents.length >= 2);
    assert.match(JSON.stringify(team.agents), /stock|inventory/i);
    await p.setViewportSize({ width: 1440, height: 900 });
    await click("Parallel");
    await p.locator(".thread").nth(2).waitFor();
    assert.equal(await p.locator(".thread").count(), 3);
    await p.locator(".thread-head button").first().click();
    assert.equal(await p.locator(".thread").count(), 1);
    await click("Parallel");
    await p.setViewportSize({ width: 390, height: 844 });
    await p.getByLabel("Next agents").click();
    assert.equal(await p.locator(".thread").count(), 1);
    await p.getByLabel("Previous agents").click();
    await p.getByLabel("Work mode").selectOption("direct");
    await p.getByLabel("Recipient").selectOption("all");
    await p.fill(
      "textarea",
      "I sell 10 bags at 20 euros each. Answer in one sentence of 10 words.",
    );
    await click("Send");
    await p.locator("article").first().waitFor();
    await wait("Send");
    const history = (await state()).teams[0].messages;
    assert.equal(history.length, team.agents.length + 2);
    assert.equal(history.at(-1).agent, "summary");
    await click("Answer");
    assert(history.every((m) => m.text.trim() && !m.partial));
    await p.getByLabel("Recipient").selectOption("");
    await p.fill(
      "textarea",
      "Analyse mes ventes de 2 sacs à 10 euros en une phrase.",
    );
    await click("Send");
    await wait("Stop");
    await p.fill("textarea", "Plus court.");
    await click("Queue");
    await wait("Unqueue");
    await p.waitForFunction(() =>
      Array.from(document.querySelectorAll("article")).some((a) =>
        a.innerText.includes("Plus court."),
      ),
    );
    await wait("Send");
    const more = (await state()).teams[0].messages.slice(history.length);
    assert.deepEqual(
      more.map((m) => m.agent),
      ["user", team.agents[1].id, "user", team.agents[1].id],
    );
    await p.reload();
    await click("Configure");
    await click("Add agent");
    await p.locator(".panel input").last().fill("Tester");
    await p.locator(".panel textarea").last().fill("Tester");
    await click("Save");
    await p.setViewportSize({ width: 1440, height: 900 });
    await click("Parallel");
    await p.getByLabel("Next agents").click();
    await p.locator(".thread-head b", { hasText: "Tester" }).waitFor();
    assert.equal(await p.locator(".thread").count(), 3);
    await p.getByLabel("Recipient").selectOption({ label: "Tester" });
    await p.fill("textarea", "Tell a long story.");
    await click("Send");
    await wait("Stop");
    await p
      .locator(
        ".thread article.user:has-text('Tell a long story') + article .markdown",
      )
      .first()
      .waitFor();
    await click("Stop");
    await wait("Send");
    const interrupted = (await state()).teams[0].messages;
    assert.equal(interrupted.at(-2).text, "Tell a long story.");
    assert(interrupted.at(-1).partial && interrupted.at(-1).text);
    await p.fill("textarea", "Just say hello.");
    await click("Send");
    await wait("Stop");
    await wait("Send");
    assert.equal((await state()).teams[0].messages.at(-1).name, "Tester");
    p.on("dialog", (d) => d.accept());
    await click("Configure");
    await p.getByLabel("Remove agent").last().click();
    await click("Save");
    await wait("Configure");
    assert.equal((await state()).teams[0].agents.length, team.agents.length);
    await click("Configure");
    await p.locator(".page").getByText("Delete team").click();
    await wait("Create team");
    assert.equal((await state()).teams.length, 0);
    assert.deepEqual(errors, []);
  },
);
