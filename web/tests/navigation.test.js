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
  "Legacy team, isolated conversations and scoped deletion",
  { skip: !process.env.CHROME, timeout: 30000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "navigation-"));
    const db = new DatabaseSync(join(dir, "studio.sqlite"));
    db.exec("CREATE TABLE items (id TEXT PRIMARY KEY,value TEXT NOT NULL)");
    const team = {
      id: crypto.randomUUID(),
      version: 1,
      name: "Inventory & Sales Operations",
      goal: "Manage our store",
      agents: ["Stock", "Sales", "Accounts"].map((name) => ({
        id: crypto.randomUUID(),
        name,
        role: name,
      })),
      messages: [
        { agent: "user", text: "How many bags remain?" },
        { agent: "old", text: "Seven bags." },
      ],
      brief: "Store A",
    };
    db.prepare("INSERT INTO items VALUES (?,?)").run(
      team.id,
      JSON.stringify(team),
    );
    db.close();
    const server = spawn(process.execPath, ["server/index.js"], {
      env: { ...process.env, LFM_DATA: dir, PORT: "3438" },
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
    const p = await browser.newPage({ viewport: { width: 1250, height: 800 } });
    p.setDefaultTimeout(4000);
    await p.goto("http://127.0.0.1:3438/team/" + team.id);
    const click = (text) => p.getByText(text, { exact: true }).first().click();
    await p.getByText("Seven bags.").waitFor();
    if (process.env.PREVIEW) await p.screenshot({ path: "/tmp/desktop.png" });
    const heading = p.locator(".team-toggle");
    await heading.click();
    assert.equal(await p.locator(".branches").count(), 0);
    await p.getByText("Seven bags.").waitFor();
    await heading.click();
    await p.locator(".branches").waitFor();
    await p.getByLabel("New chat in " + team.name).click();
    await p.getByText("Start a conversation").waitFor();
    assert.equal(await p.getByText("Store A").count(), 0);
    await click("Configure");
    await p.getByLabel("Conversation context").fill("Store B");
    await click("Save");
    await p.locator(".context summary").click();
    await p.getByText("Store B").waitFor();
    await click("How many bags remain?");
    await p.getByText("Seven bags.").waitFor();
    await p.reload();
    await p.locator(".context summary").click();
    await p.getByText("Store A").waitFor();
    await p.locator(".context summary").click();
    await p.setViewportSize({ width: 390, height: 844 });
    if (process.env.PREVIEW) await p.screenshot({ path: "/tmp/mobile.png" });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    p.once("dialog", (d) => d.accept());
    await click("Delete chat");
    await p.getByText("Start a conversation").waitFor();
    await p.locator(".context summary").click();
    await p.getByText("Store B").waitFor();
    await click("Configure");
    p.once("dialog", (d) => d.dismiss());
    await click("Delete team");
    p.once("dialog", (d) => d.accept());
    await click("Delete team");
    await p.getByText("No teams yet").waitFor({ state: "attached" });
  },
);
