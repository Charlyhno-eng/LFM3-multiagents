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
      <h1>Local model</h1>
      <p>
        Enter the path to your local LFM3 1.7B Q4_K_M file. The engine loads on
        the first request.
      </p>
      <label>
        GGUF file path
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
        <button className="primary">Save</button>
        {ok && (
          <>
            <Check />
            Path saved
          </>
        )}
      </div>
      <div className="panel">
        <div className="row">
          <LockKeyhole />
          Local storage
        </div>
        <p>
          Teams and conversations stay on this computer. Two agents can generate
          at once. Additional agents wait in the queue.
        </p>
      </div>
    </form>
  );
}
