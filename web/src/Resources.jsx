import { post } from "./api";
import React, { useEffect, useState } from "react";
import { Cpu, MemoryStick, Monitor } from "lucide-react";

const size = (n) => (n / 2 ** 30).toFixed(2) + " GiB";
function Meter({ label, value, detail }) {
  return (
    <div className="mt-5">
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <b>{label}</b>
        <span>{detail}</span>
      </div>
      <progress aria-label={label} value={value} max="1" />
    </div>
  );
}
export default function Resources({ state, set, fail: report, running }) {
  const [saving, save] = useState(false);
  const [data, setData] = useState(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function refresh() {
      try {
        const r = await fetch("/api/resources", { signal: controller.signal });
        if (!r.ok) throw Error();
        setData(await r.json());
        fail(false);
      } catch {
        if (!controller.signal.aborted) fail(true);
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, 2000);
    }
    refresh();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [state.workers]);
  const d = data;
  return (
    <section className="resources">
      <div className="row justify-between mb-3">
        <h3>Resources</h3>
        <small>
          {failed ? "Connection lost · Retrying…" : "Live · Refreshes every 2s"}
        </small>
      </div>
      {d && !failed && (
        <div className="machine-grid">
          <div className="panel capacity">
            <label className="row justify-between">
              Parallel agents
              <select
                className="secondary"
                disabled={saving || running}
                value={state.workers}
                onChange={async (e) => {
                  save(true);
                  try {
                    const result = await (
                      await post("workers", {
                        workers:
                          e.target.value === "auto"
                            ? "auto"
                            : Number(e.target.value),
                      })
                    ).json();
                    set((s) => ({ ...s, ...result }));
                    report("");
                  } catch (e) {
                    report(e.message);
                  } finally {
                    save(false);
                  }
                }}
              >
                <option value="auto">Auto · Balanced</option>
                {Array.from({ length: d.maxWorkers }, (_, i) => i + 1).map(
                  (n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ),
                )}
              </select>
            </label>
            <small className="mb-5">
              {state.workers === "auto"
                ? "Auto keeps CPU headroom for other apps. It adjusts before each task and between parallel rounds."
                : `${state.workers} worker limit · Manual mode follows your CPU choice. Available RAM may lower the limit.`}
            </small>
            <h2>Estimated parallel capacity</h2>
            <div className="flex items-center gap-4">
              <strong className="text-6xl text-violet-300 my-4">
                {d.effective}
              </strong>
              <div>
                {d.effective === 1 ? "agent" : "agents"} for the next task
                <small>
                  {d.recommended} recommended ·{" "}
                  {Math.min(d.maxWorkers, d.byMemory)} max with current RAM
                </small>
              </div>
            </div>
            {d.modelBytes > 0 && !d.effective && (
              <p role="alert">
                Low memory. Close other apps to start a new task.
              </p>
            )}
            {d.effective > d.recommended && (
              <p className="mb-3">
                Above the recommended limit. Agents may slow down and other apps
                may feel less responsive.
              </p>
            )}
            <div className="flex gap-4 flex-wrap text-sm">
              <b>{d.running} running</b>
              <b>{d.queued} queued</b>
              <b>{d.loaded} loaded</b>
            </div>
            {d.running > 0 && (
              <div className="mt-4">
                <b>
                  {d.rates
                    .reduce((sum, rate) => sum + (rate || 0), 0)
                    .toFixed(1)}{" "}
                  tok/s combined
                </b>
                {d.rates.map(
                  (rate, i) =>
                    rate !== null && (
                      <small key={i}>
                        Worker {i + 1} ·{" "}
                        {rate ? rate.toFixed(1) + " tok/s" : "Preparing…"}
                      </small>
                    ),
                )}
              </div>
            )}
            {!d.modelBytes && (
              <p>Choose a model in Settings to estimate capacity.</p>
            )}
          </div>
          <div className="panel telemetry">
            <h2>System load</h2>
            <Meter
              label="CPU use"
              value={d.usage}
              detail={
                Math.round(d.usage * 100) +
                "% · " +
                Math.round(d.otherUsage * 100) +
                "% outside workers"
              }
            />
            <Meter
              label="RAM use"
              value={1 - d.available / d.limit}
              detail={
                size(d.available) +
                " available" +
                (d.modelBytes ? " · " + d.byMemory + " slots by RAM" : "")
              }
            />
            <div className="specs">
              <div className="row">
                <Monitor />
                {d.os} · {d.arch}
                <small>Linux {d.kernel}</small>
              </div>
              <div className="row">
                <Cpu />
                <div>
                  {d.name}
                  <small>
                    {d.count} logical CPUs · {d.cpu.toFixed(1)} usable
                  </small>
                </div>
              </div>
              <div className="row">
                <MemoryStick />
                {size(d.total)} RAM{" "}
                {d.limit < d.total && " · " + size(d.limit) + " limit"}
              </div>
            </div>
          </div>
          <details className="panel">
            <summary>How the estimate works</summary>
            <p>
              Other apps leave roughly enough CPU time for {d.byCpu} agents
              without sharing threads. Each agent uses two CPU threads. Auto
              targets up to one agent per four logical CPUs and aims to leave{" "}
              {d.cpuReserve.toFixed(1)} CPU threads free. With enough memory it
              always allows at least one agent. Extra tasks wait in the queue.
            </p>
            <p>
              The memory budget counts {size(d.modelBytes)} of shared model
              weights once, {size(d.perWorker)} for each context and{" "}
              {size(d.reserve)} in reserve. The estimate uses available memory
              and system limits.
            </p>
            <p>
              CPU samples exclude the workers when estimating other activity.
              Changes apply before new work starts. A running group finishes
              with its current limit.
            </p>
          </details>
        </div>
      )}
    </section>
  );
}
