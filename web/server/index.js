import express from "express";
import { DatabaseSync } from "node:sqlite";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { unload } from "./engine.js";
import { design, discuss } from "./team.js";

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
    throw new Error("Champ vide, invalide ou trop long.");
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
    if (busy)
      return res
        .status(409)
        .json({ error: "Une génération est déjà en cours." });
  }
  next();
});
app.get("/api/state", (_, res) =>
  res.json({
    model,
    ready: !!valid(model),
    teams: db
      .prepare("SELECT value FROM items WHERE id!='model' ORDER BY rowid DESC")
      .all()
      .map((row) => JSON.parse(row.value)),
  }),
);
app.post("/api/model", (req, res) => {
  const path = resolve(field(req.body.path, 4096).replace(/^~\//, home + "/"));
  if (!valid(path))
    throw new Error("Fichier GGUF introuvable sur le serveur local.");
  put("model", path);
  model = path;
  unload();
  res.json({ model });
});
function current(body) {
  const team = get(field(body.id, 36));
  if (!team?.agents || team.version !== body.version)
    throw new Error("Équipe modifiée ou supprimée. Rechargez la page.");
  return team;
}
function save(team) {
  team.version = (team.version || 0) + 1;
  put(team.id, team);
  return team;
}
app.post("/api/edit", (req, res) => {
  const b = req.body,
    t = current(b);
  if (b.action === "delete") {
    db.prepare("DELETE FROM items WHERE id=?").run(t.id);
    return res.json({});
  }
  if (b.action === "clear") t.messages = [];
  else {
    t.name = field(b.name, 60);
    t.goal = field(b.goal, 1600);
    t.synthesis = !!b.synthesis;
    if (!Array.isArray(b.agents) || !b.agents.length)
      throw new Error("Ajoutez au moins un agent.");
    const ids = new Set();
    t.agents = b.agents.map((a) => {
      const id = field(a.id, 36);
      if (ids.has(id) || !/^[a-f0-9-]{36}$/.test(id))
        throw new Error("Identifiant invalide.");
      ids.add(id);
      return { id, name: field(a.name, 60), role: field(a.role, 800) };
    });
  }
  res.json(save(t));
});
app.post("/api/run", async (req, res) => {
  if (!valid(model))
    throw new Error("Sélectionnez un fichier GGUF dans les paramètres.");
  const b = req.body,
    creating = b.action === "create",
    team = creating ? null : current(b);
  const input = field(b.input, 1600);
  busy = true;
  const controller = new AbortController();
  res.on("close", () => controller.abort());
  res.type("application/x-ndjson");
  res.flushHeaders();
  const send = (data) => res.write(JSON.stringify(data) + "\n");
  try {
    const result = creating
      ? await design(model, controller.signal, input)
      : {
          ...team,
          messages: team.messages.concat(
            await discuss(
              model,
              controller.signal,
              team,
              input,
              b.target,
              send,
            ),
          ),
        };
    if (!controller.signal.aborted) send({ team: save(result) });
  } catch (err) {
    controller.abort();
    if (!res.destroyed) send({ error: err.message });
  } finally {
    busy = false;
    res.end();
  }
});
app.use("/api", (_, res) => res.sendStatus(404));
app.use(express.static(dist));
app.get(/.*/, (_, res) => res.sendFile(join(dist, "index.html")));
app.use((err, req, res, next) => res.status(400).json({ error: err.message }));
app.listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
