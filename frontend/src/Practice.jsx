import React, { useState, useEffect, useRef } from "react";
import {
  useApp,
  api,
  Read,
  ProgressRing,
  Source,
  Select,
  MaterialSelect,
  MicButton,
  date,
  modes,
  percent,
} from "./common";
import { Topics } from "./Study";
import { Plan } from "./Library";
import { ImpactReport, Review, reviewFromResult } from "./Impact";
import { ShortNotes } from "./ShortNotes";
function Timer({ minutes, done }) {
  let [s, S] = useState(minutes * 60);
  useEffect(() => {
    if (s === 0) {
      done();
      return;
    }
    let h = setTimeout(() => S(s - 1), 1000);
    return () => clearTimeout(h);
  }, [s]);
  return (
    <b>
      {Math.floor(s / 60)}m {s % 60}s left
    </b>
  );
}
export function Assessment() {
  let { d, user, t, go, run, act, mode, M, busy } = useApp(),
    [config, C] = useState({
      scope: new URLSearchParams(location.search).has("topic")
        ? "Topic"
        : "Document",
      count: 3,
      difficulty: "Adaptive",
      minutes: 0,
      kind: "Concept",
    }),
    [quiz, Q] = useState(),
    [answers, A] = useState({}),
    [i, I] = useState(0),
    [flags, F] = useState({}),
    [confirming, CF] = useState(false),
    [reviewing, setReviewing] = useState(false),
    [result, R] = useState(() => {
      const id = Number(new URLSearchParams(location.search).get("result"));
      return d.results.find((r) => r.id === id);
    });
  const pending = d.results.findLast(
    (r) => r.info.impact && !r.info.impact.after,
  );
  const saves = useRef(Promise.resolve());
  const [saveError, setSaveError] = useState(false);

  // Queue saves so a slower earlier answer cannot overwrite a later one.
  useEffect(() => {
    if (!quiz?.baseline || !quiz.id) return;
    const draft = { id: quiz.id, index: i, answers, flags, review: reviewing };
    saves.current = saves.current
      .catch(() => {})
      .then(() => api("doc/" + d.id + "/impact-save", draft));
    saves.current.then(
      () => setSaveError(false),
      () => setSaveError(true),
    );
  }, [quiz, i, answers, flags, reviewing, d.id]);

  function openReview(baseline) {
    run(async () => {
      let x;
      try {
        x = await act("impact", { baseline });
        if (!x?.review?.length || !Array.isArray(x.items)) {
          throw Error("Restart the study app to load the latest local tutor.");
        }
      } catch (error) {
        // Even if the service is offline, the graded answers are already
        // available on this device. Keep the original attempt intact.
        const attempt = d.results.find((r) => r.id === baseline);
        if (!attempt) throw error;
        x = reviewFromResult(attempt, mode, error.message);
      }
      Q(x);
      A(x.draft?.answers || {});
      I(x.draft?.index || 0);
      F(x.draft?.flags || {});
      setReviewing(x.draft?.review ?? true);
      setSaveError(false);
      CF(false);
      R(null);
      window.scrollTo(0, 0);
    });
  }
  function leave() {
    if (!quiz.id) {
      R(d.results.find((r) => r.id === quiz.baseline));
      Q(null);
      setReviewing(false);
      window.scrollTo(0, 0);
      return;
    }
    run(async () => {
      await saves.current.catch(() =>
        act(
          "impact-save",
          {
            id: quiz.id,
            index: i,
            answers,
            flags,
            review: reviewing,
          },
          false,
        ),
      );
      Q(null);
      setReviewing(false);
      window.scrollTo(0, 0);
    });
  }
  function start(topic, kind, language, local = false) {
    if (busy) return;
    run(async () => {
      let x = await act(
        "quiz",
        {
          ...config,
          local: local || !user.ai,
          mode,
          ...(kind
            ? {
                kind,
                mode: language,
                count: 1,
                reference: result.info.rows.find((a) => !a.ok).question,
              }
            : {}),
          ...(topic ? { topic, scope: "Topic" } : {}),
        },
        false,
      );
      if (!x?.items?.length) {
        throw Error("No questions available. Try another topic or document.");
      }
      Q(x);
      setReviewing(false);
      A({});
      I(0);
      F({});
      CF(false);
      R(null);
      window.scrollTo(0, 0);
    });
  }
  function submit() {
    CF(false);
    run(async () => {
      if (quiz.baseline) await saves.current.catch(() => {});
      let x = await act("submit", { id: quiz.id, answers });
      R(x);
      Q(null);
      window.scrollTo(0, 0);
    });
  }
  if (result) {
    let { score, rows } = result.info,
      before = result.info.impact_from
        ? d.results.find((r) => r.id === result.info.impact_from)
        : result,
      after = result.info.impact_from
        ? result
        : d.results.find((r) => r.id === result.info.impact?.after),
      miss = rows.find((x) => !x.ok);
    return (
      <>
        <section className="welcome">
          <div>
            <small>
              {result.info.impact_from ? "Follow-up results" : "Your results"}
            </small>
            <h2>
              {score}% · {rows.filter((x) => x.ok).length} of {rows.length}{" "}
              correct
            </h2>
            <div className="row">
              <Read text={"Score " + score + " percent"} />
              <button onClick={() => R(null)}>New assessment</button>
            </div>
          </div>
          <div className="ring">
            <ProgressRing value={score} />
            <b>{score}%</b>
          </div>
        </section>
        {before && after ? (
          <ImpactReport before={before} after={after} />
        ) : (
          <section className="impact-start" aria-label="Learning impact">
            <div>
              <h3>Learning impact</h3>
              <p>
                Use this score as your starting point. Review your notes with
                the local ML tutor, then answer {rows.length} new{" "}
                {rows.length === 1 ? "question" : "questions"} on the same
                topics.
              </p>
            </div>
            <button
              className="primary"
              disabled={busy}
              onClick={() => openReview(result.id)}
            >
              {busy
                ? "Preparing…"
                : result.info.impact
                  ? "Resume learning impact"
                  : "Review with local tutor"}
            </button>
          </section>
        )}
        {user.ai && miss && !after && !result.info.local && (
          <article className="yellow">
            <h3>What made this difficult?</h3>
            <p>
              Try the same idea in another form. One mistake alone does not
              establish a gap.
            </p>
            <div className="row">
              {[
                "Simpler equivalent",
                "Kannada",
                "Different example",
                "Prerequisite",
              ].map((k) => (
                <button
                  key={k}
                  onClick={() =>
                    start(
                      miss.topic,
                      k === "Kannada" ? "Equivalent" : k,
                      k === "Kannada" ? k : "Simple English",
                    )
                  }
                >
                  {k}
                </button>
              ))}
            </div>
          </article>
        )}
        <div className="row">
          {miss && (
            <button
              onClick={() => start(miss.topic, null, null, !!result.info.local)}
            >
              Retry missed topic
            </button>
          )}
          <button
            onClick={() =>
              go(
                "study",
                d.concepts.find((a) => a.id === (miss || rows[0]).topic),
              )
            }
          >
            Start learning path
          </button>
          <button onClick={() => go("progress")}>View progress</button>
        </div>
        {rows.map((x, k) => (
          <article key={k}>
            <small>
              {x.ok ? "✓ Correct" : "Needs practice"} · {x.title}
            </small>
            <h3>{x.question}</h3>
            <p>Your answer · {x.options[x.choice] || "Skipped"}</p>
            <p>Correct · {x.options[x.correct]}</p>
            <p>{x.reason}</p>
            <Source n={x.page} /> · {percent(x.p)} estimated mastery
          </article>
        ))}
        <Plan />
      </>
    );
  }
  if (quiz && reviewing) {
    return (
      <>
        {saveError && (
          <p role="alert">
            Couldn’t save your place. Use Save and exit to retry.
          </p>
        )}
        <Review
          quiz={quiz}
          index={i}
          move={I}
          leave={leave}
          retry={() => openReview(quiz.baseline)}
          begin={() => {
            I(0);
            setReviewing(false);
            window.scrollTo(0, 0);
          }}
        />
      </>
    );
  }
  if (quiz) {
    let a = quiz.items[i],
      count = quiz.items.length;
    return (
      <article className="paper">
        {quiz.baseline && (
          <div className="row spread">
            <strong>Learning impact · Local follow-up</strong>
            <button disabled={busy} onClick={leave}>
              Save and exit
            </button>
            {saveError && (
              <p role="alert">
                Couldn’t save answers. Use Save and exit to retry.
              </p>
            )}
          </div>
        )}
        {quiz.notice && (
          <p className="note" role="status">
            {quiz.notice}
          </p>
        )}
        <div className="row spread">
          <small>
            Question {i + 1} of {count}
          </small>
          {!quiz.baseline && +config.minutes > 0 && (
            <Timer minutes={+config.minutes} done={submit} />
          )}
        </div>
        <progress value={Object.keys(answers).length} max={count} />
        <div className="row">
          {quiz.items.map((x, k) => (
            <button
              className={i === k ? "active" : ""}
              key={k}
              onClick={() => I(k)}
            >
              {k + 1}
              {flags[k] ? " ⚑" : answers[x.id] != null ? " ✓" : ""}
            </button>
          ))}
        </div>
        <h3>{a.question}</h3>
        <div className="row">
          <Read
            text={[
              a.question.replace(
                "____",
                quiz.mode === "Kannada" ? "ಖಾಲಿ ಜಾಗ" : "blank",
              ),
              ...a.options,
            ].join(". ")}
          />
          <Source n={a.page} />
        </div>
        {a.options.map((o, k) => (
          <button
            key={k}
            className={"option " + (answers[a.id] === k ? "active" : "")}
            aria-pressed={answers[a.id] === k}
            onClick={() => A({ ...answers, [a.id]: k })}
          >
            {"ABCD"[k]}. {o}
          </button>
        ))}
        <div className="row">
          <button disabled={!i} onClick={() => I(i - 1)}>
            Previous
          </button>
          <button onClick={() => F({ ...flags, [i]: !flags[i] })}>
            {flags[i] ? "Unmark" : "Mark for review"}
          </button>
          {i < count - 1 && (
            <button onClick={() => I(i + 1)}>Next question</button>
          )}
          {confirming ? (
            <>
              <span role="alert">
                {count - Object.keys(answers).length} unanswered — submit
                anyway?
              </span>
              <button disabled={busy} className="primary" onClick={submit}>
                Confirm submit
              </button>
              <button onClick={() => CF(false)}>Keep answering</button>
            </>
          ) : (
            <button
              disabled={busy}
              className="primary"
              onClick={() =>
                Object.keys(answers).length < count ? CF(true) : submit()
              }
            >
              Submit assessment
            </button>
          )}
        </div>
      </article>
    );
  }
  return (
    <>
      <div className="toolbar-card">
        <div className="toolbar-fields">
          <MaterialSelect />
          <Topics />
        </div>
      </div>
      <article className="paper">
        {pending && (
          <div className="row spread impact-resume">
            <span>
              Learning impact · {date(pending.at)} · {pending.info.score}%
              before review
            </span>
            <button disabled={busy} onClick={() => openReview(pending.id)}>
              Resume learning impact
            </button>
          </div>
        )}
        <small>{d.subject}</small>
        <h3>{user.ai ? "Diagnostic assessment" : "Keyword practice"}</h3>
        {user.ai && (
          <p>
            Choose a local assessment for keyword practice from your notes
            without Gemini. Difficulty and question type apply to diagnostics
            only.
          </p>
        )}
        {!user.ai && (
          <p>
            Fill in missing words from your notes. After submitting, review and
            measure your progress with the local ML tutor.
          </p>
        )}
        <div className="pair">
          {[
            ["scope", "Coverage", ["Document", "Chapter", "Topic"]],
            ["count", "Questions", [1, 3, 5, 10]],
            ["minutes", "Minutes (0 for untimed)", [0, 5, 10, 20]],
            ...(user.ai
              ? [
                  [
                    "difficulty",
                    "Difficulty",
                    ["Adaptive", "Easy", "Medium", "Hard"],
                  ],
                  [
                    "kind",
                    "Question type",
                    [
                      "Concept",
                      "Application",
                      "Simpler equivalent",
                      "Prerequisite",
                      "Different example",
                    ],
                  ],
                ]
              : []),
          ].map(([k, label, options]) => (
            <Select
              key={k}
              {...{ label, options }}
              value={config[k]}
              set={(v) => C({ ...config, [k]: v })}
            />
          ))}
          <Select label="Language" value={mode} set={M} options={modes} />
        </div>
        <div className="row">
          <button className="primary" disabled={busy} onClick={() => start()}>
            {busy ? "Preparing assessment…" : "Start assessment"}
          </button>
          {user.ai && (
            <button
              disabled={busy}
              onClick={() => start(null, null, null, true)}
            >
              Start local assessment
            </button>
          )}
        </div>
        {d.results.length > 0 && (
          <section className="previous-attempts">
            <h3>Previous attempts</h3>
            <div className="row">
              {d.results
                .slice()
                .reverse()
                .map((r) => (
                  <button key={r.id} onClick={() => R(r)}>
                    {date(r.at)} · {r.info.score}%
                    {r.info.impact_from
                      ? " · After"
                      : r.info.impact?.after
                        ? " · Before"
                        : r.info.impact
                          ? " · In progress"
                          : ""}
                  </button>
                ))}
            </div>
          </section>
        )}
      </article>
    </>
  );
}
export function Coach() {
  let { d, t, run, act, busy, mode, M, notify } = useApp(),
    [marks, B] = useState(5),
    [kind, K] = useState("Descriptive"),
    [a, A] = useState(""),
    [question, Q] = useState(),
    [res, R] = useState(),
    [minutes, N] = useState(0);
  let x = res?.info,
    prev = d.exams
      .filter((e) => e.info.prompt === question?.id && e.id < res?.id)
      .at(-1);
  return (
    <>
      <div className="toolbar-card">
        <div className="toolbar-fields">
          <MaterialSelect />
          <Topics />
          <Select label="Marks" value={marks} set={B} options={[2, 5, 10]} />
          <Select
            label="Question type"
            value={kind}
            set={K}
            options={["Descriptive", "Numerical", "Scenario"]}
          />
          <Select label="Language" value={mode} set={M} options={modes} />
          <Select
            label="Practice minutes"
            value={minutes}
            set={N}
            options={[0, 5, 10, 20]}
          />
        </div>
        <div className="toolbar-actions">
          <button
            disabled={busy}
            className="primary"
            onClick={() =>
              run(async () => {
                Q(await act("prompt", { marks: +marks, kind, mode }));
                A("");
                R(null);
              })
            }
          >
            Generate question
          </button>
        </div>
      </div>
      <article>
        {!question && (
          <section className="note">
            <h3>Write in your own words</h3>
            <p>
              Answer in English, Kannada or Kanglish. Upload handwriting or
              dictate a draft. Your conceptual score is separate from English
              expression.
            </p>
          </section>
        )}
        {question && (
          <>
            <h3>{question.info.question}</h3>
            {!x ? (
              <>
                {+minutes > 0 && (
                  <Timer
                    key={question.id}
                    minutes={minutes}
                    done={() => notify("Time is up. Review and submit.")}
                  />
                )}
                <textarea
                  rows="10"
                  aria-label="Your answer"
                  value={a}
                  onChange={(e) => A(e.target.value)}
                />
                <div className="row">
                  {a.trim() ? a.trim().split(/\s+/).length : 0} words
                  <MicButton set={A} kn={mode === "Kannada"} />
                  <label>
                    Handwritten answer
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        let f = new FormData();
                        f.append("file", e.target.files[0]);
                        run(async () => A((await api("read", f)).text));
                      }}
                    />
                  </label>
                  <button
                    disabled={!a.trim() || busy}
                    onClick={() =>
                      run(async () =>
                        R(
                          await act("grade", {
                            prompt: question.id,
                            answer: a,
                          }),
                        ),
                      )
                    }
                  >
                    Evaluate answer
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2>
                  Estimated {x.score}/{x.marks}
                </h2>
                {prev && (
                  <p>
                    Change since last draft ·{" "}
                    {(x.score - prev.info.score).toFixed(2)} marks
                  </p>
                )}
                {[
                  "concept",
                  "terminology",
                  "completeness",
                  "structure",
                  "english",
                  "relevance",
                ].map((k) => (
                  <div key={k}>
                    {k} · {x[k] ?? "Unassessed"}
                    {x[k] != null && <progress value={x[k]} max="100" />}
                  </div>
                ))}
                <div className="pair">
                  <article>
                    <b>Your answer</b>
                    <p>{x.answer}</p>
                    {x.incorrect_phrases.map((v) => (
                      <mark key={v}>{v} </mark>
                    ))}
                  </article>
                  <article>
                    <b>Model answer</b>
                    <p>{x.model_answer}</p>
                  </article>
                </div>
                <p>{x.strengths}</p>
                <p>Missing · {x.missing.join(", ")}</p>
                <p>{x.improvement}</p>
                <p>{x.outline}</p>
                {x.pages.map((n) => (
                  <Source key={n} n={n} />
                ))}
                <button onClick={() => R(null)}>Rewrite answer</button>
              </>
            )}
          </>
        )}
      </article>
    </>
  );
}
export function Revision() {
  let { d, t, act, run, go } = useApp(),
    m = (a) => d.mastery.find((x) => x.topic === a.id)?.info,
    topic = (id) => d.concepts.find((a) => a.id === +id);
  return (
    <>
      <div className="toolbar-card">
        <div className="toolbar-fields">
          <MaterialSelect />
        </div>
      </div>
      <ShortNotes />
      <article>
        <h3>Recall queue</h3>
        {!d.revision.length && (
          <p>Take a quiz to schedule your first review.</p>
        )}
        {[...d.revision]
          .sort((a, b) => a.info.due - b.info.due)
          .map((x) => (
            <div className="line" key={x.id}>
              <small>
                {x.info.due < Date.now() / 1000 ? "Due now" : date(x.info.due)}
              </small>
              <h3>{topic(x.topic).title}</h3>
              <p>{percent(m(topic(x.topic)).p)} estimated mastery</p>
              <button onClick={() => go("quiz", topic(x.topic))}>
                Recall check
              </button>
            </div>
          ))}
        <div className="row">
          <button onClick={() => go("quiz")}>Take assessment</button>
          <button onClick={() => go("glossary")}>Flashcards</button>
          <button
            onClick={() =>
              run(async () => {
                await act("revision", { question: t.next });
                go("tutor");
              })
            }
          >
            Ask for revision plan
          </button>
        </div>
      </article>
    </>
  );
}
