import React, { useContext, createContext, useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2 } from "lucide-react";
import { Bilingual } from "./Bilingual";
import { speak } from "./speech";
export const Context = createContext(),
  useApp = () => useContext(Context);
export async function api(path, body, signal) {
  let r = await fetch(
    "/api/" + path,
    body === undefined
      ? { signal }
      : {
          method: "POST",
          headers: {
            "X-Study": "1",
            ...(body instanceof FormData
              ? {}
              : { "Content-Type": "application/json" }),
          },
          body: body instanceof FormData ? body : JSON.stringify(body),
        },
  );
  let data = await r.json().catch(() => null);
  if (!r.ok)
    throw Error(
      typeof data?.detail === "string"
        ? data.detail
        : "Check your inputs and connection, then try again.",
    );
  return data;
}
export const modes = ["Simple English", "Academic English", "Kannada"];
export function Read({ text, language, bilingual }) {
  const app = useApp();
  const [playing, setPlaying] = useState(false);
  const cancel = useRef();
  useEffect(() => () => cancel.current?.(), [text, language]);
  function toggle() {
    if (playing) return cancel.current?.();
    setPlaying(true);
    cancel.current = speak(text, app?.notify, () => setPlaying(false), language);
  }
  return (
    <button type="button" onClick={toggle}>
      {playing ? <Square /> : <Volume2 />}
      {bilingual ? <Bilingual en={playing ? "Stop reading" : "Read aloud"} /> : playing ? "Stop reading" : "Read aloud"}
    </button>
  );
}
export function MicButton({ set, kn = false, title = "Dictate" }) {
  let app = useApp();
  return (
    <button
      className="mic-button"
      aria-label={title}
      title={title}
      onClick={() => {
        let S = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!S)
          return app?.notify?.("Speech recognition unavailable. Try Chrome.");
        let r = new S();
        r.lang = kn ? "kn-IN" : "en-IN";
        r.onresult = (e) => set(e.results[0][0].transcript);
        r.onerror = () =>
          app?.notify?.("Check microphone access or try again.");
        r.start();
      }}
    >
      <Mic />
      <span>{title}</span>
    </button>
  );
}
export function Select({ label, value, set, options }) {
  return (
    <label>
      {label}
      <select value={value ?? ""} onChange={(e) => set(e.target.value)}>
        {options.map((i) => (
          <option key={i}>{i}</option>
        ))}
      </select>
    </label>
  );
}
export function MaterialSelect({bilingual=false}) {
  let { d, user, run, load } = useApp();
  if (!d || !user?.docs?.length) return null;
  return (
    <label>
      {bilingual ? <Bilingual en="Study material" /> : "Study material"}
      <select value={d.id} onChange={(e) => run(() => load(+e.target.value))}>
        {user.docs.map((x) => (
          <option value={x.id} key={x.id}>
            {x.title}
          </option>
        ))}
      </select>
    </label>
  );
}
export const date = (n) =>
  new Date(n * 1000).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const percent = (p) => Math.round(p * 100) + "%";
export function ProgressRing({ value, due = 0 }) {
  return (
    <svg viewBox="0 0 100 100" fill="none" strokeWidth="9" aria-hidden="true">
      <g transform="rotate(-90 50 50)">
        <circle cx="50" cy="50" r="45" stroke="var(--track)" />
        {due > 0 && (
          <circle
            cx="50"
            cy="50"
            r="45"
            pathLength="100"
            stroke="var(--review)"
            strokeDasharray={value + " 100"}
          />
        )}
        <circle
          cx="50"
          cy="50"
          r="45"
          pathLength="100"
          stroke="var(--progress)"
          strokeDasharray={Math.max(0, value - due) + " 100"}
        />
      </g>
    </svg>
  );
}

export function Source({ n }) {
  let { d, go } = useApp();
  return d.pdf ? (
    <a
      target="_blank"
      rel="noreferrer"
      href={"/api/doc/" + d.id + "/file/0#page=" + n}
    >
      Page {n} ↗
    </a>
  ) : (
    <button
      onClick={() =>
        go(
          "study",
          d.concepts.find((t) => t.page === n),
        )
      }
    >
      Page {n}
    </button>
  );
}
