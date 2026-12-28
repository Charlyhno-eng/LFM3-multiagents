import React, { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import {
  ChevronLeft,
  ChevronRight,
  Columns3,
  Maximize2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  NotebookText,
  LoaderCircle,
} from "lucide-react";
import { Link } from "react-router";
import { Avatar } from "./Robots";

const Body = React.memo(function Body({ text }) {
  return (
    <div className="markdown">
      <Markdown
        remarkPlugins={[gfm]}
        allowedElements={[
          "p",
          "ol",
          "ul",
          "li",
          "pre",
          "code",
          "em",
          "strong",
          "blockquote",
          "h1",
          "h2",
          "h3",
          "h4",
          "h5",
          "h6",
          "br",
          "hr",
          "table",
          "thead",
          "tbody",
          "tr",
          "th",
          "td",
          "del",
        ]}
        unwrapDisallowed
        components={{
          table: ({ children }) => (
            <div className="table-scroll">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {text}
      </Markdown>
    </div>
  );
});

// Keep legacy and interrupted turns readable even without a final message.
function conversation(messages) {
  const output = [];
  for (let i = 0; i < messages.length;) {
    const request = messages[i++];
    output.push(request);
    const replies = [];
    while (i < messages.length && messages[i].agent !== "user")
      replies.push(messages[i++]);
    const final = replies.find((m) => m.final || m.agent === "summary");
    if (final)
      output.push(
        final.agent === "summary"
          ? {
              ...final,
              source:
                "Team synthesis · " +
                replies
                  .filter((m) => m.agent !== "summary" && !m.partial)
                  .map((m) => m.name)
                  .join(" + "),
            }
          : final,
      );
    else if (!request.streaming) output.push(...replies.filter((m) => m.text));
  }
  return output;
}
function Thread({ agent, index, messages, focus, status, wide }) {
  const ref = useRef(),
    follow = useRef(true);
  const shown =
    agent.id === "summary"
      ? conversation(messages)
      : messages.filter(
          (m) =>
            m.agent === agent.id ||
            (m.agent === "user" &&
              (!m.target || m.target === agent.id) &&
              (!m.route || m.route.flat().includes(agent.id))),
        );
  useEffect(() => {
    const box = ref.current;
    if (follow.current) box.scrollTop = box.scrollHeight;
  }, [shown.length, shown.at(-1)?.text]);
  const summary = agent.id === "summary";
  return (
    <section className={"thread tone" + (index % 4)} aria-label={agent.name}>
      <div className="thread-head">
        {summary ? <Sparkles /> : <Avatar i={index} />}
        <div className="min-w-0 grow">
          <b title={agent.name} className="block truncate">
            {agent.name}
          </b>
          <small>{status}</small>
        </div>
        {wide && (
          <button aria-label={"Focus " + agent.name} onClick={focus}>
            <Maximize2 />
          </button>
        )}
      </div>
      <div
        ref={ref}
        className="entries"
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 65;
        }}
      >
        {!shown.length && (
          <div className="mission">
            <h2>{summary ? "Start a conversation" : "Role"}</h2>
            {agent.role}
          </div>
        )}
        {shown.map((m, i) => (
          <article key={i} className={m.agent === "user" ? "user" : ""}>
            {m.agent === "user" && <h2>You</h2>}
            {summary && m.agent !== "user" && (
              <h2 className="byline">{m.source || m.name}</h2>
            )}
            {m.partial && !m.streaming && <small>Interrupted</small>}
            {m.text ? (
              <Body text={m.text} />
            ) : (
              m.streaming && <LoaderCircle className="animate-spin" />
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

export default function Threads({
  team,
  live,
  active,
  stage,
  brief,
  busy,
  edit,
  form,
  view,
  setView,
}) {
  const [first, move] = useState(0),
    [width, resize] = useState(0);
  const board = useRef();
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      resize(entry.contentRect.width),
    );
    observer.observe(board.current);
    return () => observer.disconnect();
  }, []);
  const plan = live[0]?.route;
  const recent = busy
    ? plan
    : team.messages.findLast((m) => m.agent === "user")?.route;
  const ids = recent?.flat() || [];
  const following = view === "live";
  const pending = active.filter(
    (id) => !live.some((m) => m.agent === id && m.done),
  );
  const current = pending.length ? pending : active;
  const agents = following
    ? team.agents.filter((a) => current.includes(a.id))
    : [...team.agents].sort(
        (a, b) => Number(ids.includes(b.id)) - Number(ids.includes(a.id)),
      );
  useEffect(() => move(0), [plan, active, view]);
  const count = Math.min(
    agents.length,
    width >= 930 ? 3 : width >= 610 ? 2 : 1,
  );
  const offset = Math.min(first, agents.length - count);
  const lanes = !view || (following && agents.length > 0);
  const summary = {
    id: "summary",
    name: "Final answer",
    role: "Ask a question or request a team demo. Your answer will appear here. Select Parallel to inspect individual contributions.",
  };
  const selected = agents.find((a) => a.id === view);
  const visible =
    view === "summary" || (following && !agents.length)
      ? [summary]
      : selected
        ? [selected]
        : agents.slice(offset, offset + count);
  const messages = [...team.messages, ...live];
  const last = messages.at(-1);
  const synthesis = last?.agent === "summary" ? last : null;

  function status(id) {
    const m = live.find((m) => (id === "summary" ? m.final : m.agent === id));
    if (busy && id === "summary" && !m)
      return (
        stage ||
        "Working · " +
          live.filter((m) => m.agent !== "user" && m.done).length +
          " of " +
          ids.length +
          " agents complete"
      );
    if (!busy || (id !== "summary" && live[0]?.target && live[0].target !== id))
      return "Ready";
    if (plan && !ids.includes(id) && id !== "summary") return "Idle";
    if (stage && !m) return stage;
    if (m?.done) return "Complete";
    if (m?.text) return "Writing · " + (m.rate || 0).toFixed(1) + " tok/s";
    return "Waiting";
  }
  return (
    <div ref={board} className="board">
      <div className="toolbar">
        <div className="modes">
          {busy && (
            <button aria-pressed={following} onClick={() => setView("live")}>
              Live
            </button>
          )}
          <button
            aria-pressed={view === "summary"}
            onClick={() => setView("summary")}
          >
            <Sparkles />
            Answer
          </button>
          <button aria-pressed={!view} onClick={() => setView("")}>
            <Columns3 />
            Parallel
          </button>
          <select
            aria-label="View agent"
            value={selected?.id || ""}
            onChange={(e) => setView(e.target.value)}
          >
            <option value="">Single agent</option>
            {team.agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className="row tools">
          {lanes && agents.length > count && (
            <>
              <button
                aria-label="Previous agents"
                disabled={!offset}
                onClick={() => move(offset - 1)}
              >
                <ChevronLeft />
              </button>
              <small>
                {offset + 1}–{offset + count} / {agents.length}
              </small>
              <button
                aria-label="Next agents"
                disabled={offset + count >= agents.length}
                onClick={() => move(offset + 1)}
              >
                <ChevronRight />
              </button>
            </>
          )}
          <Link inert={busy} className="row" to={"/team/" + team.id + "/edit"}>
            <SlidersHorizontal />
            Configure
          </Link>
          <button
            disabled={busy}
            className="row danger"
            title="Delete this conversation"
            onClick={() => edit("deleteChat")}
          >
            <Trash2 />
            Delete chat
          </button>
        </div>
      </div>
      <details className="context">
        <summary>
          <NotebookText />
          Shared context<span className="truncate">{stage || team.goal}</span>
          <ChevronRight />
        </summary>
        <Body text={team.goal} />
        {brief && <Body text={brief} />}
      </details>
      {recent && (
        <div className="route" role="status">
          Contributors ·{" "}
          {recent.map((group, i) => (
            <React.Fragment key={i}>
              {i > 0 && " → "}
              {group.map((id, j) => {
                const agent = team.agents.find((a) => a.id === id);
                return (
                  <React.Fragment key={id}>
                    {j > 0 && " + "}
                    <button
                      disabled={!agent}
                      aria-pressed={
                        view === id || (following && current.includes(id))
                      }
                      onClick={() => setView(id)}
                    >
                      {agent?.name || "Removed agent"}
                      {busy && " · " + status(id)}
                    </button>
                  </React.Fragment>
                );
              })}
            </React.Fragment>
          ))}
          {synthesis && (
            <>
              {" "}
              →{" "}
              <button
                aria-pressed={visible.includes(summary)}
                onClick={() => setView("summary")}
              >
                Team synthesis
              </button>
            </>
          )}
          {stage && !synthesis ? " · " + stage : ""}
        </div>
      )}
      <div className="lanes">
        {visible.map((a) => (
          <Thread
            key={a.id}
            agent={a}
            index={a === summary ? 0 : team.agents.indexOf(a)}
            messages={messages}
            status={status(a.id)}
            wide={(lanes && visible.length > 1) || !view}
            focus={() => setView(a.id)}
          />
        ))}
      </div>
      {!view && synthesis && (
        <section className="combined" aria-label="Team synthesis">
          <button className="row" onClick={() => setView("summary")}>
            <Sparkles />
            Team synthesis <Maximize2 />
          </button>
          {synthesis.partial && !synthesis.streaming && (
            <small>Interrupted</small>
          )}
          <Body text={synthesis.text} />
        </section>
      )}
      {form}
    </div>
  );
}
