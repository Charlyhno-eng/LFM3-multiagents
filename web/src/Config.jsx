import React, { useState } from "react";
import { Check, LockKeyhole } from "lucide-react";
import { post } from "./api";
export default function Config({ state, set, fail }) {
  const [path, change] = useState(state.model),
    [ok, saved] = useState(false);
  return (
    <form
      className="page"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const result = await (await post("model", { path })).json();
          set({ ...state, ...result, ready: true });
          saved(true);
          fail("");
        } catch (err) {
          fail(err.message);
        }
      }}
    >
      <h1>Modèle local</h1>
      <p>
        Indiquez le chemin du fichier LFM3 1.7B Q4_K_M sur cette machine. Le
        moteur le chargera à la première demande.
      </p>
      <label>
        Chemin du fichier GGUF
        <input
          required
          value={path}
          onChange={(e) => {
            change(e.target.value);
            saved(false);
          }}
        />
      </label>
      <div className="row">
        <button className="primary">Enregistrer</button>
        {ok && (
          <>
            <Check />
            Chemin enregistré
          </>
        )}
      </div>
      <div className="panel">
        <div className="row">
          <LockKeyhole />
          Données locales
        </div>
        <p>
          Les équipes et leurs échanges sont enregistrés sur cet ordinateur.
          Deux agents peuvent répondre simultanément. Les suivants attendent
          leur tour.
        </p>
      </div>
    </form>
  );
}
