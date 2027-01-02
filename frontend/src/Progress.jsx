import React, { useRef, useState } from "react";
import { Bilingual } from "./Bilingual";
import { ImpactHistory } from "./Impact";
import {
  AreaChart,
  Area,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  BookOpen,
  ChartNoAxesCombined,
  CheckCheck,
  CirclePlay,
  History,
  ListChecks,
  Search,
  Target,
  X,
} from "lucide-react";
import {
  useApp,
  MaterialSelect,
  Read,
  ProgressRing,
  date,
  percent,
} from "./common";

function Metric({ icon: Icon, title, value, detail }) {
  return (
    <div className="metric">
      <span>
        <Icon size={18} />
        <Bilingual en={title} />
      </span>
      <strong>{value}</strong>
      <div>{detail}</div>
    </div>
  );
}

function ScoreTrend({ attempts }) {
  const [range, setRange] = useState(attempts.length > 10 ? "10" : "all");
  const history = useRef(null);
  const data = range === "all" ? attempts : attempts.slice(-Number(range));
  const { go } = useApp();
  if (!attempts.length)
    return (
      <article className="first-assessment">
        <ListChecks size={35} />
        <h3>Set your starting score</h3>
        <p>
          Take a short assessment on this material. Your score, topic accuracy
          and review dates will appear here.
        </p>
        <button className="primary" onClick={() => go("quiz")}>
          Take your first assessment <ArrowRight />
        </button>
      </article>
    );
  return (
    <article className="trend-panel">
      <div className="row spread">
        <h3>
          <Bilingual en="Score trend" />
        </h3>
        {attempts.length > 5 && (
          <select
            aria-label="Score history range"
            value={range}
            onChange={(e) => setRange(e.target.value)}
          >
            <option value="5">Last 5</option>
            {attempts.length > 10 && <option value="10">Last 10</option>}
            <option value="all">All attempts</option>
          </select>
        )}
      </div>
      <div className="score-plot">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 14, right: 18, left: 0, bottom: 2 }}
          >
            <CartesianGrid
              strokeDasharray="4 4"
              stroke="var(--border)"
              vertical={false}
            />
            <XAxis
              dataKey="number"
              tickFormatter={(v) => "#" + v}
              tickLine={false}
              axisLine={false}
              tickMargin={9}
              minTickGap={18}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickFormatter={(v) => v + "%"}
              width={58}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={{
                background: "var(--surface)",
                borderColor: "var(--border)",
              }}
              itemStyle={{ color: "var(--text)" }}
              labelFormatter={(n, rows) =>
                "Attempt " + n + " · " + (rows[0]?.payload.day || "")
              }
              formatter={(v) => [v + "%", "Score"]}
            />
            <Area
              dataKey="score"
              type="linear"
              stroke="var(--progress)"
              strokeWidth={3}
              fill="var(--progress-fill)"
              dot={
                data.length <= 20
                  ? { r: 4, fill: "var(--surface)", strokeWidth: 3 }
                  : false
              }
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="row spread trend-caption">
        {data.length === 1
          ? "Take another quiz to see a trend."
          : "By assessment attempt"}
        <button onClick={() => history.current.showModal()}>
          <History /> History
        </button>
      </div>
      <dialog ref={history} aria-label="Assessment history">
        <div className="row spread">
          <h3>Assessment history</h3>
          <button
            aria-label="Close history"
            onClick={() => history.current.close()}
          >
            <X />
          </button>
        </div>
        {attempts
          .slice()
          .reverse()
          .map((a) => (
            <div className="attempt-entry" key={a.number}>
              <div>
                <b>Attempt {a.number}</b>
                <p>
                  {a.day} · {a.correct} of {a.count} correct
                </p>
              </div>
              <strong>{a.score}%</strong>
            </div>
          ))}
      </dialog>
    </article>
  );
}

