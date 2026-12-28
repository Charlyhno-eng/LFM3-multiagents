import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  Users,
  ArrowUpRight,
  ArrowUp,
  Trash2,
  Store,
  CodeXml,
  Megaphone,
  LoaderCircle,
  Square,
  Network,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import Markdown from "react-markdown";
import Robots, { Avatar } from "./Robots";
import { stream } from "./api";
const examples = [
  [
    Store,
    "Gestion de boutique",
    "Stocks, ventes et comptabilité",
    "Je gère une boutique. Je veux suivre mes stocks, analyser mes ventes et préparer ma comptabilité.",
  ],
  [
    CodeXml,
    "Développement web",
    "Conception, code et tests",
    "Je veux développer une application web. Aide-moi à définir son architecture, à écrire le code et à le tester.",
  ],
  [
    Megaphone,
    "Création de contenu",
    "Stratégie, rédaction et SEO",
    "Je veux créer un blog avec une stratégie éditoriale, la rédaction des articles et leur optimisation SEO.",
  ],
];

export default function Workspace({
  team,
  replace,
  fail,
  busy,
  lock,
  edit,
  ready,
}) {
  const [input, type] = useState(""),
    [target, choose] = useState(""),
    [live, display] = useState([]),
    [rate, speed] = useState(0);
  const controller = useRef(),
    box = useRef(),
    end = useRef();
  const follow = useRef(true);
  useEffect(() => {
    const scroller = end.current?.closest(".overflow-auto");
    if (!scroller) return;
    function track() {
      follow.current =
        scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop < 90;
    }
    scroller.addEventListener("scroll", track);
    return () => scroller.removeEventListener("scroll", track);
  }, []);
  useEffect(() => {
    if (follow.current && (live.length || team?.messages.length))
      end.current?.scrollIntoView({ block: "end" });
  }, [live, team?.messages.length]);
  useEffect(() => () => controller.current?.abort(), []);
  async function run(e) {
    e.preventDefault();
    if (busy || !input.trim()) return;
    const abort = (controller.current = new AbortController());
    lock(true);
    fail("");
    speed(0);
    follow.current = true;
    display([{ agent: "user", name: "Vous", text: input, target }]);
    try {
      const t = await stream(
        {
          action: team ? "chat" : "create",
          id: team?.id,
          version: team?.version,
          input,
          target,
        },
        abort.signal,
        (d) => {
          display((prev) => {
            const next = [...prev];
            next[d.index] = d.message || {
              ...next[d.index],
              text: next[d.index].text + d.chunk,
            };
            return next;
          });
          if (d.rate) speed(d.rate);
        },
      );
      type("");
      replace(t);
    } catch (e) {
      if (!abort.signal.aborted) fail(e.message);
    } finally {
      display([]);
      lock(false);
    }
  }
  const form = (
    <form className="composer" onSubmit={run}>
      <textarea
        ref={box}
        aria-label={team ? "Message" : "Objectif"}
        disabled={busy}
        value={busy && team ? "" : input}
        maxLength={1600}
        placeholder={
          team
            ? "Écrivez votre message…"
            : "Ex. Je gère une petite boutique et je veux automatiser le suivi de mes stocks, ma comptabilité et mes commandes…"
        }
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing)
            run(e);
        }}
      />
      <div className="flex justify-between items-center gap-2">
        {team ? (
          <select
            disabled={busy}
            aria-label="Destinataire"
            value={target}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Toute l’équipe</option>
            {team.agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        ) : (
          <span className="auto">
            <Network />
            Équipe automatique
          </span>
        )}
        {busy ? (
          <button
            key="stop"
            type="button"
            className="primary"
            onClick={(e) => {
              e.preventDefault();
              controller.current.abort();
            }}
          >
            <Square size={14} />
            Arrêter
          </button>
        ) : ready ? (
          <button className="primary" disabled={!input.trim()}>
            {team ? "Envoyer" : "Créer mon équipe"}
            {team ? <ArrowUp /> : <Sparkles />}
          </button>
        ) : (
          <Link to="/settings" className="primary">
            Choisir le modèle
          </Link>
        )}
      </div>
    </form>
  );
  if (!team)
    return (
      <section className="home">
        <Robots />
        <h1>Créez votre équipe d’agents</h1>
        <p className="subtitle">
          Décrivez votre objectif, LFM3 compose une équipe sur mesure.
        </p>
        {form}
        {busy ? (
          <p className="row justify-center mt-8 text-violet-700">
            <LoaderCircle className="animate-spin" />
            LFM3 définit les rôles et les missions…
          </p>
        ) : (
          <>
            <h2 className="mt-9 mb-4 text-left">Exemples de projets</h2>
            <div className="grid sm:grid-cols-3 gap-3">
              {examples.map(([Icon, title, desc, prompt], i) => (
                <button
                  className={"example c" + i}
                  key={title}
                  onClick={() => {
                    type(prompt);
                    box.current.focus();
                  }}
                >
                  <ArrowUpRight className="float-right text-slate-400" />
                  <span>
                    <Icon />
                  </span>
                  <b>{title}</b>
                  <small>{desc}</small>
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    );
  return (
    <section className="chat">
      <div className="row sticky top-0 bg-white py-4 border-b border-slate-100 z-1">
        <Users />
        {team.agents.length} agent{team.agents.length > 1 ? "s" : ""}
        {busy && rate > 0 && <small>{rate.toFixed(1)} tok/s</small>}
        <Link
          inert={busy}
          className="secondary ml-auto"
          to={"/team/" + team.id + "/edit"}
        >
          <SlidersHorizontal />
          Configurer
        </Link>
        <button
          disabled={busy}
          title="Effacer les échanges"
          onClick={() => edit("clear")}
        >
          <Trash2 />
        </button>
      </div>
      <div className="grow">
        {!team.messages.length && !busy && (
          <div className="my-8">
            <h1>{team.name}</h1>
            <p className="my-4 text-slate-600">{team.goal}</p>
            {team.agents.map((a, i) => (
              <div className="agent" key={a.id}>
                <Avatar i={i} />
                <div>
                  <b>{a.name}</b>
                  <p>{a.role}</p>
                </div>
              </div>
            ))}
          </div>
        )}
        {[...team.messages, ...live].map((m, i) => (
          <Message key={i} m={m} team={team} />
        ))}
        <div ref={end} className="h-2 scroll-mb-48" />
      </div>
      <div className="sticky bottom-0 bg-white pb-5 pt-2">{form}</div>
    </section>
  );
}

const Message = React.memo(function Message({ m, team }) {
  return (
    <article className={m.agent === "user" ? "user" : ""}>
      <div className="row mb-2">
        {m.agent === "summary" ? (
          <Sparkles />
        ) : (
          m.agent !== "user" && (
            <Avatar
              i={Math.max(
                0,
                team.agents.findIndex((a) => a.id === m.agent),
              )}
            />
          )
        )}
        <b>{m.name}</b>
        {m.target && (
          <small>
            →{" "}
            {team.agents.find((a) => a.id === m.target)?.name || "Ancien agent"}
          </small>
        )}
      </div>
      {m.text ? (
        <div className="markdown">
          <Markdown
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
              "br",
              "hr",
            ]}
            unwrapDisallowed
          >
            {m.text}
          </Markdown>
        </div>
      ) : (
        <LoaderCircle className="animate-spin" />
      )}
    </article>
  );
});
