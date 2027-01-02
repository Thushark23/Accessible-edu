import React, { useEffect, useMemo, useState, useRef } from "react";
import { PersonalChat } from "./PersonalChat";
import { findTerms, glossaryIndex } from "./glossary";
import {
  History,
  Search,
  Workflow,
  X,
  List,
  BookOpen,
  MessagesSquare,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Maximize2,
  PanelRightOpen,
  FileText,
  GraduationCap,
} from "lucide-react";
import { ReactFlow, Background, Controls } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  useApp,
  Source,
  Read,
  MicButton,
  modes,
  Select,
  MaterialSelect,
} from "./common";
export function Topics() {
  let { d, t, go } = useApp();
  return (
    <label>
      Current topic
      <select
        value={t.id}
        onChange={(e) =>
          go(
            location.pathname.slice(1),
            d.concepts.find((x) => x.id === +e.target.value),
          )
        }
      >
        {d.concepts.map((x) => (
          <option value={x.id} key={x.id}>
            p. {x.page} · {x.title}
          </option>
        ))}
      </select>
    </label>
  );
}
function Pdf({ n }) {
  let ref = useRef(),
    { d } = useApp();
  useEffect(() => {
    let stop = false,
      task;
    async function draw() {
      let pdf = await import("pdfjs-dist"),
        worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
      pdf.GlobalWorkerOptions.workerSrc = worker.default;
      task = pdf.getDocument("/api/doc/" + d.id + "/file/0");
      let page = await (await task.promise).getPage(n);
      if (stop) return;
      let viewport = page.getViewport({
          scale: 1200 / page.getViewport({ scale: 1 }).width,
        }),
        canvas = ref.current;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext("2d"), viewport })
        .promise;
    }
    draw().catch(() => {});
    return () => {
      stop = true;
      task?.destroy();
    };
  }, [n]);
  return (
    <div className="pdf-wrap">
      <canvas aria-label={"Original page " + n} ref={ref} />
    </div>
  );
}
function TutorHistory({ history, topic, select }) {
  const dialog = useRef(null);
  return (
    <>
      <button onClick={() => dialog.current.showModal()}>
        <History /> History
      </button>
      <dialog ref={dialog} className="tutor-history" aria-label="Tutor history">
        <div className="row spread">
          <h3>History</h3>
          <button
            aria-label="Close history"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        <p>{topic.title}</p>
        {!history.length && <p>No questions yet for this topic.</p>}
        {history
          .slice()
          .reverse()
          .map(({ id, at, info }) => (
            <button
              key={id}
              onClick={() => {
                select(id);
                dialog.current.close();
              }}
            >
              {info.question}
              <span>
                {new Date(at * 1000).toLocaleString()} · {info.mode}
              </span>
            </button>
          ))}
      </dialog>
    </>
  );
}
function Contents({ tutor }) {
  const { d, t, go } = useApp();
  const dialog = useRef(null);
  const [query, setQuery] = useState("");
  const items = d.concepts.filter((item) =>
    (item.page + " " + item.title)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <button onClick={() => dialog.current.showModal()}>
        <List /> Contents
      </button>
      <dialog
        className="contents-dialog"
        aria-label="Contents"
        ref={dialog}
        onClose={() => setQuery("")}
      >
        <div className="row spread">
          <h3>Contents</h3>
          <button
            aria-label="Close contents"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        <input
          type="search"
          aria-label="Find a topic"
          placeholder="Find a topic or page"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {!items.length && <p>No matching topics.</p>}
        {items.map((item) => (
          <button
            key={item.id}
            aria-current={item.id === t.id ? "page" : undefined}
            onClick={() => {
              dialog.current.close();
              go(tutor ? "tutor" : "study", item);
            }}
          >
            <span>p. {item.page}</span>
            {item.title}
          </button>
        ))}
      </dialog>
    </>
  );
}
export function Study({ tutor = false }) {
  let { d, t, act, mode, M, run, go, busy, tutorMessage, setTutorMessage } =
      useApp(),
    [q, Q] = useState(""),
    [pdf, P] = useState(false),
    [right, R] = useState(true),
    [mobileChat, showMobileChat] = useState(
      new URLSearchParams(location.search).has("chat"),
    ),
    [personal, setPersonal] = useState(!tutor),
    [selection, S] = useState("");
  const index = d.concepts.findIndex((item) => item.id === t.id);
  const view = tutor
    ? "single"
    : !right
      ? "focused"
      : mobileChat
        ? "with-chat"
        : "with-reader";
  useEffect(() => {
    S("");
  }, [t.id]);
  let p = d.pages.find((x) => x.num === t.page),
    history = d.messages.filter((a) => a.topic === t.id),
    selected = history.find((a) => a.id === tutorMessage),
    x = selected?.info,
    terms = d.terms.filter((a) => a.page === t.page),
    ask = (question, role = "teach") =>
      run(async () => {
        await act(role, {
          question,
          visual: question.includes("diagram"),
          reply_to: selected?.id ?? null,
        });
        Q("");
      });
  const body = p.body.trim();
  const heading = body.split("\n", 1)[0].trim();
  const assessment = d.results.findLast(
    (r) => !r.info.impact_from && r.info.rows.some((row) => row.topic === t.id),
  );
  const omitTitle = heading.toLowerCase() === t.title.trim().toLowerCase();
  let parts = [omitTitle ? body.slice(heading.length).trimStart() : body];
  for (let term of terms)
    parts = parts.flatMap((x) =>
      typeof x === "string"
        ? x.split(term.word).flatMap((s, i) => (i ? [term, s] : [s]))
        : x,
    );
  return (
    <div className={"study-layout " + view}>
      <div className="study-tools">
        <div className="study-material">
          <BookOpen size={20} />
          <MaterialSelect />
        </div>
        {tutor && <Topics />}
        <Contents tutor={tutor} />
        <button
          className="focus-reading"
          onClick={() => {
            R(!right);
            showMobileChat(false);
          }}
        >
          {right ? (
            <>
              <Maximize2 /> Focus reading
            </>
          ) : (
            <>
              <PanelRightOpen /> Show chat
            </>
          )}
        </button>
        {!tutor && (
          <div
            className="study-mobile-tabs"
            role="group"
            aria-label="Study view"
          >
            <button
              aria-pressed={!mobileChat}
              onClick={() => showMobileChat(false)}
            >
              <BookOpen /> Read
            </button>
            <button
              className="jump-chat"
              aria-pressed={mobileChat}
              onClick={() => {
                R(true);
                showMobileChat(true);
              }}
            >
              <MessagesSquare /> Chat
            </button>
          </div>
        )}
      </div>
      <div className="study-panes">
        {(!tutor || !right) && (
          <article className="reader" aria-label="Reader">
            <div className="reading-tools">
              <Source n={p.num} />
              {d.pdf && (
                <button onClick={() => P(!pdf)}>
                  <FileText /> {pdf ? "Text" : "View PDF"}
                </button>
              )}
              <Read text={p.body} />
              <button
                aria-label="Bookmark"
                title="Bookmark"
                disabled={d.saved.some((a) => a.info.page === p.num)}
                onClick={() => run(() => act("save", { page: p.num }))}
              >
                <Bookmark
                  fill={
                    d.saved.some((a) => a.info.page === p.num)
                      ? "currentColor"
                      : "none"
                  }
                />
              </button>
            </div>
            <div key={t.id} className="reading-body" tabIndex={0}>
              {pdf ? (
                <Pdf n={p.num} />
              ) : (
                <>
                  <h2>{t.title}</h2>
                  <div
                    className="prose"
                    onMouseUp={() => S(window.getSelection().toString())}
                  >
                    {parts.map((x, i) =>
                      typeof x === "string" ? (
                        x
                      ) : (
                        <button
                          className="term"
                          key={i}
                          onClick={() => {
                            R(true);
                            showMobileChat(true);
                            setPersonal(false);
                            ask("Define " + x.word);
                          }}
                        >
                          {x.word.toLowerCase()}
                        </button>
                      ),
                    )}
                  </div>
                </>
              )}
              {selection && (
                <button
                  onClick={() => {
                    R(true);
                    showMobileChat(true);
                    setPersonal(false);
                    ask("Explain " + selection);
                  }}
                >
                  Explain selection
                </button>
              )}
            </div>
            <div className="topic-pager">
              <button
                disabled={index === 0}
                onClick={() =>
                  go(tutor ? "tutor" : "study", d.concepts[index - 1])
                }
              >
                <ChevronLeft /> Previous
              </button>
              <span>
                Topic {index + 1} of {d.concepts.length}
              </span>
              <button
                disabled={index + 1 === d.concepts.length}
                onClick={() =>
                  go(tutor ? "tutor" : "study", d.concepts[index + 1])
                }
              >
                Next <ChevronRight />
              </button>
            </div>
          </article>
        )}
        {(right || !tutor) && (
          <article className="chat">
            <div className="row spread study-switch">
              <div
                className="study-tabs"
                role="group"
                aria-label="Study assistant"
              >
                <button
                  aria-pressed={personal}
                  className={personal ? "active" : ""}
                  onClick={() => setPersonal(true)}
                >
                  <MessagesSquare /> Personal chat
                </button>
                <button
                  aria-pressed={!personal}
                  className={!personal ? "active" : ""}
                  onClick={() => setPersonal(false)}
                >
                  <GraduationCap /> Topic tutor
                </button>
              </div>
              {!personal && (
                <TutorHistory
                  history={history}
                  topic={t}
                  select={setTutorMessage}
                />
              )}
            </div>
            <div hidden={!personal} className="chat-slot">
              <PersonalChat />
            </div>
            <div hidden={personal} className="topic-slot">
              <h3>{t.title}</h3>
              <p>{t.next}</p>
              {assessment && !selected && (
                <button onClick={() => go("quiz?result=" + assessment.id)}>
                  {assessment.info.impact?.after ? "View learning impact" : "Review assessment"}
                </button>
              )}
              {selected && (
                <section className="message" key={selected.id}>
                  <div className="row spread">
                    <b>{x.question}</b>
                    <button
                      aria-label="Dismiss answer"
                      onClick={() => setTutorMessage(null)}
                    >
                      <X />
                    </button>
                  </div>
                  {x.local && (
                    <small>
                      {x.pages.length ? "Local answer from your notes" : "Offline glossary"}
                      {x.reason && ` · ${x.reason}`}
                    </small>
                  )}
                  <p
                    className="prose"
                    lang={x.mode === "Kannada" ? "kn" : "en"}
                  >
                    {x.explanation}
                  </p>
                  {x.note_evidence && (
                    <div className="note">
                      <b>From your notes</b>
                      <p lang={/[ಅ-೯]/.test(x.note_evidence) ? "kn" : "en"}>
                        {x.note_evidence}
                      </p>
                    </div>
                  )}
                  {x.pages.map((n) => (
                    <Source key={n} n={n} />
                  ))}
                  <div className="row">
                    <Read
                      language={x.mode === "Kannada" ? "kn" : "en"}
                      text={x.mode === "Kannada" && !/[ಅ-೯]/.test(x.note_evidence)
                        ? x.explanation
                        : [x.explanation, x.note_evidence].filter(Boolean).join("\n\n")}
                    />
                    <button
                      onClick={() =>
                        run(() => act("save", { message: selected.id }))
                      }
                    >
                      {d.saved.some((a) => a.info.message === selected.id)
                        ? "Saved"
                        : "Save"}
                    </button>
                    <button onClick={() => ask(x.question)}>Regenerate</button>
                  </div>
                  {x.follow_up && (
                    <button onClick={() => Q(x.follow_up)}>
                      {x.follow_up}
                    </button>
                  )}
                </section>
              )}
              <div className="mode-row">
                <small>Explanation mode</small>
                <div
                  className="segmented"
                  role="group"
                  aria-label="Explanation mode"
                >
                  {modes.map((m) => (
                    <button
                      type="button"
                      key={m}
                      aria-pressed={mode === m}
                      className={mode === m ? "active" : ""}
                      onClick={() => M(m)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <details className="tutor-prompts">
                <summary>Suggested questions</summary>
                <div className="chip-row">
                  {[
                    "Explain this concept",
                    "Simplify",
                    "Indian analogy",
                    "Worked example",
                    "Draw a text diagram",
                    "Mathematical explanation",
                    "Step by step",
                    "Application",
                    "Ask me a question",
                  ].map((x) => (
                    <button key={x} disabled={busy} onClick={() => ask(x)}>
                      {x}
                    </button>
                  ))}
                </div>
              </details>
              <textarea
                aria-label="Ask your tutor"
                placeholder="What would you like to understand?"
                value={q}
                onChange={(e) => Q(e.target.value)}
              />
              <div className="composer-actions">
                <div className="row">
                  <MicButton set={Q} kn={mode === "Kannada"} />
                  <button
                    className="primary"
                    disabled={!q.trim() || busy}
                    onClick={() => ask(q)}
                  >
                    Ask tutor
                  </button>
                </div>
                <div className="row">
                  <button onClick={() => go("quiz")}>Practise</button>
                  <button onClick={() => go("settings")}>
                    Memory settings
                  </button>
                </div>
              </div>
            </div>
          </article>
        )}
      </div>
    </div>
  );
}
export function Glossary() {
  let { d, go, act, run, M } = useApp(),
    [q, Q] = useState(""),
    [filter, F] = useState("All"),
    [selected, S] = useState(),
    [flipped, flip] = useState();
  const index = useMemo(() => glossaryIndex(d), [d]);
  const items = findTerms(index, q, filter);
  const a = items.find((x) => x.key === selected) || items[0];
  const heading = q.trim() ? "Search results" : filter === "All" ? "Key terms" : filter + " terms";
  function resetSelection() {
    S(undefined);
    flip(undefined);
  }
  const definition = a && flipped === a.key && (
    d.pages.find((p) => p.num === a.page)?.body.split(/[.\n]/)
      .find((line) => line.toLowerCase().includes(a.word.toLowerCase())) || "Review the original page."
  );
  let save = (x, b) => run(() => act("vocab", { term: x.id, ...b }));
  return (
    <>
      <div className="toolbar-card">
        <div className="toolbar-fields">
          <MaterialSelect />
          <label>
            Search terms
            <input
              type="search"
              aria-label="Search glossary"
              placeholder="Search all terms"
              value={q}
              onChange={(e) => {
                Q(e.target.value);
                resetSelection();
              }}
            />
          </label>
          <Select
            label="Vocabulary"
            options={["All", "Saved", "Weak", "Mastered"]}
            value={filter}
            set={(value) => {
              F(value);
              resetSelection();
            }}
          />
        </div>
      </div>
      {a ? (
        <div className="glossary-layout">
          <section aria-label={heading}>
            <div className="row spread" aria-live="polite">
              <h3>{heading}</h3>
              <small>{items.length} of {index.all.length}</small>
            </div>
            <div className="glossary-list" key={q + filter}>
              {items.map((x) => (
                <button
                  className={x === a ? "active" : ""}
                  key={x.key}
                  aria-pressed={x === a}
                  onClick={() => {
                    S(x.key);
                    flip(undefined);
                    save(x, {});
                  }}
                >
                  <span>{x.word}{x.info.Mastered ? " ✓" : ""}</span>
                  <small>p. {x.page}</small>
                </button>
              ))}
            </div>
          </section>
          <article className="glossary-card">
            <small>Flashcard</small>
            <h2>{a.word}</h2>
            <div className="row">
              <Read text={definition || a.word} />
              <button aria-pressed={!!definition} onClick={() => flip(definition ? undefined : a.key)}>
                Flip card
              </button>
              <Source n={a.page} />
            </div>
            {definition && <p>{definition}</p>}
            <div className="row">
              {["Saved", "Mastered"].map((k) => (
                <button key={k} aria-pressed={!!a.info[k]} onClick={() => save(a, { [k]: !a.info[k] })}>
                  {a.info[k] ? "✓ " : ""}
                  {k}
                </button>
              ))}
              {["English", "Kannada"].map((m) => (
                <button
                  key={m}
                  onClick={() =>
                    run(async () => {
                      let t = d.concepts.find((x) => x.page === a.page);
                      const mode = m === "Kannada" ? m : "Simple English";
                      await act("teach", {
                        topic: t.id,
                        question:
                          "Simple and formal definition, example and related ideas for " +
                          a.word,
                        mode,
                      });
                      M(mode);
                      go("tutor", t);
                    })
                  }
                >
                  {m} definition
                </button>
              ))}
              <button
                onClick={() =>
                  go(
                    "quiz",
                    d.concepts.find((x) => x.page === a.page),
                  )
                }
              >
                Practise topic
              </button>
            </div>
          </article>
        </div>
      ) : (
        <p role="status">
          {q.trim() || filter !== "All"
            ? "No matching terms. Try another word or change the vocabulary filter."
            : "No key terms found. Try searching the glossary."}
        </p>
      )}
    </>
  );
}
export function Graph({ nodes, edges, select }) {
  return (
    <div className="concept-graph">
      <ReactFlow
        fitView
        nodes={nodes.map(([id, label, color], i) => ({
          id: String(id),
          position: {
            x: (i % 3) * 230,
            y: Math.floor(i / 3) * 130 + (i % 3) * 35,
          },
          data: { label },
          style: {
            background: color || "var(--surface)",
            color: "var(--text)",
            borderColor: "var(--field)",
          },
        }))}
        edges={edges.map(([a, b, label], i) => ({
          id: String(i),
          source: String(a),
          target: String(b),
          label,
          markerEnd: { type: "arrowclosed" },
        }))}
        onNodeClick={(_, n) => select(n.id)}
      >
        <Background />
        <Controls />
      </ReactFlow>
    </div>
  );
}
// A diagram belongs to one topic, but the same page can have several titles.
function diagramPages(d) {
  const diagrams = new Map(d.diagrams.map((item) => [item.topic, item]));
  const pages = new Map();
  for (const topic of d.concepts) {
    if (!pages.has(topic.page)) pages.set(topic.page, { topic, topics: [] });
    const entry = pages.get(topic.page);
    entry.topics.push(topic);
    if (diagrams.has(topic.id)) {
      entry.diagram = diagrams.get(topic.id);
      entry.topic = topic;
    }
  }
  const previews = new Set(d.pages.filter((p) => p.visual).map((p) => p.num));
  return [...pages.values()]
    .filter(({ topic, diagram }) => diagram || previews.has(topic.page))
    .sort(
      (a, b) =>
        Number(!!b.diagram) - Number(!!a.diagram) ||
        a.topic.page - b.topic.page,
    );
}

function DiagramSearch({ pages }) {
  const { t, go } = useApp();
  const dialog = useRef(null);
  const input = useRef(null);
  const list = useRef(null);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const pageNumber = term.match(/^(?:page\s*|p\.?\s*)?(\d+)$/);
  const words = term.split(/\s+/);
  function matchesText(value) {
    const text = value.toLowerCase();
    return words.every((word) => text.includes(word));
  }
  const matches = [];
  for (const { topic, topics, diagram } of pages) {
    if (pageNumber && topic.page !== Number(pageNumber[1])) continue;
    const info = diagram?.info;
    const titles = topics.map((item) => item.title);
    const labels = info?.nodes.map((node) => node.label) || [];
    let target = topic;
    let detail = info?.description || titles.slice(1).join(" · ");
    if (term && !pageNumber) {
      const text = [...titles, ...labels, info?.description].join(" ");
      if (!matchesText(text)) continue;
      target = topics.find((item) => matchesText(item.title)) || topic;
      const component = labels.find(matchesText);
      if (component) detail = "Component · " + component;
      else if (target !== topic) detail = info?.description || topic.title;
    }
    matches.push({ topic: target, diagram, detail });
  }

  function open(topic) {
    dialog.current.close();
    if (topic.id !== t.id) go("diagram", topic);
  }
  function handleKey(event) {
    if (event.nativeEvent.isComposing) return;
    const inSearch = event.target === input.current;
    if (inSearch && event.key === "Enter" && matches.length) {
      event.preventDefault();
      open(matches[0].topic);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const items = [input.current, ...list.current.children];
      const delta = event.key === "ArrowDown" ? 1 : -1;
      const index = items.indexOf(event.target);
      items[(index + delta + items.length) % items.length].focus();
    }
  }
  return (
    <>
      <button
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current.showModal();
          input.current.focus();
          list.current.scrollTop = 0;
        }}
      >
        <Search /> Search diagrams
      </button>
      <dialog
        className="diagram-search"
        ref={dialog}
        aria-label="Search diagrams"
        onClose={() => setQuery("")}
      >
        <div className="row spread">
          <h3>Search diagrams</h3>
          <button
            aria-label="Close diagram search"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        <div onKeyDown={handleKey}>
          <input
            ref={input}
            aria-label="Search diagrams"
            placeholder="Topic, component or page"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              list.current.scrollTop = 0;
            }}
          />
          <p role="status">
            {!pages.length
              ? "No diagrams or page previews in this material."
              : !matches.length
                ? "No matches. Try a different topic, component or page number."
                : matches.length +
                  (matches.length === 1 ? " result" : " results")}
          </p>
          <div className="diagram-results" ref={list}>
            {matches.map(({ topic, diagram, detail }) => (
              <button
                key={topic.page}
                aria-current={t.page === topic.page ? "page" : undefined}
                onClick={() => open(topic)}
              >
                {diagram ? <Workflow /> : <FileText />}
                <span>
                  <small>
                    {diagram ? "Diagram" : "Page preview"} · Page {topic.page}
                    {t.page === topic.page && " · Current"}
                  </small>
                  {topic.title}
                  {detail && <small>{detail}</small>}
                </span>
              </button>
            ))}
          </div>
        </div>
      </dialog>
    </>
  );
}

