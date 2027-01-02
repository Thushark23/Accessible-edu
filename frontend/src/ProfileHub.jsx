import React, { useEffect, useState } from "react";
import { Link, useBlocker, useSearchParams } from "react-router-dom";
import { api, date, MaterialSelect, modes, useApp } from "./common";
import { Controls, fields, ProfileField } from "./Public";
import { Bilingual, Choice } from "./Bilingual";
import { Progress, progressSummary } from "./Progress";

const tabs = {
  overview: "Overview",
  details: "Personal details",
  progress: "Progress",
  accessibility: "Accessibility",
  settings: "Settings",
};
const toTab = (id) => "/profile?tab=" + id;

function valueOf(p, key) {
  return p[key] === "Other" ? p[key + "_custom"] : p[key];
}
function userFields(user) {
  return { ...user.profile, name: user.name };
}

function Empty() {
  const { go } = useApp();
  return (
    <section>
      <p>
        <Bilingual
          en="Add study material to start tracking your progress."
          kn="ಪ್ರಗತಿಯನ್ನು ನೋಡಲು ಪಠ್ಯ ಸಾಮಗ್ರಿ ಸೇರಿಸಿ."
        />
      </p>
      <button className="primary" onClick={() => go("upload")}>
        <Bilingual en="Upload material" />
      </button>
    </section>
  );
}

function activity(d) {
  const items = [
    ...d.events
      .filter((e) => e.info.action === "study")
      .map((e) => ({ ...e, label: "Studied" })),
    ...d.results.map((e) => ({
      ...e,
      label: "Assessment · " + e.info.score + "%",
    })),
    ...d.messages.map((e) => ({ ...e, label: "Tutor" })),
    ...d.saved
      .filter((e) => e.info.kind === "short-notes")
      .map((e) => ({ ...e, label: "Short notes" })),
  ].sort((a, b) => b.at - a.at);
  const days = new Set(items.map((e) => new Date(e.at * 1000).toDateString()));
  const today = new Date();
  let streak = 0;
  while (days.has(today.toDateString())) {
    streak++;
    today.setDate(today.getDate() - 1);
  }
  return { items, streak };
}

