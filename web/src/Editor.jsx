import React, { useState } from "react";
import { Link } from "react-router";
import { Plus, Trash2, ArrowLeft } from "lucide-react";
import { Avatar } from "./Robots";
export default function Editor({ team, edit }) {
  const [draft, set] = useState({ ...team, brief: team.brief || "" });
  const update = (patch) => set({ ...draft, ...patch });
  function input(key, title, max, a = draft) {
    const Tag = key === "name" ? "input" : "textarea";
    return (
      <label>
        {title}
        <Tag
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
      className="page"
      onSubmit={(e) => {
        e.preventDefault();
        edit("update", draft);
      }}
    >
      <Link className="row" to={"/team/" + team.id}>
        <ArrowLeft />
        Back to threads
      </Link>
      <h1>Team settings</h1>
      {input("name", "Team name", 60)}
      {input("goal", "Shared goal", 1600)}
      {input("brief", "Conversation context", 1600)}
      <small>
        All agents use these facts. Changing the goal or context starts fresh
        working memory and keeps past threads visible.
      </small>
      {draft.agents.map((a, i) => (
        <div className="panel" key={a.id}>
          <div className="row">
            <Avatar i={i} />
            Agent {i + 1}
            <button
              type="button"
              className="ml-auto"
              aria-label="Remove agent"
              disabled={draft.agents.length === 1}
              onClick={() =>
                update({ agents: draft.agents.filter((x) => x !== a) })
              }
            >
              <Trash2 />
            </button>
          </div>
          {input("name", "Name", 60, a)}
          {input("role", "Role", 800, a)}
        </div>
      ))}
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
      <div className="row justify-between mt-8">
        <button
          type="button"
          className="text-red-700"
          onClick={() => edit("delete")}
        >
          Delete team
        </button>
        <button className="primary">Save</button>
      </div>
    </form>
  );
}
