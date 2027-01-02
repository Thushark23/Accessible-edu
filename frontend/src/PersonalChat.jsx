import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  Send,
  Trash2,
  SlidersHorizontal,
} from "lucide-react";
import { api, MicButton, modes, Read, useApp } from "./common";

export function PersonalChat() {
  const { user, d, t, mode, M } = useApp();
  const [turns, setTurns] = useState([]);
  const [pending, setPending] = useState("");
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const modelKey = "study-chat-model-" + user.id;
  const [gemini, setGemini] = useState(
    () => user.ai && localStorage.getItem(modelKey) !== "local",
  );
  const log = useRef(null);
  const clearDialog = useRef(null);
  const settings = useRef(null);
  const [suggest, setSuggest] = useState(false);
  const input = useRef(null);
  const goal =
    user.profile["Learning goal"] || user.profile["Degree or course"];
  const first = user.name.trim().split(/\s+/)[0];

  useEffect(() => {
    let active = true;
    api("study-chat")
      .then((data) => active && setTurns(data))
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [user.id]);

  useEffect(() => {
    const el = log.current;
    if (!el) return;
    function scrollToReply() {
      if (!turns.length && !pending) {
        el.scrollTop = 0;
        return;
      }
      const last = el.lastElementChild;
      el.scrollTop =
        last && last.offsetHeight > el.clientHeight
          ? el.scrollHeight - last.offsetHeight
          : el.scrollHeight;
    }
    scrollToReply();
    const resize = new ResizeObserver(scrollToReply);
    resize.observe(el);
    return () => resize.disconnect();
  }, [turns, pending, suggest]);

  async function send(text) {
    const message = text.trim();
    if (!message || pending || loading) return;
    setError("");
    setSuggest(false);
    setPending(message);
    setDraft("");
    try {
      const turn = await api("study-chat", {
        message,
        topic: t?.id,
        gemini: gemini && message !== "Show my learning impact",
        mode,
      });
      setTurns((prev) => [...prev, turn].slice(-30));
    } catch (e) {
      setDraft(message);
      setError(e.message);
    } finally {
      setPending("");
      input.current?.focus({ preventScroll: true });
    }
  }

  async function clear() {
    setLoading(true);
    setError("");
    clearDialog.current.close();
    try {
      await api("study-chat/clear", {});
      setTurns([]);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="personal-chat" aria-label="Personal chat">
      <div
        ref={log}
        className="personal-log"
        role="log"
        tabIndex={0}
        aria-label="Chat history"
      >
        {loading && <p>Loading chat…</p>}
        {!loading && !turns.length && !pending && (
          <div className="chat-intro">
            <h3>Hi, {first}!</h3>
            <p>
              {goal
                ? "Your goal · " + goal
                : "I can help you plan, review or understand your notes."}
            </p>
          </div>
        )}
        {turns.map(({ message, reply, engine, model, fallback, reason }, i) => (
          <div key={i} className="personal-turn">
            <p className="student-text">
              <span className="sr-only">You wrote </span>
              {message}
            </p>
            <div className="assistant-text">
              <small>
                {model?.match(/^gemini-[\d.]+-flash-lite$/)
                  ? `Gemini ${model.split("-")[1]} Flash-Lite`
                  : engine}
                {fallback && ` · ${reason || "Gemini was unavailable for this reply."}`}
              </small>
              <p lang={/[ಅ-೯]/.test(reply) ? "kn" : "en"}>{reply}</p>
              <Read text={reply} language={/[ಅ-೯]/.test(reply) ? "kn" : "en"} />
            </div>
          </div>
        ))}
        {(!turns.length || suggest) && !pending && !loading && (
          <div className="chat-prompts">
            {[
              ...(t ? ["Explain this topic"] : []),
              "What should I study next?",
              "Make a study plan",
              "Show my progress",
              ...(d.results.some((r) => r.info.impact_from) ? ["Show my learning impact"] : []),
            ].map((item) => (
              <button key={item} onClick={() => send(item)}>
                {item} <ArrowUpRight />
              </button>
            ))}
          </div>
        )}
        {pending && (
          <>
            <p className="student-text">{pending}</p>
            <p>Preparing your reply…</p>
          </>
        )}
      </div>
      <div className="chat-utilities">
        <button
          aria-label="Chat settings"
          onClick={() => settings.current.showModal()}
        >
          <SlidersHorizontal /> {gemini ? "Gemini + ML" : "Local ML"}{" "}
          <ChevronDown />
        </button>
        {turns.length > 0 && (
          <>
            <button
              disabled={!!pending}
              aria-expanded={suggest}
              onClick={() => setSuggest(!suggest)}
            >
              Suggestions
            </button>
            <button
              title="Clear chat"
              aria-label="Clear chat"
              disabled={loading || !!pending}
              onClick={() => clearDialog.current.showModal()}
            >
              <Trash2 />
            </button>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="chat-composer">
        <textarea
          ref={input}
          aria-label="Message personal chat"
          rows={2}
          placeholder="Ask about your notes, goals or progress…"
          maxLength={2000}
          value={draft}
          readOnly={!!pending}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              send(draft);
            }
          }}
        />
        <div className="row spread">
          <MicButton set={setDraft} kn={gemini && mode === "Kannada"} />
          <button
            className="primary"
            disabled={loading || !!pending || !draft.trim()}
            onClick={() => send(draft)}
          >
            <Send /> Send
          </button>
        </div>
      </div>
      <dialog ref={settings} aria-label="Chat settings">
        <h3>Chat settings</h3>
        {!user.ai && (
          <p>Gemini isn’t configured. Run configure-gemini.cmd and restart the server to enable it.</p>
        )}
        {user.ai && (
          <div className="row chat-options">
            <select
              aria-label="Chat model"
              disabled={!!pending}
              value={gemini ? "cloud" : "local"}
              onChange={(e) => {
                localStorage.setItem(modelKey, e.target.value);
                setGemini(e.target.value === "cloud");
              }}
            >
              <option value="local">Local ML</option>
              <option value="cloud">Gemini + ML</option>
            </select>
            {gemini && (
              <select
                aria-label="Reply language"
                value={mode}
                onChange={(e) => M(e.target.value)}
              >
                {modes.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            )}
          </div>
        )}
        <p className="chat-note">
          {gemini
            ? "Gemini receives your message, learning profile, recent activity, relevant notes and recent Gemini exchanges."
            : "Local ML uses your study records and extracts passages from your notes. No chat messages go to Gemini."}{" "}
          Your account keeps the last 30 exchanges across materials.
        </p>
        <button onClick={() => settings.current.close()}>Done</button>
      </dialog>
      <dialog ref={clearDialog} aria-label="Clear personal chat">
        <h3>Clear personal chat</h3>
        <p>
          This permanently removes your personal chat across all materials.
          Topic tutor history and study progress stay intact.
        </p>
        <div className="row">
          <button onClick={() => clearDialog.current.close()}>Cancel</button>
          <button className="primary" onClick={clear}>
            Delete messages
          </button>
        </div>
      </dialog>
    </section>
  );
}
