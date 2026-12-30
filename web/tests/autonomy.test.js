import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

async function open(t, port, model) {
  const dir = mkdtempSync(join(tmpdir(), "autonomy-"));
  const server = spawn(process.execPath, ["server/index.js"], {
    env: {
      ...process.env,
      LFM_DATA: dir,
      PORT: String(port),
      MINI_MODEL: model,
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => {
    server.kill();
    rmSync(dir, { recursive: true, force: true });
  });
  await once(server.stdout, "data");
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  t.after(() => browser.close());
  const p = await browser.newPage({ baseURL: "http://127.0.0.1:" + port });
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  t.after(() => assert.deepEqual(errors, []));
  await p.goto("/");
  await p.getByLabel("Team name").fill("Écriture");
  await p.getByLabel("Shared goal").fill("Écrire en français.");
  await p.locator(".panel input").fill("Plume");
  await p
    .getByLabel("Role and description")
    .fill("Rédige en français avec des mots simples.");
  await p.getByText("Create team").click();
  await p.getByText("Configure").waitFor();
  return p;
}

test(
  "Manual creation, navigation and capacity work without a GGUF",
  { skip: !process.env.CHROME },
  async (t) => {
    const p = await open(t, 3443, "/unavailable.gguf");
    await p.getByText("Choose model").waitFor();
    const state = await (await p.request.get("/api/state")).json();
    assert.equal(state.teams[0].agents[0].name, "Plume");
    assert.equal(state.teams[0].messages.length, 0);
    assert.equal(await p.locator("header").count(), 0);
    await p.getByRole("link", { name: "Modules" }).click();
    await p.getByRole("heading", { name: "Modules" }).waitFor();
    await p.getByRole("link", { name: "Settings" }).click();
    await p.getByText("Estimated parallel capacity").waitFor();
    const next = await p.waitForResponse((r) =>
      r.url().endsWith("/api/resources"),
    );
    const d = await next.json();
    assert.equal(d.preference, "auto");
    assert.equal(d.effective, 0);
    assert(d.otherUsage >= 0 && d.otherUsage <= d.usage);
    assert.equal(d.additional, 0);
    assert.equal(d.loaded, 0);
    assert.ok(d.os && d.total > 0 && d.count > 0);
    await p.setViewportSize({ width: 375, height: 780 });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= 375));
    await p.getByLabel("Menu").click();
    await p.getByRole("link", { name: "Settings" }).click();
    await p.getByLabel("GGUF file path").waitFor();
    const select = p.getByLabel("Parallel agents");
    assert.equal(await select.inputValue(), "auto");
    await select.selectOption("3");
    await p.getByText(/3 worker limit/).waitFor();
    await select.selectOption(String(d.maxWorkers));
    await p.getByText(new RegExp(d.maxWorkers + " worker limit")).waitFor();
    assert.equal(
      (
        await p.request.post("/api/workers", {
          data: { workers: d.maxWorkers + 1 },
        })
      ).status(),
      400,
    );
    await select.selectOption("auto");
    await p.getByText(/Auto keeps CPU/).waitFor();
    assert.equal(
      (await (await p.request.get("/api/state")).json()).workers,
      "auto",
    );
    assert.equal(await p.getByText("French examples").count(), 0);
    await p.getByLabel("Menu").click();
    await p.getByRole("link", { name: "Modules" }).click();
    const cards = p.locator(".module-card");
    await cards.first().waitFor();
    assert.equal(await cards.count(), 6);
    for (const width of [375, 1366]) {
      await p.setViewportSize({ width, height: 800 });
      const boxes = await cards.evaluateAll((nodes) =>
        nodes.map((node) => {
          const { x, y, right } = node.getBoundingClientRect();
          return { x, y, right, icon: node.querySelector("svg").clientWidth };
        }),
      );
      assert.ok(boxes.every((b) => b.right <= width && b.icon >= 40));
      assert.equal(boxes[0].y === boxes[1].y, width === 1366);
    }
    await p.setViewportSize({ width: 375, height: 800 });
    await p.getByText("Web search off").waitFor();
    const toggle = p.getByRole("switch", { name: "DuckDuckGo" });
    await toggle.click();
    await p.getByText("Enabled", { exact: true }).waitFor();
    await p.reload();
    await p.getByText("Enabled", { exact: true }).waitFor();
    await p.getByText("Automatic", { exact: true }).waitFor();
    const automatic = p.getByRole("checkbox", { name: /Automatic search/ });
    assert.equal(await automatic.isChecked(), true);
    await Promise.all([
      p.waitForResponse((r) => r.url().endsWith("/api/modules")),
      automatic.click(),
    ]);
    await p.reload();
    assert.equal(await automatic.isChecked(), false);
    await p.getByText("Needs auto search").waitFor();
    assert.equal(
      (await (await p.request.get("/api/state")).json()).webSearch,
      true,
    );
    await p.getByLabel("Menu").click();
    p.once("dialog", (d) => d.accept());
    await p.getByLabel("Delete team Écriture").click();
    await p.getByText("No teams yet").waitFor({ state: "attached" });
  },
);

