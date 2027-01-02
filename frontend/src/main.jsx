import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  createBrowserRouter,
  RouterProvider,
  Link,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { Accessibility, Menu, X } from "lucide-react";
import { Sidebar, BottomBar, ToolFinder, links } from "./Navigation";
import { motion, MotionConfig } from "framer-motion";
import { Context, api, MicButton, MaterialSelect } from "./common";
import { speak, pauseReading, resumeReading, stopReading } from "./speech";
import { WorkspaceLogo, Landing, PublicNav, Auth, Profile, Controls } from "./Public";
import { Home, Upload, Overview } from "./Library";
import { Study, Glossary, Visual, Videos } from "./Study";
import { Assessment, Coach, Revision } from "./Practice";
import { Progress } from "./Progress";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/newsreader";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@fontsource/noto-sans-kannada/400.css";
import "@fontsource/noto-sans-kannada/500.css";
import "@fontsource/noto-sans-kannada/600.css";
import { ProfileHub, Preferences, Settings } from "./ProfileHub";
import { Bilingual } from "./Bilingual";
import "./styles.css";
import "./study.css";
import "./progress.css";
import "./account.css";
import "./profile.css";
const narrow = window.matchMedia("(width < 900px)");
function App() {
  let nav = useNavigate(),
    loc = useLocation(),
    page = loc.pathname.slice(1),
    [user, U] = useState(undefined),
    [d, D] = useState(null),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [compact, setCompact] = useState(narrow.matches),
    [open, O] = useState(!narrow.matches),
    [prefs, P] = useState(JSON.parse(localStorage.prefs || "{}")),
    modal = useRef(),
    [tid, T] = useState(),
    [tutorMessage, setTutorMessage] = useState(null),
    [mode, M] = useState("Simple English"),
    [clearModal, setClearModal] = useState(false);
  useEffect(() => {
    const collapse = () => {
      setCompact(narrow.matches);
      O(!narrow.matches);
    };
    narrow.addEventListener("change", collapse);
    return () => narrow.removeEventListener("change", collapse);
  }, []);
  useEffect(() => {
    if (!clearModal) return;
    let onKey = (e) => e.key === "Escape" && setClearModal(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clearModal]);
  let t =
    d?.concepts?.find((a) => a.id === tid) ||
    d?.concepts?.find((a) => a.id === d.current) ||
    d?.concepts?.[0];
  async function run(fn) {
    B(true);
    E("");
    try {
      return await fn();
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  async function load(id) {
    let x = id > 0 ? await api("doc/" + id) : null;
    D(x);
    return x;
  }
  async function refresh(id) {
    let u = await api("me");
    let targetId =
      id || u.docs.find((a) => a.id === d?.id)?.id || u.docs[0]?.id;
    try {
      await load(targetId);
    } catch {
      D(null);
    }
    if (!user) {
      M(u.access.language || "Simple English");
      P(u.access);
    }
    U(u);
    return u;
  }
  useEffect(() => {
    refresh().catch(() => U(null));
  }, []);
  useEffect(() => {
    document.documentElement.style.fontSize = (prefs.size || 16) + "px";
    document.body.style.lineHeight = prefs.space || 1.65;
    document.body.className = prefs.high ? "high" : "";
    document.body.classList.toggle("reduce-motion", !!prefs.reduceMotion);
    document.body.dataset.speed = prefs.speed || 1;
    document.body.dataset.deviceVoice = String(!!prefs.deviceVoice);
    localStorage.prefs = JSON.stringify(prefs);
  }, [prefs]);
  useEffect(() => {
    stopReading();
    window.scrollTo(0, 0);
    if (page !== "study" && page !== "tutor") setTutorMessage(null);
    if (narrow.matches) O(false);
    E("");
    if (loc.hash)
      setTimeout(() => document.querySelector(loc.hash)?.scrollIntoView(), 80);
  }, [loc]);
  useEffect(() => {
    if (d && !d.concepts && !d.stage.startsWith("Error")) {
      const controller = new AbortController();
      let retries = 0;
      let id = setTimeout(poll, 1000);
      async function poll() {
        try {
          const next = await api("doc/" + d.id, undefined, controller.signal);
          if (controller.signal.aborted) return;
          D(next);
          if (next.stage !== d.stage) {
            U((u) => u && ({
              ...u,
              docs: u.docs.map((doc) =>
                doc.id === next.id ? { ...doc, stage: next.stage } : doc,
              ),
            }));
          }
        } catch (e) {
          if (controller.signal.aborted) return;
          if (++retries <= 3) id = setTimeout(poll, 1000 * retries);
          else E(e.message);
        }
      }
      return () => {
        clearTimeout(id);
        controller.abort();
      };
    }
  }, [d]);
  let act = async (action, b = {}, reload = true) => {
    let x = await api("doc/" + d.id + "/" + action, {
      topic: t?.id,
      mode,
      ...b,
    });
    if (reload && action === "teach") {
      D((doc) => doc?.id === d.id
        ? { ...doc, current: x.topic, messages: [...doc.messages, x] }
        : doc);
    } else if (reload && action === "impact") {
      // Opening a review only changes the link on the original attempt. Avoid
      // fetching the entire document (including every page) a second time.
      if (x?.link) D((doc) => doc?.id === d.id
        ? {
            ...doc,
            results: doc.results.map((r) => r.id === x.baseline
              ? { ...r, info: { ...r.info, impact: x.link } }
              : r),
          }
        : doc);
    } else if (reload) await load(d.id);
    if (["teach", "gap", "revision"].includes(action)) setTutorMessage(x.id);
    return x;
  };
  function go(path, a) {
    if (a) {
      T(a.id);
      run(() => act("visit", { topic: a.id }));
    }
    // The sidebar opens the source chooser. Topic links open the reader directly.
    if (path === "study") return nav("/study?read=1");
    nav("/" + path + (a && path === "quiz" ? "?topic=1" : ""));
  }
  const paragraph = useRef(0);
  useEffect(() => {
    paragraph.current = 0;
  }, [t?.id]);
  function voice(text) {
    const read = (value) => speak(value, E);
    let cmd = text.toLowerCase().replace(/[.?!]/g, "").trim(),
      target = links.find(
        ([k, n]) => cmd === "open " + n.toLowerCase() || cmd === "open " + k,
      );
    if (target) return go(target[0]);
    if (cmd === "open study workspace") return go("study");
    if (cmd === "upload document") return go("upload");
    if (cmd === "pause reading") return pauseReading();
    if (cmd === "resume reading") return resumeReading();
    if (cmd === "stop reading") return stopReading();
    if (!t) return read(document.querySelector("main").innerText);
    let body = d.pages.find((p) => p.num === t.page).body;
    if (cmd === "read this chapter") return read(body);
    if (cmd === "read next paragraph") {
      let parts = body.split(/\n+/);
      return read(parts[paragraph.current++ % parts.length]);
    }
    if (cmd === "read my score")
      return read(
        d.results.length
          ? "Latest score " + d.results.at(-1).info.score + " percent"
          : "No score yet",
      );
    if (cmd === "repeat explanation" || cmd === "read aloud") {
      const visibleAnswer = document.querySelector("main .message .prose");
      if (visibleAnswer?.getClientRects().length)
        return speak(visibleAnswer.innerText, E, undefined, visibleAnswer.lang);
      if (cmd === "repeat explanation") {
        const answer = d.messages.filter((x) => x.topic === t.id).at(-1)?.info;
        return speak(answer?.explanation || "No explanation yet", E, undefined,
          answer?.mode === "Kannada" ? "kn" : "en");
      }
    }
    if (cmd === "explain diagram" || cmd === "explain this concept") {
      go("tutor");
      return run(() =>
        act("teach", { question: cmd, visual: cmd.includes("diagram") }),
      );
    }
    if (cmd === "explain in kannada") {
      M("Kannada");
      go("tutor");
      return run(() =>
        act("teach", { mode: "Kannada", question: "Explain this concept" }),
      );
    }
    let name =
      {
        "start quiz": "start assessment",
        "select option one": "A.",
        "repeat explanation": "read aloud",
        "explain diagram": "analyse diagram",
      }[cmd] || cmd;
    let btn = [...document.querySelectorAll("main button")].find((b) =>
      b.getClientRects().length && b.innerText.toLowerCase().startsWith(name.toLowerCase()),
    );
    if (btn) btn.click();
    else read(document.querySelector("main").innerText);
  }
  let access = () => modal.current.showModal(),
    ctx = {
      user,
      d,
      t,
      go,
      run,
      act,
      tutorMessage,
      setTutorMessage,
      nav,
      refresh,
      load,
      busy,
      access,
      prefs,
      change: P,
      mode,
      M,
      notify: E,
    };
  const signOut = useRef();
  let logout = () =>
    run(async () => {
      await api("logout", {});
      U(null);
      D(null);
      T(null);
      M("Simple English");
      nav("/");
    });
  let title = links.find((a) => a[0] === page)?.[1] || "Material overview";
  let views = {
    gaps: <Navigate replace to="/progress" />,
    dashboard: <Home />,
    library: <Home library />,
    upload: <Upload />,
    profile: <ProfileHub />,
    accessibility: <Preferences />,
    settings: <Settings />,
  };
  ctx.requestLogout = () => signOut.current.showModal();
  ctx.requestClear = () => setClearModal(true);
  let tools = {
    overview: <Overview />,
    study: <Study />,
    tutor: <Study tutor />,
    diagram: <Visual />,
    glossary: <Glossary />,
    videos: <Videos key={t?.id} />,
    quiz: <Assessment />,
    coach: <Coach key={t?.id} />,
    revision: <Revision />,
    progress: <Progress />,
  };
  return (
    <Context.Provider value={ctx}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      {user === undefined ? (
        <p>Opening workspace…</p>
      ) : !user ? (
        <>
          {!page && <PublicNav />}
          <main id="main">
            {!page ? (
              <Landing />
            ) : (
              <Auth key={page} signup={page === "signup"} />
            )}
          </main>
        </>
      ) : !user.profile.done ? (
        <main id="main" className="wrap">
          <header>
            <WorkspaceLogo />
            <button onClick={access}><Bilingual en="Accessibility" /></button>
          </header>
          <Profile wizard />
        </main>
      ) : (
        <div className={"shell " + (open ? "shown" : "")}>
          <Sidebar
            page={page || "dashboard"}
            compact={compact}
            open={open}
            close={() => O(false)}
            logout={ctx.requestLogout}
          />
          <div className="body">
            <header className="topbar">
              {!compact && (
                <button
                  aria-label="Toggle navigation"
                  aria-expanded={open}
                  onClick={() => O(!open)}
                >
                  <Menu />
                </button>
              )}
              <strong>{page ? title : "Dashboard"}</strong>
              <ToolFinder />
              <div className="row">
                <MicButton title="Voice commands" set={voice} />
                <button aria-label="Accessibility settings" onClick={access}>
                  <Accessibility />
                </button>
                <Link
                  className="avatar"
                  aria-label={"Profile for " + user.name}
                  to="/profile"
                >
                  {user.name[0]}
                </Link>
              </div>
            </header>
            <motion.main
              key={page + "-" + (d?.id || 0)}
              initial={prefs.reduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              id="main"
              tabIndex={-1}
              aria-label={page ? title : "Dashboard"}
              className="workspace"
            >
              {page && page !== "dashboard" && page !== "profile" && !tools[page] && <h2>{title}</h2>}
              {views[page] ||
                (tools[page] ? (
                  page === "study" && (!t || !loc.search) ? (
                    <div className="study-upload">
                      <Upload study />
                    </div>
                  ) : user.docs.length > 0 && !d ? (
                    <article aria-busy="true">Loading study material…</article>
                  ) : t ? (
                    tools[page]
                  ) : (
                    <Upload />
                  )
                ) : (
                  <Home />
                ))}
            </motion.main>
          </div>
          {compact && (
            <BottomBar
              page={page || "dashboard"}
              open={open}
              show={() => O(true)}
            />
          )}
        </div>
      )}
      <dialog ref={signOut} aria-labelledby="signout-title">
        <h2 id="signout-title"><Bilingual en="Sign out?" /></h2>
        <div className="row">
          <button onClick={() => signOut.current.close()}><Bilingual en="Cancel" /></button>
          <button className="primary" onClick={() => { signOut.current.close(); logout(); }}>
            <Bilingual en="Sign out" />
          </button>
        </div>
      </dialog>
      <dialog ref={modal} aria-label="Accessibility">
        <button onClick={() => modal.current.close()}>
          <X />
          Close
        </button>
        <h2><Bilingual en="Accessibility" /></h2>
        <Controls />
        <button onClick={stopReading}>Stop all reading</button>
      </dialog>
      {clearModal && d && (
        <div className="modal-backdrop" onClick={() => setClearModal(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-history-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="clear-history-title">Clear learning history?</h3>
            <p>Clear history for "{d.title}"? This action cannot be undone.</p>
            <div className="modal-actions">
              <button autoFocus onClick={() => setClearModal(false)}>
                Cancel
              </button>
              <button
                className="danger"
                onClick={() => {
                  setClearModal(false);
                  run(() => act("clear"));
                }}
              >
                Clear history
              </button>
            </div>
          </div>
        </div>
      )}
      {(busy ||
        (d && d.stage && d.stage !== "Ready" && !d.stage.startsWith("Error")) ||
        error) && (
        <div className={error ? "toast" : "toast working"} role="alert">
          {error || "Working…"}
          {error && (
            <button aria-label="Dismiss" onClick={() => E("")}>
              <X />
            </button>
          )}
        </div>
      )}
    </Context.Provider>
  );
}
// A data router lets the profile form guard links, browser Back and the tool finder.
const router = createBrowserRouter([{
  path: "*",
  element: <MotionConfig reducedMotion="user"><App /></MotionConfig>,
}]);
createRoot(document.getElementById("root")).render(<RouterProvider router={router} />);