function Overview() {
  const { d, t, go } = useApp();
  if (!t) return <Empty />;
  const { average, topics } = progressSummary(d);
  const { items, streak } = activity(d);
  const assessed = topics.filter((x) => x.state).length;
  return (
    <>
      <div className="hub-row">
        <h2>
          <Bilingual en="Learning overview" />
        </h2>
        <MaterialSelect bilingual />
      </div>
      <div className="hub-stats">
        {[
          ["Study streak", streak + " " + (streak === 1 ? "day" : "days")],
          ["Topics assessed", assessed + "/" + topics.length],
          ["Assessment average", average],
        ].map(([key, value]) => (
          <div key={key}>
            <Bilingual en={key} />
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="hub-row">
        <span>
          {t.title} · Page {t.page}
        </span>
        <button className="primary" onClick={() => go("study", t)}>
          <Bilingual en="Continue learning" />
        </button>
      </div>
      <h3>
        <Bilingual en="Recent activity" />
      </h3>
      {items.length ? (
        <ol className="hub-history">
          {items.slice(0, 5).map((e, i) => (
            <li key={i}>
              <span>
                {e.label} · {d.concepts.find((a) => a.id === e.topic)?.title}
              </span>
              <small>{date(e.at)}</small>
            </li>
          ))}
        </ol>
      ) : (
        <p>
          <Bilingual
            en="Open a lesson or take an assessment to see your activity."
            kn="ಚಟುವಟಿಕೆ ನೋಡಲು ಪಾಠ ತೆರೆಯಿರಿ ಅಥವಾ ಪರೀಕ್ಷೆ ತೆಗೆದುಕೊಳ್ಳಿ."
          />
        </p>
      )}
    </>
  );
}

function Details() {
  const { user, refresh } = useApp();
  const [p, set] = useState(() => userFields(user));
  const [message, report] = useState("");
  const [error, fail] = useState("");
  const [pending, setPending] = useState(false);
  const dirty = JSON.stringify(p) !== JSON.stringify(userFields(user));
  useEffect(() => {
    if (!dirty) return;
    function warn(e) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const blocker = useBlocker(
    ({ nextLocation }) =>
      dirty &&
      (nextLocation.pathname !== "/profile" ||
        new URLSearchParams(nextLocation.search).get("tab") !== "details"),
  );
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (
      window.confirm("Discard unsaved changes?\nಉಳಿಸದ ಬದಲಾವಣೆಗಳನ್ನು ರದ್ದುಮಾಡುವುದೇ?")
    )
      blocker.proceed();
    else blocker.reset();
  }, [blocker]);

  async function save(event) {
    event.preventDefault();
    setPending(true);
    fail("");
    report("");
    try {
      const profile = { ...p, name: p.name.trim() };
      await api("profile", { profile, name: profile.name });
      const updated = await refresh();
      set(userFields(updated));
      report("Profile saved.");
    } catch (e) {
      fail(e.message);
    } finally {
      setPending(false);
    }
  }
  const groups = [
    ["About you", ["name", ...fields[3], ...fields[2]]],
    ["Education", fields[0].slice(1)],
    ["Language", fields[1]],
  ];
  return (
    <form
      className="hub-form"
      onSubmit={save}
      onChange={() => {
        report("");
        fail("");
      }}
    >
      {groups.map(([title, keys]) => (
        <fieldset key={title} disabled={pending}>
          <legend>
            <Bilingual en={title} />
          </legend>
          <div>
            {keys.map((k) => (
              <ProfileField key={k} k={k} p={p} set={set} />
            ))}
          </div>
        </fieldset>
      ))}
      <div className="row">
        <button
          className="primary"
          disabled={pending || !dirty || !p.name.trim()}
        >
          <Bilingual en="Save" />
        </button>
        <span role="status">
          <Bilingual en={dirty ? "Unsaved changes" : message} />
        </span>
      </div>
      {error && (
        <p role="alert">
          <Bilingual en={error} />
        </p>
      )}
    </form>
  );
}

function SavePreferences() {
  const { prefs, refresh } = useApp();
  const [state, report] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => report(""), [prefs]);
  async function save() {
    setSaving(true);
    try {
      await api("profile", { access: prefs });
      await refresh();
      report("Preferences saved.");
    } catch (e) {
      report(e.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="row">
      <button disabled={saving} className="primary" onClick={save}>
        <Bilingual en="Save preferences" />
      </button>
      <span role="status">
        <Bilingual en={state} />
      </span>
    </div>
  );
}

export function Preferences() {
  return (
    <article className="hub-preferences">
      <Controls />
      <SavePreferences />
    </article>
  );
}
export function Settings() {
  const { user, d, mode, M, prefs, change, requestClear, requestLogout } =
    useApp();
  return (
    <article className="hub-preferences">
      <label>
        <Bilingual en="Study language" />
        <Choice
          value={prefs.language || mode}
          options={modes}
          set={(language) => {
            M(language);
            change({ ...prefs, language });
          }}
        />
      </label>
      <SavePreferences />
      <h2>
        <Bilingual en="Learning memory" />
      </h2>
      {d && (
        <>
          <MaterialSelect bilingual />
          <p>
            <Bilingual
              en="Clear conversation history, results, vocabulary and activity for the selected material. Personal chat is separate. Use Clear chat in Study space to erase it across all materials."
              kn="ಆಯ್ದ ಪಠ್ಯದ ಸಂಭಾಷಣೆ, ಫಲಿತಾಂಶ, ಪದಕೋಶ ಮತ್ತು ಚಟುವಟಿಕೆಗಳನ್ನು ಅಳಿಸಿ. ವೈಯಕ್ತಿಕ ಚಾಟ್ ಅಳಿಸಲು ಅಧ್ಯಯನ ಸ್ಥಳದಲ್ಲಿ Clear chat ಬಳಸಿ."
            />
          </p>
          <button onClick={requestClear}>
            <Bilingual en="Clear learning history" />
          </button>
        </>
      )}
      <div className="hub-row">
        <span>{user.email}</span>
        <button onClick={requestLogout}>
          <Bilingual en="Sign out" />
        </button>
      </div>
    </article>
  );
}

export function ProfileHub() {
  const { user, t } = useApp();
  const [params] = useSearchParams();
  const tab = Object.hasOwn(tabs, params.get("tab"))
    ? params.get("tab")
    : "overview";
  const p = userFields(user);
  const keys = fields.flat().filter((key) => key !== "Vision (optional)");
  const filled = keys.filter((key) =>
    String(valueOf(p, key) || "").trim(),
  ).length;
  const segments =
    Intl.Segmenter && new Intl.Segmenter("kn", { granularity: "grapheme" });
  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) =>
      segments
        ? Array.from(segments.segment(word))[0]?.segment
        : Array.from(word)[0],
    )
    .join("")
    .toUpperCase();
  useEffect(() => {
    const active = document.querySelector('.hub-tabs [aria-current="page"]');
    if (active)
      active.parentElement.scrollLeft = Math.max(
        0,
        active.offsetLeft +
          active.offsetWidth +
          12 -
          active.parentElement.clientWidth,
      );
  }, [tab]);
  const course = valueOf(p, "Degree or course");
  const semester = valueOf(p, "Semester or year");
  return (
    <section className="profile-hub">
      <header className="hub-header">
        <div className="hub-avatar" aria-hidden="true">
          {initials}
        </div>
        <div>
          <h1>{user.name}</h1>
          <p>{user.email}</p>
          {(course || semester) && (
            <p>
              {[course, semester && "Semester or year " + semester]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>
        <div className="hub-completion">
          <div className="row spread">
            <Bilingual en="Profile completion" />
            <b>{Math.round((100 * filled) / keys.length)}%</b>
          </div>
          <progress
            aria-label="Profile completion"
            max={keys.length}
            value={filled}
          />
        </div>
        <Link className="btn" to={toTab("details")}>
          <Bilingual en="Edit profile" />
        </Link>
      </header>
      <nav className="hub-tabs" aria-label="Profile sections">
        {Object.entries(tabs).map(([id, label]) => (
          <Link
            key={id}
            aria-current={tab === id ? "page" : undefined}
            to={toTab(id)}
          >
            <Bilingual en={label} />
          </Link>
        ))}
      </nav>
      {tab === "overview" && (
        <>
          <Overview />
          <nav className="hub-quick" aria-label="Quick links">
            {Object.entries(tabs)
              .slice(1)
              .map(([id, label]) => (
                <Link key={id} to={toTab(id)}>
                  <Bilingual en={label} />
                </Link>
              ))}
          </nav>
        </>
      )}
      {tab === "details" && <Details />}
      {tab === "progress" && (t ? <Progress /> : <Empty />)}
      {tab === "accessibility" && <Preferences />}
      {tab === "settings" && <Settings />}
    </section>
  );
}
