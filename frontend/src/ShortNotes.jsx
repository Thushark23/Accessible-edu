import React, { useState } from "react";
import { Read, Source, useApp } from "./common";

export function ShortNotes() {
  const { d, t, act, run, busy, user } = useApp();
  const saved = d.saved.filter((row) => row.info.kind === "short-notes");
  const requested = Number(new URLSearchParams(location.search).get("notes"));
  const initial = saved.find((row) => row.id === requested);
  const [topic, select] = useState(
    initial?.info.scope === "Topic" ? initial.topic : 0,
  );
  const [gemini, useGemini] = useState(!!user.ai);
  const [draft, edit] = useState(null);
  const [notice, report] = useState("");
  const scope = topic ? "Topic" : "Document";
  const selection = { scope, topic: topic || t.id };
  const stored = saved.find(
    (row) => row.info.scope === scope && (!topic || row.topic === topic),
  );
  const points = draft || stored?.info.points || [];
  const blank = {
    text: "",
    page: d.concepts.find((a) => a.id === topic)?.page,
  };
  const marked = new Set(
    saved.map((row) => (row.info.scope === "Document" ? 0 : row.topic)),
  );

  function generate() {
    run(async () => {
      const result = await act("short-notes", { ...selection, gemini }, false);
      edit(result.points.length ? result.points : [blank]);
      report(
        result.points.length
          ? result.engine +
              (gemini && result.engine === "Local ML"
                ? " (Gemini unavailable)"
                : "") +
              (result.personalized
                ? " · Notes prepared for your learning needs using estimated topic mastery and missed questions."
                : " · Based on your material. Take an assessment to personalise future notes.")
          : "There’s too little readable text here. You can write your own notes.",
      );
    });
  }
  function save() {
    run(async () => {
      await act("short-notes", { ...selection, points: draft });
      edit(null);
      report("Notes saved.");
    });
  }

  return (
    <article className="short-notes" aria-label="Short notes">
      <h3>Short notes</h3>
      <p>Create up to five key points from your material, or write your own.</p>
      {user.ai && !draft && (
        <label>
          <input
            type="checkbox"
            checked={gemini}
            onChange={(e) => useGemini(e.target.checked)}
          />
          Use Gemini with selected passages and topic performance
        </label>
      )}
      <div className="row">
        <label>
          Notes for
          <select
            disabled={busy || !!draft}
            value={topic}
            onChange={(e) => {
              select(+e.target.value);
              report("");
            }}
          >
            <option value={0}>
              Whole document{marked.has(0) && " · Saved"}
            </option>
            {d.concepts.map((a) => (
              <option key={a.id} value={a.id}>
                p. {a.page} · {a.title}
                {marked.has(a.id) && " · Saved"}
              </option>
            ))}
          </select>
        </label>
        {!draft && !stored && (
          <>
            <button className="primary" disabled={busy} onClick={generate}>
              Make short notes
            </button>
            <button disabled={busy} onClick={() => edit([blank])}>
              Write my own
            </button>
          </>
        )}
      </div>
      <p role="status">{notice}</p>
      {points.length > 0 && (
        <ol>
          {points.map(({ page, text }, index) => (
            <li key={index}>
              {draft ? (
                <textarea
                  aria-label={"Note " + (index + 1)}
                  rows={2}
                  maxLength={800}
                  disabled={busy}
                  value={text}
                  onChange={(e) =>
                    edit(
                      points.map((point, i) =>
                        i === index
                          ? { ...point, text: e.target.value }
                          : point,
                      ),
                    )
                  }
                />
              ) : (
                <span lang={/[\u0c80-\u0cff]/.test(text) ? "kn" : "en"}>
                  {text}
                </span>
              )}{" "}
              {page && <Source n={page} />}
              {draft && points.length > 1 && (
                <button
                  className="plain"
                  disabled={busy}
                  aria-label={"Remove note " + (index + 1)}
                  onClick={() => edit(points.filter((_, i) => i !== index))}
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      {draft ? (
        <div className="row">
          <button
            className="primary"
            onClick={save}
            disabled={busy || points.some((p) => !p.text.trim())}
          >
            Save notes
          </button>
          <button
            disabled={busy || points.length >= 12}
            onClick={() => edit([...points, blank])}
          >
            Add point
          </button>
          <button
            disabled={busy}
            onClick={() => {
              edit(null);
              report("");
            }}
          >
            Cancel
          </button>
        </div>
      ) : (
        stored && (
          <div className="row">
            <Read text={points.map((p) => p.text).join("\n\n")} />
            <button
              disabled={busy}
              onClick={() => {
                edit(points);
                report("");
              }}
            >
              Edit notes
            </button>
            <button disabled={busy} onClick={generate}>
              Make a new draft
            </button>
          </div>
        )
      )}
    </article>
  );
}
