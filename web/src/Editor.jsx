import React, { useState } from "react";
import { Link } from "react-router";
import {
  Plus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Users,
  Target,
} from "lucide-react";
import { Avatar, Crew } from "./Robots";
export default function Editor({ team, edit, disabled }) {
  const [draft, set] = useState(() =>
    team
      ? { ...team, brief: team.brief || "" }
      : {
          name: "",
          goal: "",
          brief: "",
          agents: [{ id: crypto.randomUUID(), name: "", role: "" }],
        },
  );
  const update = (patch) => set({ ...draft, ...patch });
  function input(key, title, max, a = draft) {
    const Tag = key === "name" ? "input" : "textarea";
    return (
      <label>
        {title}
        <Tag
          placeholder={
            key === "name"
              ? a === draft
                ? "e.g. Product studio"
                : "e.g. Designer"
              : key === "role"
                ? "Describe this agent’s expertise and what it should deliver…"
                : key === "goal"
                  ? "What should your team accomplish together?"
                  : "Add facts or constraints for every agent…"
          }
          rows={Tag === "textarea" ? 2 : undefined}
          onInput={(e) =>
            e.currentTarget.setCustomValidity(
              e.target.required && e.target.value && !e.target.value.trim()
                ? "Enter more than spaces."
                : "",
            )
          }

          required={key !== "brief"}
          maxLength={max}
          value={a[key]}
          onChange={(e) => {
            const patch = { [key]: e.target.value };
            if (a === draft) update(patch);
            else
              update({
                agents: draft.agents.map((item) =>
                  item === a ? { ...a, ...patch } : item,
                ),
              });
          }}
        />
      </label>
    );
  }
  return (
    <form
      className="page builder"
      onSubmit={(e) => {
        e.preventDefault();
        edit(team ? "update" : "create", draft);
      }}
    >
      {team && (
        <Link className="row" to={"/team/" + team.id}>
          <ArrowLeft />
          Back to threads
        </Link>
      )}
      <header className="intro">
        <div>
          <h1>{team ? "Team settings" : "Build your agent team"}</h1>
          <p>Give your team a goal and define each agent’s role.</p>
        </div>
        <Crew />
      </header>
      <section className="setup">
        <h2 className="section-title">
          <Target />
          Team overview
        </h2>
        {input("name", "Team name", 60)}
        {input("goal", "Shared goal", 1600)}
        {team && (
          <>
            {input("brief", "Conversation context", 1600)}
            <small>
              All agents use these facts. Changing the goal or context starts
              fresh working memory and keeps past threads visible.
            </small>
          </>
        )}
      </section>
      <h2 className="section-title">
        <Users />
        Agents <span>{draft.agents.length}</span>
      </h2>
      {draft.agents.map((a, i) => (
        <div className={"panel tone" + (i % 4)} key={a.id}>
          <div className="row agent-title">
            <Avatar i={i} />
            Agent {i + 1}
            <button
              type="button"
              className="ml-auto danger"
              title="Remove agent"
              aria-label="Remove agent"
              disabled={draft.agents.length === 1}
              onClick={() =>
                update({ agents: draft.agents.filter((x) => x !== a) })
              }
            >
              <Trash2 />
            </button>
          </div>
          <div className="fields">
            {input("name", "Name", 60, a)}
            {input("role", "Role and description", 800, a)}
          </div>
        </div>
      ))}
      <footer>
        {" "}
        <button
          type="button"
          className="secondary"
          onClick={() =>
            update({
              agents: [
                ...draft.agents,
                { id: crypto.randomUUID(), name: "", role: "" },
              ],
            })
          }
        >
          <Plus />
          Add agent
        </button>
        <div className="row ml-auto">
          {team && (
            <button
              type="button"
              className="text-red-700"
              onClick={() => edit("delete")}
            >
              Delete team
            </button>
          )}
          <button disabled={disabled} className="primary">
            {team ? "Save" : "Create team"} <ArrowRight />
          </button>
        </div>
      </footer>
    </form>
  );
}
