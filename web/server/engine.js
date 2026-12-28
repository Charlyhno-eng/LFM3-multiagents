import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { StringDecoder } from "node:string_decoder";
import { fileURLToPath } from "node:url";

const binary = fileURLToPath(
  new URL("../../build-web/LFM3ngine-worker", import.meta.url),
);
const slots = [{}, {}],
  queue = [];
export function unload() {
  for (const slot of slots) {
    slot.proc?.kill();
    slot.proc = null;
    slot.job?.finish(new Error("Modèle changé."));
  }
}
function schedule() {
  for (const slot of slots) {
    if (slot.job || !queue.length) continue;
    const job = queue.shift();
    if (job.signal.aborted) {
      job.reject(new Error("Arrêté"));
      queueMicrotask(schedule);
      continue;
    }
    clearTimeout(slot.idle);
    slot.job = job;
    if (!slot.proc) {
      const proc = (slot.proc = spawn(binary, [], {
        env: { ...process.env, MINI_MODEL: job.model },
        stdio: ["pipe", "pipe", "inherit"],
      }));
      const fail = () => {
        if (slot.proc !== proc) return;
        slot.proc = null;
        proc.kill();
        slot.job?.finish(
          new Error(
            "Moteur indisponible. Vérifiez la compilation et le fichier GGUF.",
          ),
        );
      };
      proc.on("error", fail).on("close", fail);
      proc.stdin.on("error", fail);
      createInterface({ input: proc.stdout }).on("line", (line) => {
        const j = slot.job;
        if (!j || slot.proc !== proc) return;
        if (line.startsWith("+")) {
          const [rate, hex] = line.slice(1).split(" ");
          const chunk = j.decoder.write(Buffer.from(hex || "", "hex"));
          j.text += chunk;
          j.delta(chunk, Number(rate));
        } else if (line.startsWith("!")) {
          slot.proc = null;
          proc.kill();
          j.finish(new Error(line.slice(1)));
        } else if (line === "done" || line === "limit") {
          j.finish(
            j.text.trim() ? null : new Error("Réponse vide du modèle."),
            line === "limit",
          );
        }
      });
    }
    const abort = () => slot.proc?.kill("SIGKILL");
    const timer = setTimeout(abort, 240000);
    job.signal.addEventListener("abort", abort);
    job.finish = (error, limited) => {
      clearTimeout(timer);
      job.signal.removeEventListener("abort", abort);
      slot.job = null;
      // Free idle contexts between sessions without reloading on each turn.
      slot.idle = setTimeout(() => {
        slot.proc?.kill();
        slot.proc = null;
      }, 300000).unref();
      if (error) job.reject(error);
      else
        job.resolve(
          job.text.trim() +
            (limited ? "\n\n[Limite de génération atteinte]" : ""),
        );
      schedule();
    };
    const { prompt, grammar, limit } = job;
    slot.proc.stdin.write(
      Buffer.byteLength(prompt) +
        " " +
        Buffer.byteLength(grammar) +
        " " +
        limit +
        "\n" +
        prompt +
        grammar,
    );
  }
}
export function generate(
  model,
  signal,
  prompt,
  delta = () => {},
  grammar = "",
  limit = 768,
) {
  return new Promise((resolve, reject) => {
    if (
      Buffer.byteLength(prompt) >= 65536 ||
      Buffer.byteLength(grammar) >= 8192 ||
      prompt.includes("\0")
    )
      return reject(new Error("Consigne trop longue ou invalide."));
    queue.push({
      model,
      signal,
      prompt,
      grammar,
      limit,
      delta,
      resolve,
      reject,
      text: "",
      decoder: new StringDecoder(),
    });
    schedule();
  });
}