function Coverage({ topics }) {
  const { go } = useApp();
  const tested = topics.filter((x) => x.state).length;
  const due = topics.filter((x) => x.due).length;
  const total = topics.length;
  const segments = [
    ["Up to date", tested - due, "var(--progress)"],
    ["Review due", due, "var(--review)"],
    ["Not assessed", total - tested, "var(--track)"],
  ];
  return (
    <article className="coverage-panel">
      <h3>
        <Bilingual en="Topic coverage" />
      </h3>
      <div className="coverage-content">
        <div className="coverage-ring">
          <ProgressRing
            value={total > 0 ? (100 * tested) / total : 0}
            due={total > 0 ? (100 * due) / total : 0}
          />
          <div>
            <strong>
              {tested}/{total}
            </strong>
            assessed
          </div>
        </div>
        <ul>
          {segments.map(([name, value, color]) => (
            <li key={name}>
              <span style={{ background: color }} />
              {name}
              <b>{value}</b>
            </li>
          ))}
        </ul>
      </div>
      <button onClick={() => go("revision")}>
        Open revision <ArrowRight />
      </button>
    </article>
  );
}

function TopicList({ topics }) {
  const { go } = useApp();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All topics");
  const [limit, setLimit] = useState(6);
  const matches = topics.filter(
    ({ topic, state, due }) =>
      topic.title.toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === "All topics" ||
        (filter === "Review due"
          ? due
          : filter === "Assessed"
            ? !!state
            : !state)),
  );
  return (
    <article className="topic-list">
      <div className="row spread">
        <h3>
          <Bilingual en="Topic performance" />
        </h3>
        <div className="topic-filters">
          <div>
            <Search size={16} />
            <input
              aria-label="Search topics"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(6);
              }}
              placeholder="Search topics"
            />
          </div>
          <select
            aria-label="Filter topics"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setLimit(6);
            }}
          >
            {["All topics", "Review due", "Assessed", "Not assessed"].map(
              (f) => (
                <option key={f}>{f}</option>
              ),
            )}
          </select>
        </div>
      </div>
      <div className="performance-row performance-head" aria-hidden="true">
        <span>Topic</span>
        <span>Accuracy</span>
        <span>Est. mastery</span>
        <span>Next review</span>
        <span />
      </div>
      {!matches.length && <p role="status">No topics match this selection.</p>}
      {matches.slice(0, limit).map(({ topic, state, review, due }) => {
        const accuracy = state && percent((state.n - state.wrong) / state.n);
        return (
          <div className="performance-row" key={topic.id}>
            <button className="topic-name" onClick={() => go("study", topic)}>
              {topic.title}
            </button>
            <div className="accuracy">
              <span className="metric-label">Accuracy </span>
              {state ? (
                <>
                  <div>
                    <span style={{ width: accuracy }} />
                  </div>
                  {accuracy}
                </>
              ) : (
                "—"
              )}
            </div>
            <div>
              <span className="metric-label">Est. mastery </span>
              {state ? percent(state.p) : "—"}
            </div>
            <div>
              <span className="metric-label">Review </span>
              {due ? (
                <b className="due-label">Due now</b>
              ) : review ? (
                date(review.due)
              ) : (
                "Not scheduled"
              )}
            </div>
            <button
              className="topic-practice"
              aria-label={"Practise " + topic.title}
              onClick={() => go("quiz", topic)}
            >
              <CirclePlay /> Practise
            </button>
          </div>
        );
      })}
      {matches.length > limit && (
        <button className="more-topics" onClick={() => setLimit(limit + 6)}>
          Show more topics ({matches.length - limit} left)
        </button>
      )}
    </article>
  );
}

