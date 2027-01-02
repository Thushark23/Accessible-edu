import React, { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  ChevronRight,
  FileText,
  UploadCloud,
  Star,
  Trash2,
  Pencil,
  BookOpen,
  MessagesSquare,
  Library,
  X,
} from "lucide-react";
import { useApp, api, date, percent } from "./common";
import { Link } from "react-router-dom";
import { links } from "./Navigation";
let lastUploadedId = null;

function LibraryPicker() {
  const { user, load, nav, busy, run } = useApp();
  const dialog = useRef(null);
  const [query, setQuery] = useState("");
  const notes = user.docs.filter((note) =>
    (note.title + " " + note.subject)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function openNote(note) {
    dialog.current.close();
    run(async () => {
      await api("doc/" + note.id + "/visit", {});
      await load(note.id);
      nav("/study?chat=1");
    });
  }
  return (
    <>
      <div className="study-divider">or</div>
      <button
        className="pick-notes"
        disabled={busy}
        onClick={() => dialog.current.showModal()}
      >
        <Library /> Select notes from library
      </button>
      <dialog
        ref={dialog}
        className="note-picker"
        aria-label="Select notes from library"
        onClose={() => setQuery("")}
      >
        <div className="row spread">
          <h3>Select notes from library</h3>
          <button
            aria-label="Close library"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        {user.docs.length ? (
          <>
            <input
              type="search"
              aria-label="Search notes"
              placeholder="Search by title or subject"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {!notes.length && <p>No matching notes.</p>}
            {notes.map((note) => (
              <button
                className="note-choice"
                key={note.id}
                disabled={note.stage !== "Ready" || busy}
                onClick={() => openNote(note)}
              >
                <BookOpen />
                <span>
                  {note.title}
                  <span>
                    {note.subject} ·{" "}
                    {note.stage === "Ready" ? date(note.opened) : note.stage}
                  </span>
                </span>
                <ArrowRight />
              </button>
            ))}
          </>
        ) : (
          <>
            <p>Your library is empty. Upload a PDF to start studying.</p>
            <button onClick={() => dialog.current.close()}>
              Back to upload
            </button>
          </>
        )}
      </dialog>
    </>
  );
}

export function Upload({ study = false }) {
  let { run, refresh, d, go, busy, nav } = useApp(),
    [file, F] = useState(),
    [subject, S] = useState(""),
    [progress, P] = useState(0),
    [doneId, setDoneId] = useState(lastUploadedId);
  let pending = d && !d.concepts,
    stages = [
      "Uploaded",
      "Extracting content",
      "Identifying concepts",
      "Checking visual pages",
      "Building knowledge graph",
      "Preparing assessment index",
      "Ready",
    ];
  function start() {
    run(async () => {
      if (study && !/\.pdf$/i.test(file.name)) {
        throw Error("Choose a PDF for Study space.");
      }
      let form = new FormData();
      form.append("file", file);
      let x = await new Promise((resolve, reject) => {
        let r = new XMLHttpRequest();
        r.open(
          "POST",
          "/api/upload?subject=" + encodeURIComponent(subject || "General"),
        );
        r.setRequestHeader("X-Study", "1");
        r.upload.onprogress = (e) => P(Math.round((100 * e.loaded) / e.total));
        r.onerror = () => reject(Error("Upload interrupted"));
        r.onload = () =>
          r.status === 200
            ? resolve(JSON.parse(r.responseText))
            : reject(Error("Check file type and size."));
        r.send(form);
      });
      lastUploadedId = study ? null : x.id;
      setDoneId(lastUploadedId);
      await refresh(x.id);
      if (study) nav("/study?chat=1");
    });
  }
  if (!study && doneId && d?.id === doneId && d?.stage === "Ready")
    return (
      <article aria-live="polite">
        <span className="badge ready">✓ Uploaded successfully</span>
        <h3>{d.title}</h3>
        <p>Your study material is ready.</p>
        <div className="row">
          <button
            className="primary"
            onClick={() => {
              lastUploadedId = null;
              setDoneId(null);
              go("study");
            }}
          >
            Start studying <ArrowRight />
          </button>
          <button
            onClick={() => {
              lastUploadedId = null;
              setDoneId(null);
              go("library");
            }}
          >
            Go to My library
          </button>
          <button
            onClick={() => {
              lastUploadedId = null;
              setDoneId(null);
              F(null);
              S("");
              P(0);
            }}
          >
            Upload another
          </button>
        </div>
      </article>
    );
  if (pending && !d.stage.startsWith("Error"))
    return (
      <article aria-live="polite">
        <h3>{d.title}</h3>
        {stages.map((a, i) => (
          <p
            className={i === stages.indexOf(d.stage) ? "focusline" : ""}
            key={a}
          >
            {i < stages.indexOf(d.stage) ? "✓ " : ""}
            {a}
          </p>
        ))}
        {study && <LibraryPicker />}
      </article>
    );
  return (
    <article>
      {pending && <p role="alert">{d.stage}</p>}
      <div
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          F(e.dataTransfer.files[0]);
        }}
      >
        <UploadCloud size={48} />
        <h3>
          {file
            ? file.name
            : study
              ? "Upload a PDF"
              : "Drop your study material here"}
        </h3>
        <p>
          {study
            ? "Drop your PDF here or choose a file · Up to 25 MB"
            : "PDF, PPTX, PNG or JPEG · up to 25 MB"}
        </p>
        {!study && (
          <small>
            For best results, upload shorter documents (30 pages or fewer) or
            split large textbooks by chapter.
          </small>
        )}
        <input
          aria-label="Choose material"
          type="file"
          accept={study ? ".pdf,application/pdf" : ".pdf,.pptx,.png,.jpg,.jpeg"}
          onChange={(e) => F(e.target.files[0])}
        />
        {file && <p>{Math.ceil(file.size / 1024)} KB</p>}
      </div>
      <label>
        {study ? "Subject (optional)" : "Subject"}
        <input
          value={subject}
          onChange={(e) => S(e.target.value)}
          placeholder="e.g. Computer networks"
        />
      </label>
      {progress > 0 && <progress value={progress} max={100} />}
      <button disabled={!file || busy} className="primary" onClick={start}>
        Upload and analyse <ArrowRight />
      </button>
      {study && <LibraryPicker />}
    </article>
  );
}
const studyTools = [
  ["tutor", "AI tutor", "Ask a question about your notes."],
  ["quiz", "Quiz", "Test what you remember."],
  ["diagram", "Diagrams", "Explore a diagram step by step."],
  ["glossary", "Glossary", "Look up terms and practise definitions."],
  ["videos", "Videos", "Watch a lesson on your topic."],
  ["revision", "Revision", "Review topics that are due."],
];

