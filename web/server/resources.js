import { arch, availableParallelism, cpus, release } from "node:os";
import { readFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { poolStatus, workerPids, maxWorkers } from "./engine.js";

const MiB = 1024 ** 2;
function read(path) {
  try {
    return readFileSync(path, "utf8").trim();
  } catch {
    return "";
  }
}
const os =
  read("/etc/os-release").match(/^PRETTY_NAME="?([^"\n]+)/m)?.[1] || "Linux";
const root = "/sys/fs/cgroup";
const group = join(
  root,
  read("/proc/self/cgroup").match(/^0::(.*)$/m)?.[1] || "",
);

function limits() {
  let cpu = availableParallelism(),
    memory = Infinity,
    remaining = Infinity;
  for (let path = group; path.startsWith(root); path = dirname(path)) {
    const [quota, period] = read(join(path, "cpu.max")).split(" ").map(Number);
    if (quota > 0 && period > 0) cpu = Math.min(cpu, quota / period);
    const cap = Number(read(join(path, "memory.max")));
    if (cap > 0) {
      memory = Math.min(memory, cap);
      remaining = Math.min(
        remaining,
        Math.max(0, cap - Number(read(join(path, "memory.current")))),
      );
    }
  }
  return { cpu, memory, remaining };
}

// idle counts CPU time left by other programs, including our own worker time.
export function estimate({
  idle,
  cpu,
  available,
  limit,
  modelBytes,
  running,
  preference,
}) {
  const reserve = Math.min(
    2048 * MiB,
    Math.max(512 * MiB, Math.ceil(limit / 8)),
  );
  const perWorker = 384 * MiB;
  // MemAvailable includes file cache. Count GGUF pages once. Budget private
  // contexts in full even on warm slots, since their KV caches may still grow.
  const byMemory = modelBytes
    ? Math.max(0, Math.floor((available - modelBytes - reserve) / perWorker))
    : 0;
  const byCpu = Math.floor(idle / 2);
  const cpuReserve = Math.min(2, cpu / 4);
  const balanced = Math.max(
    1,
    Math.min(Math.floor(cpu / 4), Math.floor((idle - cpuReserve) / 2)),
  );
  const recommended = Math.min(maxWorkers, balanced, byMemory);
  const effective = Math.min(
    preference === "auto" ? recommended : preference,
    byMemory,
  );
  const additional = Math.max(0, effective - running);
  return {
    recommended,
    effective,
    additional,
    byCpu,
    byMemory,
    cpuReserve,
    reserve,
    perWorker,
  };
}

function sample() {
  // Linux reports both totals and process times in USER_HZ ticks.
  const times = read("/proc/stat")
    .split("\n", 1)[0]
    .split(/\s+/)
    .slice(1, 9)
    .map(Number);
  const workers = new Map();
  for (const pid of workerPids()) {
    const line = read(`/proc/${pid}/stat`);
    if (!line) continue;
    const fields = line.slice(line.lastIndexOf(")") + 2).split(" ");
    workers.set(pid, Number(fields[11]) + Number(fields[12]));
  }
  return { total: times.reduce((a, b) => a + b, 0), idle: times[3], workers };
}

export async function resources(model, preference = "auto", signal) {
  const baseline = sample();
  await delay(400, undefined, { signal });
  const current = sample();
  const elapsed = current.total - baseline.total;
  const processors = cpus();
  const count = processors.length;
  const fraction = Math.min(
    1,
    Math.max(0, (current.idle - baseline.idle) / (elapsed || 1)),
  );
  let ticks = 0;
  for (const [pid, value] of current.workers) {
    ticks += Math.max(0, value - (baseline.workers.get(pid) ?? value));
  }
  const usage = 1 - fraction;
  const otherUsage = Math.max(0, usage - ticks / (elapsed || 1));
  const mem = read("/proc/meminfo");
  const bytes = (key) =>
    Number(mem.match(new RegExp("^" + key + ":\\s+(\\d+)", "m"))?.[1] || 0) *
    1024;
  const pool = poolStatus();
  const cap = limits();
  const total = bytes("MemTotal");
  const available = Math.min(bytes("MemAvailable"), cap.remaining);
  const modelBytes = model
    ? statSync(model, { throwIfNoEntry: false })?.size || 0
    : 0;
  const limit = Math.min(total, cap.memory);
  const idle = Math.min(cap.cpu, (1 - otherUsage) * count);
  return {
    os,
    kernel: release(),
    arch: arch(),
    name: processors[0]?.model || arch(),
    count,
    cpu: cap.cpu,
    usage,
    otherUsage,
    total,
    limit,
    available,
    modelBytes,
    ...pool,
    preference,
    maxWorkers,
    ...estimate({
      idle,
      cpu: cap.cpu,
      available,
      limit,
      modelBytes,
      running: pool.running,
      preference,
    }),
  };
}