test(
  "An autonomous task survives leaving the chat and can be stopped after reloading",
  { skip: !process.env.MINI_MODEL, timeout: 120000 },
  async (t) => {
    const p = await open(t, 3444, process.env.MINI_MODEL);
    const state = async () => await (await p.request.get("/api/state")).json();
    await p.getByLabel("Work mode").selectOption("deep");
    await p.getByLabel("Max rounds").fill("5");
    await p
      .getByLabel("Message")
      .fill(
        "Rédige un récit en cinq paragraphes sur la visite d’un phare en Bretagne.",
      );
    await p.getByText("Send", { exact: true }).click();
    await p.getByText("Round 1 · Draft", { exact: true }).waitFor();
    const token = (await state()).active.token;
    await p.getByRole("link", { name: "Settings" }).click();
    await p.getByText("Estimated parallel capacity").waitFor();
    await p.getByText(/Open run/).click();
    await p.reload();
    await p.getByText("Round 1 · Draft", { exact: true }).waitFor();
    assert.equal((await state()).active.token, token);
    assert.equal(await p.getByText("Interrupted").count(), 0);
    await p.getByText("Stop", { exact: true }).click();
    await p.getByText("Send", { exact: true }).waitFor();
    const saved = await state();
    assert(!saved.active);
    assert(saved.teams[0].messages[0].durationMs > 0);
    assert.equal(
      saved.teams[0].messages.filter((m) => m.agent === "user").length,
      1,
    );
  },
);

test(
  "Autonomous French exchange keeps draft, critique and revision across reloads",
  { skip: !process.env.MINI_MODEL, timeout: 180000 },
  async (t) => {
    const p = await open(t, 3445, process.env.MINI_MODEL);
    await p.getByLabel("Work mode").selectOption("deep");
    await p.getByLabel("Max rounds").fill("3");
    await p
      .getByLabel("Message")
      .fill(
        "Écris une invitation en une phrase pour une lecture vendredi à midi.",
      );
    await p.getByText("Send", { exact: true }).click();
    await p.getByText("Stop", { exact: true }).waitFor();
    await p.getByText("Send", { exact: true }).waitFor({ timeout: 150000 });
    const {
      teams: [{ messages }],
    } = await (await p.request.get("/api/state")).json();
    assert.deepEqual(
      messages.slice(1, -1).map((m) => m.phase),
      ["Draft", "Critique", "Revision"],
    );
    assert.match(messages[2].text, /^À vérifier/);
    assert.equal(messages[0].reviews.length, 3);
    assert(messages.every((m) => m.text && !m.partial));
    assert.equal(messages.at(-1).agent, "summary");
    await p.reload();
    assert(messages[0].durationMs > 0);
    await p.getByText(/Task time/).waitFor();
    await p.locator("details.reviews summary").click();
    await p.locator(".reviews .review").nth(2).waitFor();
    assert.equal(await p.locator(".reviews .review").count(), 3);
    await p.locator(".review details summary").first().click();
    await p.locator(".review .markdown").first().waitFor();
    await p.getByText("Parallel", { exact: true }).click();
    assert.equal(await p.locator(".entries article:not(.user)").count(), 3);
  },
);
