import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowUp, LoaderCircle, Square, Network, Sparkles } from "lucide-react";
import Threads from "./Threads";
import Robots from "./Robots";
import { stream, post } from "./api";

export default function Workspace({
  team,
  replace,
  fail,
  busy,
  lock,
  edit,
  ready,
}) {
  const [input, type] = useState(""),
    [target, choose] = useState(""),
    [live, display] = useState([]),
    [stage, setStage] = useState(""),
    [brief, setBrief] = useState(""),
    [view, setView] = useState("summary"),
    [active, setActive] = useState([]),
    [queued, queue] = useState(false),
    [stopping, stop] = useState(false);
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
      if (team) queue(true);
      return;
    }
    token.current = crypto.randomUUID();
    if (team) type("");
    const abort = (controller.current = new AbortController());
    lock(true);
    fail("");
    if (team) {
      setActive([]);
      setView("live");
    }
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
          action: team ? "chat" : "create",
          id: team?.id,
          version: team?.version,
          input,
          target,
        },
        abort.signal,
        (d) => {
          if (d.stage !== undefined) {
            setStage(d.stage);
            if (d.active) {
              setActive(d.active);
              setView("live");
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
      if (!team) type("");
      replace(t);
    } catch (e) {
      queue(false);
      if (!abort.signal.aborted && e.message !== "Stopped") {
        fail(e.message);
        if (team) type((prev) => prev || input);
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
  const form = (
    <form className="composer" onSubmit={run}>
      <textarea
        aria-label={team ? "Message" : "Goal"}
        disabled={busy && !team}
        readOnly={queued}
        value={input}
        maxLength={1600}
        placeholder={
          team
            ? "Message your team…"
            : "I run a small shop and need help with inventory, sales analysis and accounting…"
        }
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing)
            run(e);
        }}
      />
      <div className="flex justify-between items-center gap-2">
        {team ? (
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
        ) : (
          <span className="auto">
            <Network />
            Auto-assign roles
          </span>
        )}
        {busy ? (
          <div className="row">
            {team &&
              input.trim() &&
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
                if (!team) controller.current.abort();
                else
                  post("stop", { token: token.current }).catch(() =>
                    controller.current.abort(),
                  );
              }}
            >
              <Square size={14} />
              Stop
            </button>
          </div>
        ) : ready ? (
          <button className="primary" disabled={!input.trim()}>
            {team ? "Send" : "Create team"}
            {team ? <ArrowUp /> : <Sparkles />}
          </button>
        ) : (
          <Link to="/settings" className="primary">
            Choose model
          </Link>
        )}
      </div>
    </form>
  );
  if (!team)
    return (
      <section className="home">
        <Robots />
        <h1>Build your agent team</h1>
        <p className="subtitle">
          Describe your goal and LFM3 will assign the right roles.
        </p>
        {form}
        {busy && (
          <p className="row justify-center mt-8 text-violet-700">
            <LoaderCircle className="animate-spin" />
            LFM3 is assigning roles…
          </p>
        )}
      </section>
    );
  return (
    <Threads
      {...{ team, live, active, stage, busy, edit, form, view, setView }}
      brief={brief || team.brief}
    />
  );
}
