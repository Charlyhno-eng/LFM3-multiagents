import { documents } from "./references.js";
import { resources } from "./resources.js";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { unload, setWorkers } from "./engine.js";
import { budget } from "./rounds.js";
import { discuss } from "./team.js";

process.umask(0o077);
const home = homedir(),
  dir = process.env.LFM_DATA || join(home, ".local/share/lfm3-studio");
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(join(dir, "studio.sqlite"));
db.exec(
  "CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, value TEXT NOT NULL)",
);
const get = (id) =>
  JSON.parse(
    db.prepare("SELECT value FROM items WHERE id=?").get(id)?.value || "null",
  );
const put = (id, data) =>
  db
    .prepare("INSERT OR REPLACE INTO items VALUES (?,?)")
    .run(id, JSON.stringify(data));
function initialModel() {
  if (process.env.MINI_MODEL) return resolve(process.env.MINI_MODEL);
  if (get("model")) return get("model");
  try {
    return readFileSync(
      join(
        process.env.XDG_CONFIG_HOME || join(home, ".config"),
        "LFM3ngine/model-path",
      ),
      "utf8",
    ).trim();
  } catch {
    return join(home, "LFM3-1.7B-Q4_K_M.gguf");
  }
}
let preference = get("workers") ?? "auto";
if (preference !== "auto") setWorkers(preference);
let model = initialModel(),
  busy = false;
function valid(path) {
  return (
    path.endsWith(".gguf") &&
    statSync(path, { throwIfNoEntry: false })?.isFile()
  );
}
function field(value, max) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > max ||
    value.includes("\0")
  )
    throw new Error("Empty, invalid or oversized field.");
  return value.trim();
}
const port = Number(process.env.PORT || 3210),
  app = express();
