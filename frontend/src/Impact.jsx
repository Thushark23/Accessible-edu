import React, { useState } from "react";
import { Read, Source, useApp, date } from "./common";

function count(rows) {
  return rows.filter((row) => row.ok).length;
}

export function reviewFromResult(attempt, mode, error) {
  const topics = new Map();
  for (const row of attempt.info.rows) {
    const { topic, page, title } = row;
    const card = topics.get(topic) || {
      topic,
      page,
      title,
      missed: 0,
      total: 0,
      notes: [],
    };
    card.total++;
    if (!row.ok) card.missed++;
    card.mastery = Math.round(100 * row.p);
    topics.set(topic, card);
  }
  const review = [...topics.values()].sort(
    (a, b) => Number(!a.missed) - Number(!b.missed) || a.mastery - b.mastery,
  );
  return { baseline: attempt.id, mode, error, items: [], review };
}

export function Review({ quiz, index, move, begin, leave, retry }) {
  const { d, busy } = useApp();
  const topic = quiz.review[index];
  const kn = quiz.mode === "Kannada";
  const baseline = d.results.find((r) => r.id === quiz.baseline);
  const rows = baseline.info.rows.filter((r) => r.topic === topic.topic);
  const corrections = rows.filter((r) => !r.ok);
  const feedback = corrections.length ? corrections : rows;
  const notes = topic.notes.length
    ? topic.notes
    : [...new Set(feedback.map((r) => r.reason).filter(Boolean))];
  const shortPages = [
    ...new Set(quiz.review.filter((r) => r.short).map((r) => r.page)),
  ];
  const correction = (row) =>
    (kn ? "ಸರಿಯಾದ ಉತ್ತರ" : "Correct answer") + " · " + row.options[row.correct];
  const spoken = corrections.flatMap((row) => [
    row.question.replace("____", kn ? "ಖಾಲಿ ಜಾಗ" : "blank"),
    correction(row),
  ]);
  const cue = topic.missed
    ? kn
      ? "ಈ ಭಾಗವನ್ನು ಓದಿ. ನಂತರ ನೋಡದೆ ಮುಖ್ಯ ವಿಷಯವನ್ನು ನಿಮ್ಮ ಮಾತಿನಲ್ಲಿ ವಿವರಿಸಿ."
      : "Read the passage, then look away and explain the key idea in your own words."
    : kn
      ? "ಈ ವಿಷಯಕ್ಕೆ ನಿಮ್ಮದೇ ಉದಾಹರಣೆಯನ್ನು ನೀಡಿ."
      : "Try giving a different example of this idea before you move on.";
  const last = index === quiz.review.length - 1;
  return (
    <article className="paper impact-review">
      <div className="row spread">
        <small>Learning impact · Local ML tutor</small>
        {quiz.id && (
          <button disabled={busy} onClick={leave}>
            Save and exit
          </button>
        )}
      </div>
      {quiz.error && (
        <div role="alert">
          <p>
            Showing saved feedback. The follow-up couldn’t load. {quiz.error}
          </p>
          <button disabled={busy} onClick={retry}>
            Retry follow-up
          </button>
        </div>
      )}
      <p aria-live="polite">
        Topic {index + 1} of {quiz.review.length} · {topic.total - topic.missed}{" "}
        of {topic.total} correct · {topic.mastery}% estimated mastery
      </p>
      <h2>{topic.title}</h2>
      {corrections.map((missed, i) => (
        <div key={i}>
          <b>{missed.question}</b>
          <p>
            {missed.choice >= 0
              ? "Your answer · " + missed.options[missed.choice]
              : "Skipped"}
            <br />
            {correction(missed)}
          </p>
        </div>
      ))}
      <p lang={kn ? "kn" : "en"}>{cue}</p>
      <section className="note">
        <div className="row spread">
          <b>
            {topic.notes.length ? "From your notes" : "Assessment feedback"}
          </b>
          <Source n={topic.page} />
        </div>
        {notes.map((text) => (
          <p key={text} lang={/[ಅ-೯]/.test(text) ? "kn" : "en"}>
            {text}
          </p>
        ))}
        <Read text={[...spoken, cue, ...notes].join("\n\n")} />
      </section>
      <div className="row spread">
        <button disabled={!index} onClick={() => move(index - 1)}>
          Previous topic
        </button>
        {!quiz.id && <button onClick={leave}>Back to results</button>}
        {last && quiz.id ? (
          <button className="primary" onClick={begin}>
            Test my improvement
          </button>
        ) : (
          !last && (
            <button className="primary" onClick={() => move(index + 1)}>
              Next topic
            </button>
          )
        )}
      </div>
      {quiz.id && (
        <small>
          The untimed follow-up has {quiz.items.length} new{" "}
          {quiz.items.length === 1 ? "question" : "questions"} on the same
          topics. Source text stays in its original language.
        </small>
      )}
      {shortPages.length > 0 && (
        <small>
          There isn’t enough text on{" "}
          {shortPages.length === 1 ? "page" : "pages"} {shortPages.join(", ")}{" "}
          for a full set of new questions. Try a shorter assessment or choose a
          topic with more text to compare scores.
        </small>
      )}
    </article>
  );
}

