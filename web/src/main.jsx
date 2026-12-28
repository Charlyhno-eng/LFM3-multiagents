import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  useParams,
  useNavigate,
  Routes,
  Route,
} from "react-router";
import {
  Plus,
  Settings,
  Users,
  ChevronRight,
  Menu,
  X,
  Cpu,
  Layers,
  PanelLeft,
} from "lucide-react";
import Workspace from "./Workspace";
import Editor from "./Editor";
import Config from "./Config";
import { post } from "./api";
import "@fontsource-variable/inter";
import "./style.css";

function App() {
  const [state, set] = useState(null),
    [error, fail] = useState(""),
    [busy, lock] = useState(false),
    [open, toggle] = useState(false);
  const nav = useNavigate(),
    { id, "*": sub } = useParams();
  const team = state?.teams.find((t) => t.id === id);
  const settings = location.pathname === "/settings";
  useEffect(() => {
    fetch("/api/state")
      .then((r) => r.json())
      .then(set)
      .catch(() => fail("Serveur inaccessible. Rechargez la page."));
  }, []);
  useEffect(() => {
    toggle(false);
    fail("");
  }, [id, sub, settings]);
  if (!state) return <p className="p-8">{error || "Ouverture du studio…"}</p>;
  function replace(t) {
    set((s) => ({ ...s, teams: [t, ...s.teams.filter((x) => x.id !== t.id)] }));
    nav("/team/" + t.id);
  }
  async function edit(action, data = team) {
    if (
      action === "delete" &&
      !confirm("Supprimer définitivement cette équipe et ses échanges ?")
    )
      return;
    if (
      action === "clear" &&
      !confirm("Effacer tous les messages de cette équipe ?")
    )
      return;
    try {
      const { messages, ...fields } = data;
      const t = await (await post("edit", { ...fields, action })).json();
      if (action === "delete") {
        set({ ...state, teams: state.teams.filter((x) => x.id !== id) });
        nav("/");
      } else replace(t);
    } catch (e) {
      fail(e.message);
    }
  }
  const title = settings ? "Paramètres" : team?.name || "Nouvelle équipe";
  return (
    <div className="flex h-dvh">
      {open && (
        <button
          aria-label="Fermer"
          className="fixed inset-0 bg-black/20 z-10 md:hidden"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={(open ? "flex" : "hidden") + " md:flex flex-col"}>
        <div className="flex items-center gap-2.5 font-bold text-xl tracking-tight mb-8">
          <span className="logo">
            <Layers size={23} />
          </span>
          LFM3 Studio
        </div>
        <nav inert={busy} className="flex flex-col min-h-0 flex-1">
          <Link className="new" to="/">
            <Plus />
            Nouvelle équipe
          </Link>
          <h2 className="mt-9 mb-3 px-2">Mes équipes</h2>
          <div className="overflow-auto grow">
            {state.teams.map((t) => (
              <NavLink key={t.id} to={"/team/" + t.id}>
                <Users />
                <span className="truncate">{t.name}</span>
              </NavLink>
            ))}
            {!state.teams.length && (
              <p className="px-2 text-sm text-slate-500">
                Aucune équipe pour le moment
              </p>
            )}
          </div>
          <NavLink to="/settings">
            <Settings />
            Paramètres
          </NavLink>
        </nav>
        <div className="model">
          <Cpu />
          <div>
            <b>LFM3 1.7B</b>
            <small>CPU · Inférence locale</small>
          </div>
        </div>
      </aside>
      <main className="flex-1 min-w-0 flex flex-col">
        <header>
          <button
            aria-label="Menu"
            className="md:hidden"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <PanelLeft className="hidden md:block text-slate-400" />
          <span className="hidden sm:inline text-slate-500">
            Espace de travail
          </span>
          <ChevronRight className="hidden sm:block text-slate-400" />
          <b className="truncate">{title}</b>
          <span className="status ml-auto">
            <i className={state.ready ? "" : "warn"} />
            {state.ready ? "Mode local" : "GGUF requis"}
          </span>
        </header>
        {error && (
          <div
            role="alert"
            className="bg-red-50 text-red-800 px-5 py-3 flex justify-between"
          >
            {error}
            <button onClick={() => fail("")}>
              <X />
            </button>
          </div>
        )}
        <div
          className="overflow-auto flex-1 flex flex-col"
          key={location.pathname}
        >
          {settings ? (
            <Config state={state} set={set} fail={fail} />
          ) : id && !team ? (
            <p className="m-auto">Équipe introuvable.</p>
          ) : sub === "edit" ? (
            <Editor team={team} edit={edit} />
          ) : (
            <Workspace
              {...{ team, replace, fail, busy, lock, edit, ready: state.ready }}
            />
          )}
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <Routes>
      {["/", "/settings", "/team/:id/*"].map((path) => (
        <Route key={path} path={path} element={<App />} />
      ))}
    </Routes>
  </BrowserRouter>,
);