export function progressSummary(d) {
  const attempts = d.results.map(({ at, info }, i) => ({
    number: i + 1,
    day: date(at),
    score: info.score,
    baseline: info.before_score,
    count: info.rows.length,
    correct: info.rows.filter((r) => r.ok).length,
  }));
  const latest = attempts.at(-1);
  const previous = attempts.at(-2);
  const change = previous
    ? latest.score - (latest.baseline ?? previous.score)
    : 0;
  const average = latest
    ? Math.round(attempts.reduce((n, r) => n + r.score, 0) / attempts.length) +
      "%"
    : "—";
  const correct = attempts.reduce((n, r) => n + r.correct, 0);
  const total = attempts.reduce((n, r) => n + r.count, 0);
  const mastered = d.vocabulary.filter((v) => v.info.Mastered).length;
  const states = new Map(d.mastery.map((m) => [m.topic, m.info]));
  const reviews = new Map(d.revision.map((r) => [r.topic, r.info]));
  const topics = d.concepts
    .map((topic) => {
      const review = reviews.get(topic.id);
      return {
        topic,
        state: states.get(topic.id),
        review,
        due: review?.due <= Date.now() / 1000,
      };
    })
    .sort(
      (a, b) =>
        Number(b.due) - Number(a.due) ||
        (a.review?.due ?? Infinity) - (b.review?.due ?? Infinity),
    );
  return {
    attempts,
    latest,
    previous,
    change,
    average,
    correct,
    total,
    mastered,
    topics,
  };
}

export function Progress() {
  const { d, go } = useApp();
  const {
    attempts,
    latest,
    previous,
    change,
    average,
    correct,
    total,
    mastered,
    topics,
  } = progressSummary(d);
  const assessed = topics.filter(({ state }) => state?.n);
  return (
    <section className="analytics">
      <div className="analytics-header">
        <h2>
          <Bilingual en="Learning overview" />
        </h2>
        <MaterialSelect bilingual />
        {latest && (
          <button className="primary" onClick={() => go("quiz")}>
            <ListChecks /> Take assessment
          </button>
        )}
      </div>
      <article className="metrics">
        <Metric
          icon={Target}
          title="Latest score"
          value={latest ? latest.score + "%" : "—"}
          detail={
            previous
              ? change === 0
                ? latest.baseline != null
                  ? "Same as before review"
                  : "Same as last time"
                : (change > 0 ? "+" : "") +
                  change +
                  (latest.baseline != null
                    ? " pts vs before review"
                    : " pts vs previous")
              : latest?.day || "No attempts yet"
          }
        />
        <Metric
          icon={ChartNoAxesCombined}
          title="Average score"
          value={average}
          detail={
            attempts.length +
            (attempts.length === 1 ? " assessment" : " assessments")
          }
        />
        <Metric
          icon={CheckCheck}
          title="Correct answers"
          value={total ? correct + "/" + total : "—"}
          detail={
            total
              ? percent(correct / total) + " overall accuracy"
              : "Across assessments"
          }
        />
        <Metric
          icon={BookOpen}
          title="Terms mastered"
          value={mastered}
          detail={d.vocabulary.length + " terms viewed"}
        />
      </article>
      <div className="analytics-charts">
        <ScoreTrend attempts={attempts} />
        <Coverage topics={topics} />
      </div>
      <ImpactHistory />
      {assessed.length > 0 && (
        <section className="topic-insights">
          {["Strengths", "Needs practice"].map((label, i) => {
            const matches = assessed.filter(({ state }) =>
              i ? state.wrong > 0 : !state.wrong,
            );
            return (
              <div key={label}>
                <h3>
                  <Bilingual en={label} />
                </h3>
                <small>
                  {i
                    ? "Topics with missed questions"
                    : "All answers correct so far"}
                </small>
                <ul>
                  {matches.slice(0, 3).map(({ topic, state }) => (
                    <li key={topic.id}>
                      <button onClick={() => go(i ? "quiz" : "study", topic)}>
                        {topic.title} · {state.n - state.wrong}/{state.n}
                      </button>
                    </li>
                  ))}
                </ul>
                {!matches.length && <p>No matching topics yet.</p>}
              </div>
            );
          })}
        </section>
      )}
      <TopicList topics={topics} />
      <Read
        text={
          (latest
            ? "Latest score " +
              latest.score +
              " percent. Average score " +
              average +
              ". "
            : "No assessments yet. ") +
          correct +
          " of " +
          total +
          " correct. " +
          topics.filter((t) => t.due).length +
          " topics due for review."
        }
      />
    </section>
  );
}
