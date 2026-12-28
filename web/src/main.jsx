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
  MessageSquare,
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
  const [expanded, expand] = useState({});
  useEffect(() => {
    if (id) expand((prev) => ({ ...prev, [id]: true }));
  }, [id]);
  const team = state?.teams.find((t) => t.id === id);
  const settings = location.pathname === "/settings";
  useEffect(() => {
    fetch("/api/state")
      .then((r) => r.json())
      .then(set)
      .catch(() => fail("Server unavailable. Reload the page."));
  }, []);
  useEffect(() => {
    toggle(false);
    fail("");
  }, [id, sub, settings]);
  if (!state) return <p className="p-8">{error || "Loading workspace…"}</p>;
  function replace(t) {
    set((s) => ({ ...s, teams: [t, ...s.teams.filter((x) => x.id !== t.id)] }));
    nav("/team/" + t.id);
  }
  async function edit(action, data = team, openId) {
    if (
      action === "delete" &&
      !confirm(
        `Delete team “${data.name}” and all ${1 + (data.chats?.length || 0)} conversations permanently? This cannot be undone.`,
      )
    )
      return;
    if (
      action === "deleteChat" &&
      !confirm(
        "Permanently delete this conversation and its context? Other conversations will be kept.",
      )
    )
      return;
    try {
      const { messages, chats, ...fields } = data;
      const t = await (
        await post("edit", { ...fields, action, openId })
      ).json();
      if (action === "delete") {
        set({ ...state, teams: state.teams.filter((x) => x.id !== id) });
        nav("/");
      } else {
        if (action === "newChat") expand((prev) => ({ ...prev, [t.id]: true }));
        replace(t);
      }
      toggle(false);
    } catch (e) {
      fail(e.message);
    }
  }
  const title = settings ? "Settings" : team?.name || "New team";
  return (
    <div className="flex h-dvh">
      {open && (
        <button
          aria-label="Close"
          className="fixed inset-0 bg-black/20 z-10 md:hidden"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={(open ? "flex" : "hidden") + " md:flex flex-col"}>
        <div className="flex items-center gap-2.5 font-bold text-[17px] tracking-tight mb-8">
          <span className="logo">
            <Layers size={23} />
          </span>
          LFM3 Multi-Agents
        </div>
        <nav inert={busy} className="flex flex-col min-h-0 flex-1">
          <Link className="new" to="/">
            <Plus />
            New team
          </Link>
          <h2 className="mt-9 mb-3 px-2">My teams</h2>
          <div className="overflow-auto grow">
            {state.teams.map((t) => (
              <div key={t.id} className="team-tree">
                <div className={"team-row" + (id === t.id ? " selected" : "")}>
                  <button
                    className="team-toggle"
                    title={t.name}
                    aria-expanded={!!expanded[t.id]}
                    onClick={() =>
                      expand((prev) => ({ ...prev, [t.id]: !prev[t.id] }))
                    }
                  >
                    <ChevronRight />
                    <span className="truncate">{t.name}</span>
                  </button>
                  <button
                    className="add-chat"
                    title="New chat"
                    aria-label={"New chat in " + t.name}
                    onClick={() => edit("newChat", t)}
                  >
                    <Plus />
                  </button>
                </div>
                {expanded[t.id] && (
                  <div className="branches">
                    {[t, ...(t.chats || [])].map((c) => {
                      const title =
                        c.messages.find((m) => m.agent === "user")?.text ||
                        "New conversation";
                      return (
                        <button
                          key={c.chatId || t.id}
                          title={title}
                          aria-current={
                            id === t.id && c === t && !sub ? "page" : undefined
                          }
                          onClick={() => {
                            if (c === t) {
                              nav("/team/" + t.id);
                              toggle(false);
                            } else edit("openChat", t, c.chatId);
                          }}
                        >
                          <MessageSquare />
                          <span className="truncate">{title}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            {!state.teams.length && (
              <p className="px-2 text-sm text-slate-500">No teams yet</p>
            )}
          </div>
          <NavLink to="/settings">
            <Settings />
            Settings
          </NavLink>
        </nav>
        <div className="model">
          <Cpu />
          <div>
            <b>LFM3 1.7B</b>
            <small>CPU · Local inference</small>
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
          <span className="hidden sm:inline text-slate-500">Workspace</span>
          <ChevronRight className="hidden sm:block text-slate-400" />
          <b className="truncate">{title}</b>
          <span className="status ml-auto">
            <i className={state.ready ? "" : "warn"} />
            {state.ready ? "Local mode" : "GGUF required"}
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
          key={location.pathname + (team?.chatId || "")}
        >
          {settings ? (
            <Config state={state} set={set} fail={fail} />
          ) : id && !team ? (
            <p className="m-auto">Team not found.</p>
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
