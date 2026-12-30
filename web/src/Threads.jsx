import React, { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import {
  Download,
  TriangleAlert,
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
import { Avatar, Crew } from "./Robots";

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
    const replies = [];
    const rounds = new Map();
    while (i < messages.length && messages[i].agent !== "user") {
      const reply = messages[i++];
      replies.push(reply);
      if (reply.round) {
        if (!rounds.has(reply.round)) rounds.set(reply.round, []);
        rounds.get(reply.round).push(reply);
      }
    }
    output.push(rounds.size ? { ...request, rounds } : request);
    const final = replies.find((m) => m.final || m.agent === "summary");
    if (final)
      output.push(
        final.agent === "summary"
          ? {
              ...final,
              source:
                "Team synthesis · " +
                [
                  ...new Set(
                    replies
                      .filter(
                        (m) =>
                          m.agent !== "summary" &&
                          m.agent !== "proposal" &&
                          !m.partial,
                      )
                      .map((m) => m.name),
                  ),
                ].join(" + "),
            }
          : final,
      );
    else if (!request.streaming) output.push(...replies.filter((m) => m.text));
  }
  return output;
}
// Defer Markdown rendering of potentially long drafts until inspected.
function Contribution({ message }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{message.name}</summary>
      {open && <Body text={message.text} />}
    </details>
  );
}
function Reviews({ message }) {
  const { reviews, rounds } = message;
  const [open, setOpen] = useState(false);
  return (
    <details
      className="reviews"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        {reviews.length} {reviews.length === 1 ? "round" : "rounds"} ·{" "}
        {reviews.at(-1).reason || "Review notes"}
      </summary>
      {open &&
        reviews.map((r) => (
          <div key={r.round} className="review">
            <p>
              <b>
                Round {r.round} {r.phase && "· " + r.phase}
              </b>{" "}
              · {[r.reason, r.feedback].filter(Boolean).join(" · ")}
            </p>
            {rounds?.get(r.round)?.map((reply) => (
              <Contribution key={reply.agent} message={reply} />
            ))}
          </div>
        ))}
    </details>
  );
}
function Duration({ request, live, label = "Task time" }) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live]);
  const ms =
    request.durationMs ??
    (live && request.startedAt ? Math.max(0, now - request.startedAt) : null);
  if (ms == null) return null;
  return (
    <small className="duration">
      {live ? "Working" : label} ·{" "}
      {ms < 60000
        ? (ms / 1000).toFixed(1) + " s"
        : Math.floor(ms / 60000) +
          " min " +
          Math.floor((ms / 1000) % 60) +
          " s"}
    </small>
  );
}
function downloadAnswer(request, answer) {
  const lines = [
    "LFM3 · " + (answer.source || answer.name),
    request.startedAt && new Date(request.startedAt).toISOString(),
    "AI draft · verify before use",
    answer.warning && "Warning · " + answer.warning,
    answer.correction && "Revision · " + answer.correction,
    request.example && "Fictional input · " + request.example,
    request.text,
    answer.text,
    request.calculation?.text,
    request.comparison,
    ...(request.references || []).map(
      (h) =>
        "[" + h.id + "] " + h.name + " · " + (h.offset + 1) + "\n" + h.text,
    ),
    ...(request.search?.hits || []).map(
      (hit, i) =>
        "[" + (i + 1) + "] " + hit.title + "\n" + hit.url + "\n" + hit.text,
    ),
  ];
  const url = URL.createObjectURL(
    new Blob([lines.filter(Boolean).join("\n\n")], {
      type: "text/plain;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "lfm3-" + (request.startedAt || "answer") + ".txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
          <div className={summary ? "mission welcome" : "mission"}>
            {summary && <Crew />}
            <h2>{summary ? "Start a conversation" : "Role"}</h2>
            {agent.role}
          </div>
        )}
        {shown.map((m, i) => (
          <article key={i} className={m.agent === "user" ? "user" : ""}>
            {m.agent === "user" && (
              <>
                <h2>You</h2>
                {m.durationMs != null && <Duration request={m} />}
                {m.example && (
                  <details className="sources">
                    <summary>Fictional example · this turn only</summary>
                    <p>{m.example}</p>
                  </details>
                )}
                {m.comparison && (
                  <p className="sources">Local comparison · {m.comparison}</p>
                )}
                {m.calculation && (
                  <details open className="sources">
                    <summary>Local calculation · check inputs</summary>
                    <pre>{m.calculation.text}</pre>
                  </details>
                )}
                {m.references && (
                  <details className="sources">
                    <summary>
                      Local references · {m.references.length}{" "}
                      {m.references.length === 1 ? "excerpt" : "excerpts"}
                    </summary>
                    {m.references.length === 0 && (
                      <p>No matching passage found.</p>
                    )}
                    {m.references.map((h) => (
                      <div key={h.id}>
                        <b>
                          [{h.id}] {h.name} · character {h.offset + 1}
                        </b>
                        <pre>{h.text}</pre>
                      </div>
                    ))}
                  </details>
                )}
                {m.search && (
                  <details className="sources">
                    <summary>
                      {m.search.reused ? "Previous sources" : "Web"} ·{" "}
                      {m.search.source} ({m.search.hits.length})
                    </summary>
                    <small>{m.search.query}</small>
                    {m.search.hits.map((hit, i) => (
                      <div key={i}>
                        <a
                          href={hit.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          [{i + 1}] {hit.title}
                        </a>
                        <pre>{hit.text}</pre>
                      </div>
                    ))}
                  </details>
                )}
              </>
            )}
            {summary && m.agent !== "user" && (
              <h2 className="byline">{m.source || m.name}</h2>
            )}
            {m.round && (
              <h2>
                Round {m.round} {m.phase && "· " + m.phase}
              </h2>
            )}
            {m.warning && (
              <div className="answer-warning" role="note">
                <TriangleAlert />
                <div>
                  <strong>Check before use</strong>
                  <br />
                  {m.warning}
                </div>
              </div>
            )}
            {m.truncated && <small>Draft reached its token limit</small>}
            {m.final && m.streaming && (
              <small>Draft · wait for checks before use</small>
            )}
            {m.partial && !m.streaming && <small>Interrupted</small>}
            {m.text ? (
              <Body text={m.text} />
            ) : (
              m.streaming && <LoaderCircle className="animate-spin" />
            )}
            {m.correction && (
              <details className="sources">
                <summary>Revised after local check</summary>
                {m.correction}
              </details>
            )}
            {summary &&
              m.final &&
              !m.partial &&
              !m.streaming &&
              !shown[i - 1]?.interruption && (
                <button
                  className="row sources"
                  onClick={() => downloadAnswer(shown[i - 1], m)}
                >
                  <Download /> Export answer with sources (.txt)
                </button>
              )}
            {m.interruption && <small>{m.interruption}</small>}
            {!!m.reviews?.length && <Reviews message={m} />}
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
  readOnly,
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
  const current = active;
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
    role: "Send a task below. Switch to Parallel to follow each agent’s work.",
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
  const latestRequest = messages.findLast((m) => m.agent === "user");
  const synthesis = last?.agent === "summary" ? last : null;

  function status(id) {
    const m = live.findLast((m) =>
      id === "summary" ? m.final : m.agent === id,
    );
    if (busy && id === "summary" && !m)
      return (
        stage ||
        "Working · " +
          new Set(
            live
              .filter((m) => m.agent !== "user" && m.done)
              .map((m) => m.agent),
          ).size +
          " of " +
          ids.length +
          " agents complete"
      );
    if (!busy || (id !== "summary" && live[0]?.target && live[0].target !== id))
      return "Ready";
    if (plan && !ids.includes(id) && id !== "summary") return "Idle";
    if (!m && !current.includes(id)) return "Waiting";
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
          {latestRequest && (
            <Duration
              key={latestRequest.startedAt}
              request={latestRequest}
              live={busy && !!live.length}
              label="Last task"
            />
          )}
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
          <Link
            inert={readOnly}
            className="row"
            to={"/team/" + team.id + "/edit"}
          >
            <SlidersHorizontal />
            Configure
          </Link>
          <button
            disabled={readOnly}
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
        {team.docs?.map((d, i) => (
          <p key={i}>Local · {d.name}</p>
        ))}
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