export function ImpactReport({ before, after, compact = false }) {
  const topics = new Map();
  for (const [side, attempt] of [
    ["before", before],
    ["after", after],
  ]) {
    for (const row of attempt.info.rows) {
      if (!topics.has(row.topic))
        topics.set(row.topic, { title: row.title, before: [], after: [] });
      topics.get(row.topic)[side].push(row);
    }
  }
  const change = after.info.score - before.info.score;
  const delta =
    change === 0
      ? "No score change"
      : (change > 0 ? "+" : "") +
        change +
        " percentage " +
        (Math.abs(change) === 1 ? "point" : "points");
  const summary =
    "Before review, " +
    before.info.score +
    " percent. After review, " +
    after.info.score +
    " percent. " +
    delta +
    ".";
  const next = after.info.rows
    .filter((row) => !row.ok)
    .sort((a, b) => a.p - b.p)[0];
  return (
    <section className="impact-report" aria-label="Learning impact comparison">
      <div className="row spread">
        <h3>Learning impact</h3>
        <strong>{delta}</strong>
      </div>
      {[before, after].map(({ id, info }, i) => (
        <div key={id} className="impact-score">
          <div className="row spread">
            <span>{i ? "After review" : "Before review"}</span>
            <b>
              {count(info.rows)}/{info.rows.length} · {info.score}%
            </b>
          </div>
          <progress aria-hidden="true" value={info.score} max="100" />
        </div>
      ))}
      {before.info.impact?.diagnostic && (
        <small>
          The first test was a diagnostic. The local follow-up measures keyword
          recall, so difficulty may differ.
        </small>
      )}
      <details open={!compact}>
        <summary>Correct answers by topic</summary>
        <table>
          <thead>
            <tr>
              <th>Topic</th>
              <th>Before</th>
              <th>After</th>
            </tr>
          </thead>
          <tbody>
            {[...topics].map(([id, topic]) => (
              <tr key={id}>
                <th scope="row">{topic.title}</th>
                <td>
                  {count(topic.before)}/{topic.before.length}
                </td>
                <td>
                  {count(topic.after)}/{topic.after.length}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <div className="row spread">
        <span>
          {next
            ? "Review next · " + next.title
            : "All follow-up questions answered correctly."}
        </span>
        <Read text={summary} />
      </div>
    </section>
  );
}

export function ImpactHistory() {
  const { d, go } = useApp();
  const [selection, select] = useState();
  const results = new Map(d.results.map((r) => [r.id, r]));
  const pairs = d.results
    .filter((r) => results.has(r.info.impact_from))
    .reverse();
  const after = pairs.find((r) => r.id === selection) || pairs[0];
  const pending = d.results.findLast(
    (r) => r.info.impact && !r.info.impact.after,
  );
  if (!after && !pending) return null;
  return (
    <article className="impact-history">
      {pending && (
        <button onClick={() => go("quiz?result=" + pending.id)}>
          Resume learning impact · {date(pending.at)}
        </button>
      )}
      {after && (
        <>
          <div className="row spread">
            <label>
              Completed comparisons
              <select
                value={after.id}
                onChange={(e) => select(+e.target.value)}
              >
                {pairs.map((item) => (
                  <option key={item.id} value={item.id}>
                    {date(item.at)} · {item.info.before_score}% →{" "}
                    {item.info.score}% · #{item.id}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => go("quiz?result=" + after.id)}>
              Review answers
            </button>
          </div>
          <ImpactReport
            before={results.get(after.info.impact_from)}
            after={after}
            compact
          />
        </>
      )}
    </article>
  );
}
