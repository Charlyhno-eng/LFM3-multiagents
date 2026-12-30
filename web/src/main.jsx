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
  Trash2,
  Boxes,
} from "lucide-react";
import Modules from "./Modules";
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
  const path = location.pathname;
  const settings = path === "/settings";
  const running = busy || !!state?.active;
  useEffect(() => {
    if (busy) return;
    const controller = new AbortController();
    let timer;
    async function refresh() {
      try {
        const response = await fetch("/api/state", {
          signal: controller.signal,
        });
        const data = await response.json();
        if (controller.signal.aborted) return;
        set(data);
        fail((e) => (e === "Server unavailable. Retrying…" ? "" : e));
        if (data.active) timer = setTimeout(refresh, 1200);
      } catch {
        if (!controller.signal.aborted) {
          fail("Server unavailable. Retrying…");
          timer = setTimeout(refresh, 3000);
        }
      }
    }
    refresh();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [busy]);
  useEffect(() => {
    toggle(false);
    fail("");
  }, [path]);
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
        set({ ...state, teams: state.teams.filter((x) => x.id !== data.id) });
        if (id === data.id) nav("/");
      } else {
        if (action === "newChat") expand((prev) => ({ ...prev, [t.id]: true }));
        replace(t);
      }
      toggle(false);
    } catch (e) {
      fail(e.message);
    }
  }

  return (
    <div
      className="flex h-dvh"
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
    >
      {open && (
        <button
          aria-label="Close"
          className="fixed inset-0 bg-black/20 z-10 md:hidden"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={(open ? "flex" : "hidden") + " md:flex flex-col"}>
        <div className="flex items-center gap-2.5 font-bold text-[17px] tracking-tight mb-8">
          <img width="35" height="35" src="/logo.svg" alt="" />
          LFM3 Multi-Agents
        </div>
        <nav className="flex flex-col min-h-0 flex-1">
          <Link
            onClick={() => toggle(false)}
            inert={running}
            className="new"
            to="/"
          >
            <Plus />
            New team
          </Link>
          <h2 className="mt-9 mb-3 px-2">
            My teams <span className="float-right">{state.teams.length}</span>
          </h2>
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
                    disabled={running}
                    className="add-chat"
                    title="New chat"
                    aria-label={"New chat in " + t.name}
                    onClick={() => edit("newChat", t)}
                  >
                    <Plus />
                  </button>
                  <button
                    type="button"
                    className="add-chat danger"
                    title="Delete team"
                    aria-label={"Delete team " + t.name}
                    disabled={running}
                    onClick={() => edit("delete", t)}
                  >
                    <Trash2 />
                  </button>
                </div>
                {expanded[t.id] && (
                  <div className="branches">
                    {[t, ...(t.chats || [])].map((c) => {
                      const title =
                        c.messages.find((m) => m.agent === "user")?.text ||
                        c.docs?.[0]?.name ||
                        "New conversation";
                      return (
                        <button
                          key={c.chatId || t.id}
                          disabled={running && c !== t}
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
          {state.active && (
            <div className="panel text-sm">
              <Link
                onClick={() => toggle(false)}
                to={"/team/" + state.active.id}
              >
                {state.active.stage || "Working…"} · Open run
              </Link>
              <button
                onClick={() =>
                  post("stop", { token: state.active.token }).catch((e) =>
                    fail(e.message),
                  )
                }
              >
                Stop run
              </button>
            </div>
          )}
          <div className="border-t border-slate-700 mt-3 pt-3">
            <NavLink onClick={() => toggle(false)} to="/modules">
              <Boxes />
              Modules
            </NavLink>
            <NavLink onClick={() => toggle(false)} to="/settings">
              <Settings />
              Settings
            </NavLink>
          </div>
        </nav>
      </aside>
      <main className="flex-1 min-w-0 flex flex-col">
        <button
          aria-label="Menu"
          className="mobile-nav md:hidden"
          onClick={() => toggle(true)}
        >
          <Menu />{" "}
          <span className="truncate">{team?.name || "LFM3 Multi-Agents"}</span>
        </button>
        {error && (
          <div
            role="alert"
            className="bg-red-50 text-red-800 px-5 py-3 flex justify-between"
          >
            {error}
            <button aria-label="Dismiss error" onClick={() => fail("")}>
              <X />
            </button>
          </div>
        )}
        <div
          className="overflow-auto flex-1 flex flex-col"
          key={location.pathname + (team?.chatId || "")}
        >
          {path === "/modules" ? (
            <Modules {...{ state, set, fail, running }} />
          ) : settings || path === "/resources" ? (
            <Config running={running} state={state} set={set} fail={fail} />
          ) : id && !team ? (
            <p className="m-auto">Team not found.</p>
          ) : !team || sub === "edit" ? (
            <Editor team={team} edit={edit} disabled={running} />
          ) : (
            <Workspace
              background={state.active}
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
      {["/", "/settings", "/modules", "/resources", "/team/:id/*"].map(
        (path) => (
          <Route key={path} path={path} element={<App />} />
        ),
      )}
    </Routes>
  </BrowserRouter>,
);
