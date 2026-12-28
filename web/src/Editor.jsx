import React, { useState } from "react";
import { Link } from "react-router";
import { Plus, Trash2, ArrowLeft } from "lucide-react";
import { Avatar } from "./Robots";
export default function Editor({ team, edit }) {
  const [draft, set] = useState(team);
  const update = (patch) => set({ ...draft, ...patch });
  function input(key, title, max, a = draft) {
    const Tag = key === "name" ? "input" : "textarea";
    return (
      <label>
        {title}
        <Tag
          required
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
        Retour aux échanges
      </Link>
      <h1>Configurer l’équipe</h1>
      {input("name", "Nom de l’équipe", 60)}
      {input("goal", "Objectif partagé", 1600)}
      <label className="row">
        <input
          type="checkbox"
          checked={draft.synthesis}
          onChange={(e) => update({ synthesis: e.target.checked })}
        />
        Synthétiser les réponses de plusieurs agents
      </label>
      {draft.agents.map((a, i) => (
        <div className="panel" key={a.id}>
          <div className="row">
            <Avatar i={i} />
            Agent {i + 1}
            <button
              type="button"
              className="ml-auto"
              aria-label="Retirer cet agent"
              disabled={draft.agents.length === 1}
              onClick={() =>
                update({ agents: draft.agents.filter((x) => x !== a) })
              }
            >
              <Trash2 />
            </button>
          </div>
          {input("name", "Nom", 60, a)}
          {input("role", "Mission", 800, a)}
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
        Ajouter un agent
      </button>
      <div className="row justify-between mt-8">
        <button
          type="button"
          className="text-red-700"
          onClick={() => edit("delete")}
        >
          Supprimer l’équipe
        </button>
        <button className="primary">Enregistrer</button>
      </div>
    </form>
  );
}