export function Visual() {
  const { d, t } = useApp();
  const pages = React.useMemo(() => diagramPages(d), [d]);
  const current = pages.find(({ topic }) => topic.page === t.page);
  return (
    <>
      <div className="toolbar-card">
        <div className="toolbar-fields">
          <MaterialSelect />
          <Topics />
        </div>
        <DiagramSearch pages={pages} />
      </div>
      <DiagramView key={t.id} pic={current?.diagram} />
    </>
  );
}

function DiagramView({ pic }) {
  let { d, t, act, run, go } = useApp(),
    [i, I] = useState(0),
    [z, Z] = useState(1),
    [res, A] = useState(),
    [end, E] = useState(""),
    [q, Q] = useState("");
  let x = pic?.info,
    n = x?.nodes[i],
    names = x?.nodes.map((a) => a.label) || [],
    p = d.pages.find((a) => a.num === t.page);
  return (
    <>
      <div className="pair">
        <article>
          <div className="row">
            <Source n={t.page} />
            <button onClick={() => Z(Math.min(4, z + 0.5))}>Zoom in</button>
            <button onClick={() => Z(1)}>Reset</button>
          </div>
          <div style={{ overflow: "auto", maxHeight: 620 }}>
            {p.visual && (
              <img
                alt={x?.description || "Source page, visual unconfirmed"}
                style={{ width: z * 100 + "%", maxWidth: "none" }}
                src={"/api/doc/" + d.id + "/file/" + t.page}
              />
            )}
          </div>
        </article>
        <article>
          {x ? (
            <>
              <p>{x.description}</p>
              <Read text={x.description} />
              {x.observations.map((o, k) => (
                <p key={k}>{o}</p>
              ))}
              {n && (
                <>
                  <Graph
                    nodes={names.map((a) => [
                      a,
                      a,
                      n.label === a ? "var(--tint)" : "var(--surface)",
                    ])}
                    edges={x.edges.map((e) => [
                      e.source,
                      e.target,
                      e.relationship,
                    ])}
                    select={(a) => I(names.indexOf(a))}
                  />
                  <h3>{n.label}</h3>
                  <p>{n.detail}</p>
                  <Read text={n.detail} />
                  <button
                    onClick={() => I((i + names.length - 1) % names.length)}
                  >
                    Previous
                  </button>
                  <button onClick={() => I((i + 1) % names.length)}>
                    Next component
                  </button>
                  <Select
                    label="Destination"
                    options={names}
                    value={end || names[0]}
                    set={E}
                  />
                  {[false, true].map((remove) => (
                    <button
                      key={String(remove)}
                      onClick={() =>
                        run(async () =>
                          A(
                            await act(
                              "graph",
                              {
                                diagram: pic.id,
                                start: n.label,
                                end: end || names[0],
                                remove,
                              },
                              false,
                            ),
                          ),
                        )
                      }
                    >
                      {remove
                        ? "Simulate edge removal"
                        : "Shortest path and BFS"}
                    </button>
                  ))}
                  {res && (
                    <>
                      <p>Neighbours · {res.neighbours.join(", ")}</p>
                      <p>Path · {res.path.join(" → ") || "None"}</p>
                      {res.steps.map((a) => (
                        <p key={a.node}>
                          {a.node} · Queue [{a.queue.join(", ")}]
                        </p>
                      ))}
                    </>
                  )}
                </>
              )}
            </>
          ) : (
            <p>
              No diagram confirmed on this page. For vision analysis, use a
              clear image with Gemini enabled.
            </p>
          )}
          <input
            aria-label="Diagram question"
            placeholder="Ask about the diagram"
            value={q}
            onChange={(e) => Q(e.target.value)}
          />
          <button
            onClick={() =>
              run(async () => {
                await act("teach", {
                  question: q || "Describe the diagram if clearly visible",
                  visual: true,
                });
                go("tutor");
              })
            }
          >
            Analyse diagram
          </button>
        </article>
      </div>
    </>
  );
}
export function Videos() {
  let { d, t, run, act, mode, M } = useApp(),
    [selected, S] = useState(),
    [stamp, A] = useState(),
    [later, L] = useState(false);
  let items = d.videos
      .filter(
        (a) =>
          a.topic === t.id &&
          (!later || d.saved.some((v) => v.info.video === a.info.id)),
      )
      .reverse(),
    v = selected || items[0]?.info;
  return (
    <>
      <div className="toolbar-card">
        <div className="toolbar-fields">
          <MaterialSelect />
          <Topics />
          <Select
            label="Language"
            options={["Simple English", "Kannada"]}
            value={mode}
            set={M}
          />
        </div>
        <div className="toolbar-actions">
          <button className="primary" onClick={() => run(() => act("videos"))}>
            Find video lessons
          </button>
          <button onClick={() => L(!later)}>
            {later ? "All lessons" : "Watch later"}
          </button>
        </div>
      </div>
      {v ? (
        <article>
          <iframe
            title={v.title}
            width="100%"
            style={{ aspectRatio: "16/9", maxHeight: 450 }}
            src={
              "https://www.youtube-nocookie.com/embed/" +
              v.id +
              "?start=" +
              (stamp?.start || 0)
            }
            allowFullScreen
          />
          <h3>{v.title}</h3>
          <button onClick={() => run(() => act("save", { video: v.id }))}>
            Save for later
          </button>
          <label>
            Match your captions
            <input
              type="file"
              accept=".vtt,.srt"
              onChange={(e) => {
                let f = e.target.files[0];
                if (f)
                  run(async () =>
                    A(await act("stamp", { text: await f.text() }, false)),
                  );
              }}
            />
          </label>
          {stamp && (
            <p>
              {stamp.start}s · {stamp.text}
            </p>
          )}
        </article>
      ) : (
        <article>
          <h3>{t.title}</h3>
          <p>
            Search YouTube for lectures on this topic. Add your own captions to
            jump to a matching passage.
          </p>
        </article>
      )}
      <div className="gridbooks">
        {items.map(({ id, info: a }) => (
          <button
            key={id}
            className="stack"
            onClick={() => {
              S(a);
              A(null);
            }}
          >
            <img src={a.image} alt="" />
            {a.title} · {a.channel} · {a.duration} · {a.language}
          </button>
        ))}
      </div>
    </>
  );
}
