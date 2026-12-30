import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright";

test(
  "References stay with their conversation across switching, reload and removal",
  { skip: !process.env.CHROME, timeout: 60000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "references-"));
    const server = spawn(process.execPath, ["server/index.js"], {
      env: {
        ...process.env,
        LFM_DATA: dir,
        MINI_MODEL: "/unavailable.gguf",
        PORT: "3446",
      },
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
    const p = await browser.newPage({
      baseURL: "http://127.0.0.1:3446",
      viewport: { width: 390, height: 844 },
    });
    const team = async () =>
      (await (await p.request.get("/api/state")).json()).teams[0];
    p.setDefaultTimeout(7000);
    await p.goto("/");
    await p.getByText("Service client", { exact: true }).click();
    assert.equal(
      await p.getByLabel("Team name").inputValue(),
      "Service client",
    );
    const file = p.locator('input[type="file"]');
    const upload = (buffer) =>
      file.setInputFiles({
        name: "retours.md",
        mimeType: "text/markdown",
        buffer,
      });
    await upload(Buffer.from([0xff]));
    await p.getByRole("alert").waitFor();
    const text = "Règle interne. Retour sous 21 jours.";
    await upload(Buffer.from(text));
    await p.getByText("retours.md", { exact: true }).click();
    await p.getByText(text).waitFor();
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await p.getByText("Create team").click();
    await p.getByText("Configure").waitFor();
    assert.equal((await team()).docs[0].text, text);
    await p.setViewportSize({ width: 1250, height: 800 });
    await p.getByLabel("New chat in Service client").click();
    await p.locator(".branches").getByText("retours.md").waitFor();
    assert.deepEqual((await team()).docs, []);
    await p.locator(".branches").getByText("retours.md").click();
    await p
      .locator(".branches [aria-current=page]")
      .getByText("retours.md")
      .waitFor();
    await p.reload();
    await p.getByText("Configure").click();
    await p.getByLabel("Remove retours.md").click();
    await p.getByText("Save", { exact: true }).click();
    await p.getByText("Configure").waitFor();
    assert.deepEqual((await team()).docs, []);
    const { id, version, goal, name, agents } = await team();
    const invalid = await p.request.post("/api/edit", {
      data: {
        id,
        version,
        goal,
        name,
        agents,
        action: "update",
        docs: [{ name: "file", text: "x".repeat(96001) }],
      },
    });
    assert.equal(invalid.status(), 400);
    assert.equal((await team()).version, version);
    // Exercise export on a completed, synthetic checkpoint without inference.
    const state = await (await p.request.get("/api/state")).json();
    state.teams[0].messages = [
      { agent: "user", text: "Earlier private request", target: agents[1].id },
      {
        agent: agents[1].id,
        text: "Private answer",
        name: agents[1].name,
        final: true,
      },
      {
        agent: "user",
        text: "Délai ?",
        references: [{ id: "D1", name: "retours.md", offset: 0, text }],
      },
      { agent: agents[0].id, text: "Hidden draft", name: agents[0].name },
      {
        agent: "summary",
        name: "Final answer",
        text: "21 jours [D1]",
        warning: "Check conditions",
        final: true,
      },
    ];
    await p.route("**/api/state", (route) => route.fulfill({ json: state }));
    await p.reload();
    await p.getByText(/Local references · 1/).click();
    await p.getByText(text).waitFor();
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      p
        .getByText(/Export answer/)
        .last()
        .click(),
    ]);
    const result = readFileSync(await download.path(), "utf8");
    assert.match(result, /21 jours \[D1\]/);
    assert.ok(result.includes(text));
    assert.match(result, /Check conditions/);
    assert.doesNotMatch(result, /private|Hidden draft/i);
  },
);