function TopicCoverage() {
  const { d } = useApp();
  const assessed = new Set(d.mastery.map((item) => item.topic));
  const count = d.concepts.filter((topic) => assessed.has(topic.id)).length;
  const total = d.concepts.length;
  return (
    <section className="resume-progress" aria-label="Study progress">
      <div className="row spread">
        <strong id="coverage-label">Topics assessed</strong>
        <b>
          {count} of {total}
        </b>
      </div>
      <progress aria-labelledby="coverage-label" value={count} max={total} />
      <div className="row spread">
        <small>
          {d.results.length
            ? "Latest score · " + d.results.at(-1).info.score + "%"
            : "No quizzes yet"}
        </small>
        <Link to="/progress">
          View progress <ArrowRight />
        </Link>
      </div>
    </section>
  );
}

function DashboardIntro() {
  const { user, d, t, go } = useApp();
  return (
    <>
      <section className="resume">
        <div>
          <h1>Continue learning</h1>
          {t ? (
            <>
              <div className="source-line">
                <FileText />
                {d.title} · Page {t.page}
              </div>
              <h2>{t.title}</h2>
              <p>{t.next}</p>
              <div className="row">
                <button className="primary" onClick={() => go("study", t)}>
                  Continue learning <ArrowRight />
                </button>
                <button className="plain" onClick={() => go("study?chat=1")}>
                  <MessagesSquare /> Personal chat
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>Welcome, {user.name.split(" ")[0]}!</h2>
              <p>
                Add your notes to start a lesson, ask questions or take a quiz.
              </p>
              <button className="primary" onClick={() => go("upload")}>
                <UploadCloud /> Upload material
              </button>
            </>
          )}
        </div>
        {t && <TopicCoverage />}
      </section>
      <section className="tool-list" aria-labelledby="tools-heading">
        <h2 id="tools-heading">Study tools</h2>
        <ul>
          {studyTools.map(([id, name, detail]) => {
            const Icon = links.find(([key]) => key === id)[2];
            return (
              <li key={id}>
                <Link to={"/" + id}>
                  <Icon />
                  <span>
                    {name}
                    <small>{detail}</small>
                  </span>
                  <ChevronRight />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

export function Home({ library }) {
  let { user, d, t, go, run, load, refresh } = useApp(),
    [q, Q] = useState(""),
    [list, L] = useState(false),
    [filter, F] = useState("All subjects"),
    [delDoc, setDelDoc] = useState(null);
  useEffect(() => {
    if (!delDoc) return;
    let onKey = (e) => e.key === "Escape" && setDelDoc(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [delDoc]);
  const hasProcessing = user.docs.some(
    (x) => x.stage && x.stage !== "Ready" && !x.stage.startsWith("Error"),
  );
  useEffect(() => {
    if (!hasProcessing) return;
    const id = setInterval(() => {
      refresh().catch(() => {});
    }, 3500);
    return () => clearInterval(id);
  }, [hasProcessing]);
  let docs = user.docs.filter(
    (x) =>
      x.title.toLowerCase().includes(q.toLowerCase()) &&
      (filter === "All subjects" ||
        filter === x.subject ||
        (filter === "Bookmarks" && x.star)),
  );
  function open(x, k) {
    run(async () => {
      await load(x.id);
      go(k);
    });
  }
  function edit(x, b) {
    run(async () => {
      await api("doc/" + x.id + "/" + (b ? "edit" : "delete"), b || {});
      await refresh(
        x.id === d?.id && !b
          ? user.docs.find((a) => a.id !== x.id)?.id || -1
          : d?.id,
      );
    });
  }
  return (
    <>
      {!library && <DashboardIntro />}
      {!user.docs.length ? (
        <Upload />
      ) : (
        <>
          <div className="row spread shelf-heading">
            <h2>{library ? "Bookshelf" : "Recent material"}</h2>
            <button
              className={library ? "primary" : "plain"}
              onClick={() => go("upload")}
            >
              <UploadCloud /> Upload material
            </button>
          </div>
          {library && (
            <div className="row">
              <input
                aria-label="Search library"
                placeholder="Search library"
                value={q}
                onChange={(e) => Q(e.target.value)}
              />
              <select
                aria-label="Filter subjects"
                value={filter}
                onChange={(e) => F(e.target.value)}
              >
                {[
                  "All subjects",
                  "Bookmarks",
                  ...new Set(user.docs.map((a) => a.subject)),
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <button onClick={() => L(!list)}>
                {list ? "Grid" : "List"} view
              </button>
            </div>
          )}
          <div
            className={
              !library ? "recent-list" : list ? "book-list" : "gridbooks"
            }
          >
            {docs.map((x) => (
              <article
                key={x.id}
                className={
                  list || !library || docs.length === 1
                    ? "document row"
                    : "document"
                }
              >
                {library && x.stage === "Ready" && (
                  <div className="cover">
                    <img
                      alt=""
                      onError={(e) => (e.target.hidden = true)}
                      src={"/api/doc/" + x.id + "/file/1"}
                    />
                  </div>
                )}
                <div>
                  <small>
                    {x.subject} · {date(x.at)}
                  </small>
                  <h3>{x.title}</h3>
                  <span
                    className={x.stage === "Ready" ? "badge ready" : "badge"}
                  >
                    {x.stage}
                  </span>
                  <div className="row">
                    <button onClick={() => open(x, "overview")}>
                      Overview
                    </button>
                    {x.stage === "Ready" && (
                      <>
                        <button onClick={() => open(x, "study")}>Study</button>
                        <button onClick={() => open(x, "quiz")}>Quiz</button>
                      </>
                    )}
                    <button
                      aria-label="Bookmark"
                      onClick={() => edit(x, { star: !x.star })}
                    >
                      <Star fill={x.star ? "currentColor" : "none"} />
                    </button>
                    <button
                      aria-label="Rename"
                      onClick={() => {
                        let title = prompt("New title", x.title);
                        if (title) edit(x, { title });
                      }}
                    >
                      <Pencil />
                    </button>
                    <button aria-label="Delete" onClick={() => setDelDoc(x)}>
                      <Trash2 />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          {!docs.length && <p>No matching materials.</p>}
        </>
      )}
      {d?.saved?.length > 0 && (
        <article>
          <h3>Saved in {d.title}</h3>
          {d.saved.map((a) => {
            const topic = d.concepts.find((c) => c.id === a.topic);
            if (a.info.kind === "short-notes") {
              return (
                <button key={a.id} onClick={() => go("revision?notes=" + a.id)}>
                  Short notes · {a.info.scope === "Document" ? "Whole document" : topic?.title}
                </button>
              );
            }
            return (
              <button
                key={a.id}
                onClick={() => go(a.info.message ? "tutor" : a.info.video ? "videos" : "study", topic)}
              >
                {a.info.message ? "Explanation" : a.info.video ? "Video" : "Page " + a.info.page}
                {" · "}{topic?.title}
              </button>
            );
          })}
        </article>
      )}
      {!library && t && (
        <article>
          <h3>Today’s study plan · {d.title}</h3>
          {user.profile["Learning goal"] && (
            <p>Your goal · {user.profile["Learning goal"]}</p>
          )}
          <Plan />
          {d.results.length > 0 && (
            <button onClick={() => go("progress")}>
              Last score · {d.results.at(-1).info.score}% →
            </button>
          )}
        </article>
      )}
      {delDoc && (
        <div className="modal-backdrop" onClick={() => setDelDoc(null)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-doc-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="delete-doc-title">Delete study material?</h3>
            <p>
              Delete "{delDoc.title}" and its history? This action cannot be
              undone.
            </p>
            <div className="modal-actions">
              <button autoFocus onClick={() => setDelDoc(null)}>
                Cancel
              </button>
              <button
                className="danger"
                onClick={() => {
                  let target = delDoc;
                  setDelDoc(null);
                  edit(target);
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
export function Plan() {
  let { d, go } = useApp();
  return d.concepts
    .map((a) => ({
      ...a,
      m: d.mastery.find((x) => x.topic === a.id)?.info,
      r: d.revision.find((x) => x.topic === a.id)?.info,
    }))
    .sort(
      (a, b) =>
        (a.r?.due || Infinity) - (b.r?.due || Infinity) ||
        (a.m?.p || 0) - (b.m?.p || 0),
    )
    .map((a) => (
      <div key={a.id} className="line">
        <button onClick={() => go("study", a)}>
          <BookOpen />
          {a.title}
        </button>{" "}
        {a.m ? percent(a.m.p) + " mastery · Review " + date(a.r.due) : "New"}
        <p>{a.next}</p>
      </div>
    ));
}
export function Overview() {
  let { d, go, user, run, act, busy } = useApp();
  return (
    <>
      <section className="welcome">
        <div>
          <small>{d.subject}</small>
          <h2>{d.title}</h2>
          <p>
            {d.pages.length} pages · {d.concepts.length} topics ·{" "}
            {d.diagrams.length} confirmed diagrams · ~
            {Math.ceil(
              d.pages.reduce((n, p) => n + p.body.split(/\s+/).length, 0) / 200,
            )}{" "}
            min
          </p>
          <div className="row">
            <button className="primary" onClick={() => go("quiz")}>
              {user.ai ? "Start diagnostic" : "Keyword practice"}
            </button>
            <button onClick={() => go("study")}>Start learning</button>
          </div>
        </div>
        {d.pages[0].visual && (
          <img
            width="150"
            alt="First page"
            src={"/api/doc/" + d.id + "/file/1"}
          />
        )}
      </section>
      {d.needs_index && (
        <article className="yellow">
          <h3>Enable Gemini search for this document</h3>
          <p>
            Keyword search is available. Indexing sends the extracted text to
            Gemini and keeps your learning history.
          </p>
          <button disabled={busy} onClick={() => run(() => act("reindex"))}>
            Index with Gemini
          </button>
        </article>
      )}
      {!user.ai && (
        <p>
          Text extraction only. Add a Gemini key for semantic analysis, vision
          and AI lessons.
        </p>
      )}
      <article>
        <h3>Chapters and topics</h3>
        {d.chapters.map((c) => (
          <details open key={c.id}>
            <summary>{c.title}</summary>
            <div className="row">
              {d.concepts
                .filter((a) => a.chapter === c.id)
                .map((a) => (
                  <button key={a.id} onClick={() => go("study", a)}>
                    p. {a.page} · {a.title}
                  </button>
                ))}
            </div>
          </details>
        ))}
        <h3>Key terms</h3>
        <div className="row">
          {d.terms.map((a) => (
            <button key={a.id} onClick={() => go("glossary")}>
              {a.word}
            </button>
          ))}
        </div>
      </article>
    </>
  );
}
