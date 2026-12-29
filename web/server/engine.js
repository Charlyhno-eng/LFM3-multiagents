import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { StringDecoder } from "node:string_decoder";
import { fileURLToPath } from "node:url";

const binary = fileURLToPath(
  new URL("../../build-web/LFM3ngine-worker", import.meta.url),
);
const slots = [{}, {}],
  queue = [];
export const maxWorkers = 22;
export function workerPids() {
  return slots.flatMap((slot) => (slot.proc?.pid ? [slot.proc.pid] : []));
}
export let workerCount = slots.length;
export function setWorkers(count) {
  if (!Number.isInteger(count) || count < 1 || count > maxWorkers)
    throw Error(`Choose 1 to ${maxWorkers} workers.`);
  if (queue.length || slots.some((s) => s.job))
    throw Error("Workers still busy.");
  while (slots.length > count) {
    const slot = slots.pop();
    clearTimeout(slot.idle);
    slot.proc?.kill();
  }
  while (slots.length < count) slots.push({});
  workerCount = count;
}
export function unload() {
  for (const slot of slots) {
    slot.proc?.kill();
    slot.proc = null;
    slot.job?.finish(new Error("Model changed."));
  }
}
function schedule() {
  for (const slot of slots) {
    if (slot.job || !queue.length) continue;
    const job = queue.shift();
    if (job.signal.aborted) {
      job.reject(new Error("Stopped"));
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
          new Error("Engine unavailable. Check the build and GGUF file."),
        );
      };
      proc.on("error", fail).on("close", fail);
      proc.stdin.on("error", fail);
      createInterface({ input: proc.stdout }).on("line", (line) => {
        const j = slot.job;
        if (!j || slot.proc !== proc) return;
        if (line.startsWith("+")) {
          j.timer.refresh();
          const [rate, hex] = line.slice(1).split(" ");
          j.rate = Number(rate);
          const chunk = j.decoder.write(Buffer.from(hex || "", "hex"));
          j.text += chunk;
          // The model can reopen a hidden thinking block even in direct mode.
          // Bound silent decoding so a single specialist cannot stall the team.
          if (chunk.trim()) j.silent = 0;
          else if (++j.silent >= 32 && !j.grammar && !j.text.trim()) {
            slot.proc = null;
            proc.kill("SIGKILL");
            j.finish(
              j.text.trim() ? null : new Error("Empty model response."),
              true,
            );
            return;
          }
          if (chunk) j.delta(chunk, Number(rate));
        } else if (line.startsWith("!")) {
          slot.proc = null;
          proc.kill();
          j.finish(new Error(line.slice(1)));
        } else if (line === "done" || line === "limit") {
          j.finish(
            j.text.trim() ? null : new Error("Empty model response."),
            line === "limit",
          );
        }
      });
    }
    const abort = () => slot.proc?.kill("SIGKILL");
    const timer = (job.timer = setTimeout(abort, 240000));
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
      else if (limited && job.grammar && job.limit)
        job.reject(new Error("Incomplete structured response."));
      else job.resolve({ text: job.text, limited });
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
function segment(
  model,
  signal,
  prompt,
  delta = () => {},
  grammar = "",
  limit = 0,
) {
  return new Promise((resolve, reject) => {
    if (
      Buffer.byteLength(prompt) >= 65536 ||
      Buffer.byteLength(grammar) >= 8192 ||
      prompt.includes("\0")
    )
      return reject(new Error("Invalid or oversized prompt."));
    queue.push({
      model,
      signal,
      prompt,
      grammar,
      limit,
      delta,
      resolve,
      reject,
      silent: 0,
      text: "",
      decoder: new StringDecoder(),
    });
    schedule();
  });
}

// Limit intermediate work so one runaway draft cannot starve the next round.
// Final answers keep the ordinary continuation behavior.
export function draft(model, signal, prompt, delta) {
  return segment(model, signal, prompt, delta, "", 1536);
}

// Keep the original instructions and recent prose across context windows.
export async function generate(
  model,
  signal,
  prompt,
  delta,
  grammar,
  limit = 0,
) {
  return complete(prompt, (next) =>
    segment(model, signal, next, delta, grammar, limit),
  );
}

export async function complete(prompt, read) {
  let text = "",
    next = prompt;
  for (;;) {
    const part = await read(next);
    text += part.text;
    if (!part.limited) return text.trim();
    next =
      prompt.slice(0, 2000) +
      "\n" +
      (prompt.length > 2000 ? prompt.slice(-1600) : "") +
      "\nContinue the unfinished answer exactly where it stopped. Do not repeat the excerpt. Finish naturally. Last excerpt:\n" +
      text.slice(-2400);
  }
}

export function poolStatus() {
  return {
    workers: workerCount,
    rates: slots.map((s) => (s.job ? (s.job.rate ?? 0) : null)),
    running: slots.filter((slot) => slot.job).length,
    loaded: slots.filter((slot) => slot.proc).length,
    queued: queue.length,
  };
}
