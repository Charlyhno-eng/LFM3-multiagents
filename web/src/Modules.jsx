import React, { useState } from "react";
import {
  Globe,
  Radar,
  Files,
  Calculator,
  CalendarClock,
  ShieldCheck,
} from "lucide-react";
import { post } from "./api";
function ModuleCard({
  icon: Icon,
  color,
  title,
  status,
  children,
  description,
  hint,
}) {
  return (
    <article
      className="panel module-card"
      style={{ "--accent": color }}
      aria-label={title}
    >
      <div className="row module-head">
        <Icon aria-hidden="true" size={42} />
        {status}
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      <div className="module-info">{children || <small>{hint}</small>}</div>
    </article>
  );
}

export default function Modules({ state, set, fail, running }) {
  const [saving, save] = useState(false);
  const enabled = state.webSearch;
  const update = async (webSearch, autoSearch) => {
    save(true);
    try {
      const result = await (
        await post("modules", { webSearch, autoSearch })
      ).json();
      set((s) => ({ ...s, ...result }));
      fail("");
    } catch (e) {
      fail(e.message);
    } finally {
      save(false);
    }
  };
  return (
    <section className="page preferences">
      <h1>Modules</h1>
      <p>Explore the tools available to your agents across all teams.</p>
      <div className="module-grid">
        <ModuleCard
          icon={Globe}
          color="#bea4ff"
          title="Web search"
          status={
            <button
              role="switch"
              aria-checked={enabled}
              aria-label="DuckDuckGo and Hugging Face"
              className="row switch"
              disabled={saving || running}
              onClick={() => update(!enabled, !enabled)}
            >
              <span>{enabled ? "Enabled" : "Disabled"}</span>
              <i />
            </button>
          }
          description="Search DuckDuckGo for current information or check recent model releases on Hugging Face."
        >
          <label>
            <input
              type="checkbox"
              checked={enabled && !!state.autoSearch}
              disabled={!enabled || saving || running}
              onChange={(e) => update(true, e.target.checked)}
            />{" "}
            Automatic search
          </label>
          <small>
            When enabled, use <code>/web</code> for manual searches. Keep
            private details out of the first line.
          </small>
          <details>
            <summary>What gets shared</summary>
            <small>
              DuckDuckGo may receive up to 160 characters from the first line.
              Hugging Face receives publisher and model IDs. Turn off automatic
              search for sensitive work.
            </small>
          </details>
        </ModuleCard>
        <ModuleCard
          icon={Radar}
          color="#74dac7"
          title="Model watch"
          status={
            <span>
              {!enabled
                ? "Web search off"
                : state.autoSearch
                  ? "Automatic"
                  : "Needs auto search"}
            </span>
          }
          description="Compare model generations, published benchmarks and GGUF file sizes against the RAM specified by your team."
        >
          <small>
            Ask a French model watch team for an opinion on a recent release.
          </small>
          <code>Que penses-tu du dernier modèle d’OpenBMB ?</code>
        </ModuleCard>
        <ModuleCard
          icon={Files}
          color="#88bcff"
          title="Reference documents"
          status={<span>Local</span>}
          description="Find relevant passages in TXT and Markdown files attached to the current chat."
          hint="Attach files in Configure. Open Local references under a question to read the original excerpts."
        />
        <ModuleCard
          icon={Calculator}
          color="#f4bd78"
          title="Order totals"
          status={<span>Local</span>}
          description="Check the pre-tax total for one order line in French, including quantity, unit price in euros and a discount."
        >
          <code>
            Calcule le net de 24 articles à 12,50 € HT avec une remise de 5 %.
          </code>
        </ModuleCard>
        <ModuleCard
          icon={CalendarClock}
          color="#f39db7"
          title="Deadline comparison"
          status={<span>Local</span>}
          description="Compare elapsed time with stated deadlines in French, using matching units."
          hint="Include the time elapsed in your question and the applicable deadlines in your reference documents."
        />
        <ModuleCard
          icon={ShieldCheck}
          color="#a9d788"
          title="Response checks"
          status={<span>Local</span>}
          description="Flag potential issues such as unsupported promises in French emails, missing references and incorrect order totals."
          hint="Review warnings alongside the final answer before sharing it."
        />
      </div>
    </section>
  );
}
