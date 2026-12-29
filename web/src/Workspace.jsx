import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowUp, Square } from "lucide-react";
import Threads from "./Threads";

import { stream, post } from "./api";

export default function Workspace({
  team,
  background,
  replace,
  fail,
  busy,
  lock,
  edit,
  ready,
}) {
  const [input, type] = useState(""),
    [mode, setMode] = useState("auto"),
    [maxRounds, setMax] = useState(8),
    [target, choose] = useState(""),
    [live, display] = useState([]),
    [stage, setStage] = useState(""),
    [brief, setBrief] = useState(""),
    [view, setView] = useState(background?.id === team.id ? "live" : "summary"),
    [active, setActive] = useState([]),
    [queued, queue] = useState(false),
    [stopping, stop] = useState(false);
  useEffect(() => {
    if (!background && !busy) setView((v) => (v === "live" ? "summary" : v));
  }, [background, busy]);
  const token = useRef();
  const controller = useRef();
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (queued && !busy) {
      queue(false);
      run();
    }
  }, [queued, busy]);
  async function run(e) {
    e?.preventDefault();
    if (!input.trim() || (queued && busy)) return;
    if (busy) {
      queue(true);
      return;
    }
    token.current = crypto.randomUUID();
    type("");
    const abort = (controller.current = new AbortController());
    lock(true);
    fail("");
    setActive([]);
    setView("live");
    display([
      {
        agent: "user",
        name: "You",
        text: input,
        target: target === "all" ? "" : target,
      },
    ]);
    try {
      const t = await stream(
        {
          token: token.current,
          action: "chat",
          mode,
          maxRounds: mode === "direct" ? undefined : Number(maxRounds),
          id: team.id,
          version: team.version,
          input,
          target,
        },
        abort.signal,
        (d) => {
          if (d.stage !== undefined) {
            setStage(d.stage);
            if (d.active) {
              setActive(d.active);
            }
            if (d.brief !== undefined) setBrief(d.brief);

            if (!d.message) return;
          }
          if (d.warning) {
            fail(d.warning);
            queue(false);
            return;
          }
          display((prev) => {
            const next = [...prev];
            next[d.index] = d.message
              ? { ...d.message, streaming: true, done: !!d.message.text }
              : {
                  ...next[d.index],
                  rate: d.rate,
                  text: next[d.index].text + d.chunk,
                };
            return next;
          });
        },
      );
      if (!abort.signal.aborted) replace(t);
    } catch (e) {
      queue(false);
      if (!abort.signal.aborted && e.message !== "Stopped") {
        fail(e.message);
        type((prev) => prev || input);
      }
    } finally {
      setView((current) => (current === "live" ? "summary" : current));
      display([]);
      setStage("");
      setBrief("");
      stop(false);
      lock(false);
    }
  }
  // Rebuild the live turn from the latest checkpoint after reloading or
  // switching tabs. Only this turn is streaming, earlier partials stay marked.
  const start =
    background?.id === team.id
      ? team.messages.findLastIndex((m) => m.agent === "user")
      : -1;
  const form = (
    <form className="composer" onSubmit={run}>
      <textarea
        aria-label="Message"
        readOnly={queued}
        value={input}
        maxLength={1600}
        placeholder={
          mode === "deep"
            ? "Describe your task and success criteria for multiple rounds…"
            : mode === "auto"
              ? "Message your team… Simple questions get a direct reply."
              : "Message your team for a single pass…"
        }
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.currentTarget.form.requestSubmit();
          }
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <select
          disabled={busy}
          aria-label="Recipient"
          value={target}
          onChange={(e) => {
            choose(e.target.value);
          }}
        >
          <option value="">Auto routing</option>
          <option value="all">All agents</option>
          {team.agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Work mode"
          disabled={busy}
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="auto">Auto review</option>
          <option value="deep">Autonomous</option>
          <option value="direct">Direct</option>
        </select>
        {mode !== "direct" && (
          <label className="row text-slate-300">
            Max rounds
            <input
              aria-label="Max rounds"
              type="number"
              min="3"
              max="100"
              required
              disabled={busy}
              value={maxRounds}
              onChange={(e) => setMax(e.target.value)}
              className="w-16 border border-slate-600 rounded p-1"
            />
          </label>
        )}
        <span className="grow" />
        {busy ? (
          <div className="row">
            {input.trim() &&
              (queued ? (
                <button type="button" onClick={() => queue(false)}>
                  Unqueue
                </button>
              ) : (
                <button type="submit">Queue</button>
              ))}
            <button
              disabled={stopping}
              key="stop"
              type="button"
              className="primary"
              onClick={(e) => {
                e.preventDefault();
                queue(false);
                stop(true);

                post("stop", { token: token.current }).catch(() => {
                  stop(false);
                  fail(
                    "Stop request failed. The server may still be working. Try again.",
                  );
                });
              }}
            >
              <Square size={14} />
              Stop
            </button>
          </div>
        ) : ready ? (
          <button className="primary" disabled={!input.trim()}>
            Send <ArrowUp />
          </button>
        ) : (
          <Link to="/settings" className="primary">
            Choose model
          </Link>
        )}
      </div>
    </form>
  );
  return (
    <Threads
      {...{ edit, view, setView }}
      team={
        start < 0 ? team : { ...team, messages: team.messages.slice(0, start) }
      }
      live={
        start < 0
          ? live
          : team.messages
              .slice(start)
              .map((m) => ({ ...m, streaming: true, done: !m.partial }))
      }
      active={start >= 0 ? background.speakers || [] : active}
      busy={busy || start >= 0}
      readOnly={busy || !!background}
      stage={start >= 0 ? background.stage : stage}
      form={
        background && start < 0 ? (
          <Link to={"/team/" + background.id} className="row">
            Another team is working · Open run
          </Link>
        ) : background ? (
          <div className="row justify-between">
            {background.stage || "Working…"}
            <button
              className="primary"
              onClick={() =>
                post("stop", { token: background.token }).catch((e) =>
                  fail(e.message),
                )
              }
            >
              Stop
            </button>
          </div>
        ) : (
          form
        )
      }
      brief={brief || team.brief}
    />
  );
}
