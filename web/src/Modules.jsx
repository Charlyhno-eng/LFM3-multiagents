import React, { useState } from "react";
import { Globe, Search, ShieldCheck, Terminal } from "lucide-react";
import { post } from "./api";
export default function Modules({ state, set, fail, running }) {
  const [saving, save] = useState(false);
  const enabled = state.webSearch;
  return (
    <section className="page preferences">
      <h1>Modules</h1>
      <p>Choose which tools your agents can use across all teams.</p>
      <div className="panel integration">
        <div className="orbit" aria-hidden="true">
          <Globe />
          <Search />
        </div>
        <div className="integration-body">
          <div className="row">
            <div>
              <h2>Web search</h2>
              <h3>DuckDuckGo</h3>
            </div>
            <button
              role="switch"
              aria-checked={enabled}
              aria-label="DuckDuckGo"
              className="row switch ml-auto"
              disabled={saving || running}
              onClick={async () => {
                save(true);
                try {
                  const result = await (
                    await post("modules", { webSearch: !enabled })
                  ).json();
                  set((s) => ({ ...s, ...result }));
                  fail("");
                } catch (e) {
                  fail(e.message);
                } finally {
                  save(false);
                }
              }}
            >
              <span>{enabled ? "Enabled" : "Disabled"}</span>
              <i />
            </button>
          </div>
          <p>
            Agents can look up public information once per request. No API key
            required.
          </p>
          <div className="guide">
            <Terminal />
            <div>
              <b>Search from chat</b>
              <small>
                Start your message with <code>/web</code> to search for a
                specific topic.
              </small>
              <code className="example">/web llama.cpp GGUF releases</code>
            </div>
            <ShieldCheck />
            <div>
              <b>What gets shared</b>
              <small>
                DuckDuckGo receives search terms from your message. Leave out
                private details. Results can be limited or unavailable, so check
                the sources.
              </small>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