const dist = fileURLToPath(new URL("../dist", import.meta.url));
app.use((req, res, next) => {
  const host = req.headers.host;
  if (
    !["127.0.0.1:" + port, "localhost:" + port].includes(host) ||
    (req.headers.origin && req.headers.origin !== "http://" + host)
  )
    return res.sendStatus(403);
  res.set(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  );
  next();
});
app.use("/api", express.json({ limit: "256kb" }), (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "GET") {
    if (!req.is("application/json")) return res.sendStatus(415);
    if (busy && req.path !== "/stop")
      return res
        .status(409)
        .json({ error: "A generation is already in progress." });
  }
  next();
});
app.get("/api/resources", async (_, res) =>
  res.json(await resources(valid(model) ? model : null, preference)),
);
app.get("/api/state", (_, res) =>
  res.json({
    active: active && {
      id: active.id,
      token: active.token,
      stage: active.stage,
      speakers: active.speakers,
    },
    workers: preference,
    webSearch: [true, "auto"].includes(get("webSearch")),
    autoSearch: get("webSearch") === "auto",
    model,
    ready: !!valid(model),
    teams: db
      .prepare(
        "SELECT value FROM items WHERE id NOT IN ('model','webSearch','workers') ORDER BY rowid DESC",
      )
      .all()
      .map((row) => JSON.parse(row.value)),
  }),
);
app.post("/api/workers", (req, res) => {
  const count = req.body.workers;
  if (count !== "auto") setWorkers(count);
  put("workers", count);
  preference = count;
  res.json({ workers: preference });
});
app.post("/api/modules", (req, res) => {
  const { webSearch, autoSearch = false } = req.body;
  if (typeof webSearch !== "boolean" || typeof autoSearch !== "boolean")
    throw Error("Invalid setting");
  put("webSearch", webSearch && autoSearch ? "auto" : webSearch);
  res.json({ webSearch, autoSearch: webSearch && autoSearch });
});
app.post("/api/model", (req, res) => {
  const path = resolve(field(req.body.path, 4096).replace(/^~\//, home + "/"));
  if (!valid(path)) throw new Error("GGUF file not found on the local server.");
  put("model", path);
  model = path;
  unload();
  res.json({ model });
});
function current(body) {
  const team = get(field(body.id, 36));
  if (!team?.agents || team.version !== body.version)
    throw new Error("Team changed or deleted. Reload the page.");
  return team;
}
function save(team) {
  team.version = (team.version || 0) + 1;
  put(team.id, team);
  return team;
}
app.post("/api/edit", (req, res) => {
  const b = req.body,
    t =
      b.action === "create"
        ? { id: crypto.randomUUID(), messages: [] }
        : current(b);
  if (b.action === "delete") {
    db.prepare("DELETE FROM items WHERE id=?").run(t.id);
    return res.json({});
  }
  if (["newChat", "openChat", "deleteChat"].includes(b.action)) {
    const {
      chatId = t.id,
      messages,
      brief = "",
      docs = [],
      contextStart = 0,
    } = t;
    const chats = (t.chats ??= []);
    let next;
    if (b.action === "openChat") {
      const index = chats.findIndex((c) => c.chatId === b.openId);
      if (index < 0) throw new Error("Conversation unavailable.");
      next = chats.splice(index, 1)[0];
    }
    if (b.action === "deleteChat") next = chats.shift();
    else if (messages.length || brief || docs.length)
      chats.unshift({ chatId, messages, brief, docs, contextStart });
    Object.assign(
      t,
      { docs: [] },
      next || {
        chatId: crypto.randomUUID(),
        messages: [],
        brief: "",
        contextStart: 0,
      },
    );
  } else if (b.action === "clear") {
    t.messages = [];
    t.brief = "";
    t.docs = [];
    t.contextStart = 0;
  } else {
    t.name = field(b.name, 60);
    const goal = field(b.goal, 1600);
    const brief = b.brief?.trim() ? field(b.brief, 1600) : "";
    const docs = documents(b.docs === undefined ? t.docs || [] : b.docs);
    if (
      goal !== t.goal ||
      brief !== (t.brief || "") ||
      JSON.stringify(docs) !== JSON.stringify(t.docs || [])
    )
      t.contextStart = t.messages.length;
    if (goal !== t.goal)
      for (const chat of t.chats || [])
        chat.contextStart = chat.messages.length;
    t.docs = docs;
    t.goal = goal;
    t.brief = brief;
    delete t.synthesis;
    if (!Array.isArray(b.agents) || !b.agents.length)
      throw new Error("Add at least one agent.");
    const ids = new Set();
    t.agents = b.agents.map((a) => {
      const id = field(a.id, 36);
      if (ids.has(id) || !/^[a-f0-9-]{36}$/.test(id))
        throw new Error("Invalid identifier.");
      ids.add(id);
      return { id, name: field(a.name, 60), role: field(a.role, 800) };
    });
  }
  res.json(save(t));
});
let active;
app.post("/api/stop", (req, res) => {
  if (active && active.token === req.body.token) active.controller.abort();
  res.json({});
});
app.post("/api/run", async (req, res) => {
  if (!valid(model)) throw new Error("Select a GGUF file in Settings.");
  const b = req.body,
    team = current(b);
  budget(b.mode, b.maxRounds, team.agents.length);
  const input = field(b.input, 1600);
  const token = field(b.token, 64);
  const started = performance.now();
  busy = true;
  const controller = new AbortController();
  active = { token, controller, id: team.id };
  res.type("application/x-ndjson");
  res.flushHeaders();
  const send = (data) => {
    if (controller.signal.aborted && !data.team && !data.error) return;
    if (data.stage !== undefined) active.stage = data.stage;
    if (data.active) active.speakers = data.active;
    if (!res.destroyed) res.write(JSON.stringify(data) + "\n");
  };
  let snapshot;
  let lastWrite = 0;
  function checkpoint(messages, brief, force) {
    if (controller.signal.aborted) return;
    if (
      !snapshot ||
      snapshot.messages.length !== team.messages.length + messages.length
    ) {
      snapshot = { ...team, messages: team.messages.concat(messages), brief };
    }
    snapshot.brief = brief;
    if (force || Date.now() - lastWrite > 1000) {
      save(snapshot);
      team.version = snapshot.version;
      lastWrite = Date.now();
    }
  }
  let checked = -Infinity;
  async function adjustPool() {
    if (performance.now() - checked < 3000) return;
    const capacity = await resources(model, preference, controller.signal);
    controller.signal.throwIfAborted();
    if (!capacity.effective) {
      unload();
      throw Error(
        "Insufficient available memory. Close other apps and try again.",
      );
    }
    setWorkers(capacity.effective);
    checked = performance.now();
  }
  try {
    await discuss(
      model,
      controller.signal,
      team,
      input,
      b.target,
      send,
      checkpoint,
      {
        ...b,
        adjustPool,
        webSearch: [true, "auto"].includes(get("webSearch")),
        autoSearch: get("webSearch") === "auto",
      },
    );
    snapshot.messages[team.messages.length].durationMs = Math.round(
      performance.now() - started,
    );
    send({ team: save(snapshot) });
  } catch (err) {
    const stopped = controller.signal.aborted;
    controller.abort();
    if (snapshot) {
      const request = snapshot.messages[team.messages.length];
      request.durationMs = Math.round(performance.now() - started);
      request.interruption = stopped ? "Stopped" : err.message;
      send({ team: save(snapshot), warning: stopped ? null : err.message });
    } else send({ error: stopped ? "Stopped" : err.message });
  } finally {
    active = null;
    busy = false;
    res.end();
  }
});
app.use("/api", (_, res) => res.sendStatus(404));
app.use(express.static(dist));
app.get(/.*/, (_, res) => res.sendFile(join(dist, "index.html")));
app.use((err, req, res, next) => res.status(400).json({ error: err.message }));
app.listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
