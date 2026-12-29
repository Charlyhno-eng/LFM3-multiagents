import React, { useState } from "react";
import { Check, LockKeyhole, Box } from "lucide-react";
import Resources from "./Resources";
import { post } from "./api";
export default function Config({ state, set, fail, running }) {
  const [path, change] = useState(state.model),
    [ok, saved] = useState(false);
  return (
    <div className="page preferences">
      <h1>Settings</h1>
      <p>Manage your local model and how agents share this machine.</p>
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const result = await (await post("model", { path })).json();
            set((current) => ({ ...current, ...result, ready: true }));
            saved(true);
            fail("");
          } catch (err) {
            fail(err.message);
          }
        }}
      >
        <div className="row">
          <span className="tile">
            <Box />
          </span>
          <div className="min-w-0">
            <h3>Local model</h3>
            <small className="truncate">
              {state.model?.split("/").pop() || "LFM3 1.7B Q4_K_M"}
            </small>
          </div>
          <div className="row model-status ml-auto">
            <i className={state.ready ? "available" : ""} />
            {state.ready ? "Model configured" : "Setup required"}
          </div>
        </div>
        <div className="path-field">
          <label>
            GGUF file path
            <input
              disabled={running}
              required
              value={path}
              onChange={(e) => {
                change(e.target.value);
                saved(false);
              }}
            />
          </label>
          <button disabled={running} className="primary">
            {ok ? (
              <>
                <Check /> Saved
              </>
            ) : (
              "Save"
            )}
          </button>
        </div>
        <small>The engine loads on the first request.</small>
      </form>
      <Resources {...{ state, set, fail, running }} />
      <div className="row privacy">
        <LockKeyhole />
        <div>
          Teams and chats stay on this computer. Enabling web search lets agents
          send search terms to DuckDuckGo.
        </div>
      </div>
    </div>
  );
}
