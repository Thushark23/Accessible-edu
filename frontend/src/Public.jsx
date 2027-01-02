import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CirclePlay,
  BookOpen,
  Languages,
  GraduationCap,
  Accessibility,
  Lock,
  Layers,
  Mic,
  Eye,
  EyeOff,
} from "lucide-react";
import { useApp, api, Read, modes } from "./common";
import { Bilingual, optionLabel, Choice } from "./Bilingual";
export function WorkspaceLogo() {
  return (
    <Link className="logo" to="/">
      <svg className="brand-mark" viewBox="0 0 36 32" aria-hidden="true">
        <path
          fill="currentColor"
          d="M1 5c6 0 11 2 15 6v18C12 25 7 23 1 23Zm34 0c-6 0-11 2-15 6v18c4-4 9-6 15-6Z"
        />
        <path fill="var(--brand-detail)" d="M10 1h5l3 4 3-4h5l-8 9Z" />
        <path
          fill="none"
          stroke="var(--surface)"
          strokeWidth="2.4"
          d="M1 19Q9 18 18 24Q27 18 35 19"
        />
      </svg>
      VidyaBridge AI
    </Link>
  );
}
export function PublicNav() {
  let { access } = useApp();
  return (
    <header className="wrap">
      <WorkspaceLogo />
      <nav>
        <a href="/#demo">How it works</a>
        <a href="/#practice">Exam practice</a>
      </nav>
      <div className="row">
        <button
          className="plain"
          aria-label="Accessibility settings"
          onClick={access}
        >
          <Accessibility /> <span>Accessibility</span>
        </button>
        <Link to="/signin">Sign in</Link>
        <Link className="btn" to="/signup">
          Get started <ArrowRight />
        </Link>
      </div>
    </header>
  );
}
export function Art() {
  return (
    <div className="hero-card" aria-label="Example bilingual lesson preview">
      <div className="hero-card-top">
        <span>
          <BookOpen /> Example lesson
        </span>
        <b>Computer networks</b>
      </div>
      <div className="hero-card-body">
        <div className="hero-card-icon">
          <Languages />
        </div>
        <h3>What is a router?</h3>
        <p lang="kn">
          <strong>Router</strong> ಒಂದು ಜಾಲದಿಂದ ಇನ್ನೊಂದು ಜಾಲಕ್ಕೆ ಡೇಟಾ ಪ್ಯಾಕೆಟ್‌ಗಳನ್ನು
          ಕಳುಹಿಸುತ್ತದೆ.
        </p>
        <div className="hero-card-divider" />
        <small>English definition</small>
        <p>
          A <strong>router</strong> forwards data packets between computer
          networks.
        </p>
      </div>
    </div>
  );
}
export function Landing() {
  let [i, set] = useState(0),
    [j, choose] = useState(0);
  let copy = [
    "Plants use sunlight to turn water and carbon dioxide into food. This process is called Photosynthesis. It also releases oxygen.",
    "Photosynthesis converts light energy into chemical energy stored in glucose, releasing oxygen as a by-product.",
    "ಸಸ್ಯಗಳು ಸೂರ್ಯನ ಬೆಳಕನ್ನು ಬಳಸಿ ನೀರು ಮತ್ತು ಇಂಗಾಲದ ಡೈಆಕ್ಸೈಡ್‌ನಿಂದ ಆಹಾರ ತಯಾರಿಸುತ್ತವೆ. ಈ ಪ್ರಕ್ರಿಯೆಯನ್ನು Photosynthesis ಎನ್ನುತ್ತಾರೆ. ಇದರಲ್ಲಿ ಆಮ್ಲಜನಕವೂ ಬಿಡುಗಡೆಯಾಗುತ್ತದೆ.",
  ];
  return (
    <>
      <section className="hero wrap">
        <div>
          <div className="eyebrow">
            <GraduationCap /> Personalised learning
          </div>
          <h1>
            Your textbooks,
            <br />
            <em>made simple.</em>
          </h1>
          <p>
            Turn your study material into clear explanations, personal quizzes
            and exam practice. Learn in simple English or Kannada, at your own
            pace.
          </p>
          <div className="row">
            <Link className="btn" to="/signup">
              Get started free <ArrowRight />
            </Link>
            <a className="secondary" href="#demo">
              <CirclePlay />
              See how it works
            </a>
          </div>
        </div>
        <Art />
      </section>
      <section className="lesson-demo" id="demo">
        <div className="wrap">
          <center>
            <small>Try it yourself</small>
            <h2>One concept, three ways to learn</h2>
          </center>
          <div className="pair">
            <article>
              <b>
                <BookOpen /> From the textbook
              </b>
              <p>
                Photosynthesis is the biochemical process by which
                photoautotrophs utilise radiant energy to synthesise
                carbohydrates from carbon dioxide and water, liberating oxygen.
              </p>
            </article>
            <article>
              <b>
                <Languages /> Your explanation
              </b>
              <div className="row">
                {modes.map((m, k) => (
                  <button
                    className={i === k ? "active" : ""}
                    key={m}
                    onClick={() => set(k)}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <p aria-live="polite" lang={i === 2 ? "kn" : "en"}>
                {copy[i]}
              </p>
              <Read text={copy[i]} language={i === 2 ? "kn" : "en"} />
            </article>
          </div>
        </div>
      </section>
      <section id="practice" className="wrap section">
        <h2>From understanding to exam day</h2>
        <div className="row">
          {["Find a learning gap", "Improve an answer", "Listen and learn"].map(
            (v, k) => (
              <button
                className={j === k ? "active" : ""}
                key={v}
                onClick={() => choose(k)}
              >
                {v}
              </button>
            ),
          )}
        </div>
        <article>
          {j === 0 ? (
            <>
              <b>Example learning path</b>
              <p>
                Repeated errors with photosynthesis? Check how leaves take in
                carbon dioxide first.
              </p>
              Gas exchange → Photosynthesis → Practice question
            </>
          ) : j === 1 ? (
            <>
              <b>First draft</b>
              <p>Plants use light to make food.</p>
              <b>Exam answer</b>
              <p>{copy[1]}</p>
            </>
          ) : (
            <>
              <p>
                Use the accessibility menu to change reading speed, contrast or
                type size.
              </p>
              <Read text={copy[0]} />
            </>
          )}
        </article>
      </section>
      <footer className="wrap">
        <WorkspaceLogo />
        <Link to="/signup">Start studying →</Link>
      </footer>
    </>
  );
}
export function Auth({ signup }) {
  const { refresh, nav, access } = useApp();
  const [show, toggle] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    data.email = data.email.trim();
    if (signup) data.name = data.name.trim();
    setSubmitting(true);
    setError("");
    try {
      await api("auth/" + (signup ? "signup" : "login"), data);
      const u = await refresh();
      nav(u.profile.done ? "/dashboard" : "/welcome", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="account-page">
      <header>
        <WorkspaceLogo />
        <button
          type="button"
          className="account-access"
          aria-label="Accessibility settings"
          onClick={access}
        >
          <Accessibility size={18} />
          <Bilingual en="Accessibility" />
        </button>
      </header>
      <div className="account-split">
        <section
          className="account-brand"
          aria-label="VidyaBridge AI highlights"
        >
          <div className="account-brand-inner">
            <span className="account-badge">
              <Languages size={15} />
              VidyaBridge AI
            </span>
            <h2>
              <Bilingual
                variant="hero"
                en="Understand in Kannada. Excel in English."
                kn="ಕನ್ನಡದಲ್ಲಿ ಅರ್ಥಮಾಡಿಕೊಳ್ಳಿ. ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಸಾಧಿಸಿ."
              />
            </h2>
            <p className="account-lead">
              <Bilingual
                en="Turn dense English textbooks into terminology-locked, code-mixed micro-units."
                kn="ತಾಂತ್ರಿಕ ಪದಗಳನ್ನು ಉಳಿಸಿಕೊಂಡು ಇಂಗ್ಲಿಷ್ ಪಠ್ಯವನ್ನು ಚಿಕ್ಕ ದ್ವಿಭಾಷಾ ಪಾಠಗಳಲ್ಲಿ ಕಲಿಯಿರಿ."
              />
            </p>
            <ul className="account-features">
              <li>
                <span className="account-feature-icon" aria-hidden="true">
                  <Lock size={16} />
                </span>
                <div>
                  <Bilingual
                    en={
                      <>
                        <strong>Term-Locked Explanations</strong>Core English
                        technical terms stay intact inside natural Kannada
                        intuition.
                      </>
                    }
                    kn="ಇಂಗ್ಲಿಷ್‌ನ ತಾಂತ್ರಿಕ ಪದಗಳನ್ನು ಕನ್ನಡ ವಿವರಣೆಯೊಂದಿಗೆ ಕಲಿಯಿರಿ."
                  />
                </div>
              </li>
              <li>
                <span className="account-feature-icon" aria-hidden="true">
                  <Layers size={16} />
                </span>
                <div>
                  <Bilingual
                    en={
                      <>
                        <strong>Diagram- &amp; Slide-Aware</strong>Visuals and
                        equations stay anchored beside every concept.
                      </>
                    }
                    kn="ನಿಮ್ಮ ಟಿಪ್ಪಣಿಗಳ ಜೊತೆಗೆ ಚಿತ್ರಗಳು ಮತ್ತು ಸಮೀಕರಣಗಳನ್ನು ನೋಡಿ."
                  />
                </div>
              </li>
              <li>
                <span className="account-feature-icon" aria-hidden="true">
                  <Mic size={16} />
                </span>
                <div>
                  <Bilingual
                    en={
                      <>
                        <strong>Exam Coach &amp; Voice</strong>Dictate in
                        Kannada or English and refine into exam-ready answers.
                      </>
                    }
                    kn="ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಉತ್ತರಗಳನ್ನು ಹೇಳಿ ಅಭ್ಯಾಸ ಮಾಡಿ."
                  />
                </div>
              </li>
            </ul>
            <div className="account-preview" aria-label="Example gloss preview">
              <div className="account-preview-top">
                <span className="account-term-pill">
                  <Lock size={12} /> Congestion Window (cwnd)
                </span>
                <small>TCP · Term-locked</small>
              </div>
              <p lang="kn">
                <strong>Congestion Window (cwnd)</strong> ಒಂದು ಸಮಯದಲ್ಲಿ ನೆಟ್‌ವರ್ಕ್‌ಗೆ
                ಕಳುಹಿಸಬಹುದಾದ ಡೇಟಾ ಪ್ರಮಾಣವನ್ನು ನಿಯಂತ್ರಿಸುತ್ತದೆ.
              </p>
            </div>
          </div>
        </section>
        <div className="account-form-panel">
          <form
            className="account-card"
            onSubmit={submit}
            aria-labelledby="account-heading"
          >
            <div className="account-card-head">
              <h1 id="account-heading">
                <Bilingual en={signup ? "Create your account" : "Sign in"} />
              </h1>
              <p className="account-subtext">
                {signup ? (
                  <Bilingual
                    en="Start learning in Kannada + English in under a minute."
                    kn="ಒಂದು ನಿಮಿಷದೊಳಗೆ ಕನ್ನಡ ಮತ್ತು ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಕಲಿಯಲು ಆರಂಭಿಸಿ."
                  />
                ) : (
                  <Bilingual
                    en="Welcome back—pick up where you left off."
                    kn="ಮತ್ತೆ ಸ್ವಾಗತ. ನೀವು ನಿಲ್ಲಿಸಿದಲ್ಲಿಂದ ಕಲಿಕೆ ಮುಂದುವರಿಸಿ."
                  />
                )}
              </p>
            </div>
            {signup && (
              <div className="account-field">
                <label htmlFor="account-name">
                  <Bilingual en="Full name" />
                </label>
                <input
                  id="account-name"
                  required
                  name="name"
                  autoComplete="name"
                  maxLength={90}
                />
              </div>
            )}
            <div className="account-field">
              <label htmlFor="account-email">
                <Bilingual en="Email address" />
              </label>
              <input
                id="account-email"
                required
                type="email"
                name="email"
                autoComplete="username"
                maxLength={254}
              />
            </div>
            <div className="account-field">
              <div className="password-label">
                <label htmlFor="account-password">
                  <Bilingual en="Password" />
                </label>
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={
                    show
                      ? "Hide password (ಪಾಸ್‌ವರ್ಡ್ ಮರೆಮಾಡಿ)"
                      : "Show password (ಪಾಸ್‌ವರ್ಡ್ ತೋರಿಸಿ)"
                  }
                  aria-controls="account-password"
                  onClick={() => toggle(!show)}
                >
                  {show ? <EyeOff size={15} /> : <Eye size={15} />}
                  {show ? "Hide" : "Show"}
                </button>
              </div>
              <input
                id="account-password"
                required
                type={show ? "text" : "password"}
                name="password"
                minLength={8}
                maxLength={256}
                autoComplete={signup ? "new-password" : "current-password"}
                aria-describedby={signup ? "password-hint" : undefined}
              />
              {signup && (
                <p id="password-hint">
                  <Bilingual en="Use at least 8 characters." />
                </p>
              )}
            </div>
            {error && (
              <p role="alert">
                <Bilingual en={error} />
              </p>
            )}
            <button type="submit" disabled={submitting} className="primary">
              <Bilingual
                en={
                  submitting
                    ? signup
                      ? "Creating account…"
                      : "Signing in…"
                    : signup
                      ? "Create account"
                      : "Sign in"
                }
              />
            </button>
            <p className="account-switch">
              <Bilingual
                en={
                  signup ? "Already have an account?" : "Don’t have an account?"
                }
              />
              <Link to={signup ? "/signin" : "/signup"}>
                <Bilingual en={signup ? "Sign in" : "Create an account"} />
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
export function Controls() {
  let { prefs, change } = useApp();
  return (
    <div className="stack">
      {[
        ["size", "Text size", 14, 26, 1, 16],
        ["space", "Line spacing", 1.5, 2.5, 0.1, 1.65],
        ["speed", "Reading speed", 0.5, 2, 0.1, 1],
      ].map(([k, n, min, max, step, v]) => (
        <label key={k}>
          <span className="row spread">
            <Bilingual en={n} />
            <output>{prefs[k] || v}</output>
          </span>
          <input
            type="range"
            {...{ min, max, step }}
            value={prefs[k] || v}
            onChange={(e) => change({ ...prefs, [k]: e.target.value })}
          />
        </label>
      ))}
      <label>
        <input
          type="checkbox"
          checked={!!prefs.high}
          onChange={(e) => change({ ...prefs, high: e.target.checked })}
        />{" "}
        <Bilingual en="High contrast" />
      </label>
      <label>
        <input
          type="checkbox"
          checked={!!prefs.deviceVoice}
          onChange={(e) => change({ ...prefs, deviceVoice: e.target.checked })}
        />
        <Bilingual en="Prefer my device’s voice for Read aloud" />
      </label>
      <label>
        <input
          type="checkbox"
          checked={!!prefs.reduceMotion}
          onChange={(e) => change({ ...prefs, reduceMotion: e.target.checked })}
        />
        <Bilingual en="Reduce motion" />
      </label>
      <Read
        bilingual
        text="Your reading preferences apply across the workspace."
      />
    </div>
  );
}
const pages = [
  "Education",
  "Learning preferences",
  "Accessibility",
  "Your goals",
  "Your learning profile",
];
export const fields = [
  ["name", "Education level", "Degree or course", "Semester or year"],
  [
    "Previous medium",
    "English proficiency",
    "Explanation style",
    "Interaction",
  ],
  ["Vision (optional)"],
  ["Learning goal"],
];
const options = {
  "Previous medium": ["Kannada", "English", "Other"],
  "English proficiency": ["Beginner", "Intermediate", "Advanced"],
  "Explanation style": ["Examples", "Step by step", "Visual"],
  Interaction: ["Text", "Audio"],
  "Vision (optional)": [
    "Prefer not to say",
    "No visual impairment",
    "Low vision",
    "Blind",
  ],
  "Semester or year": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, "Other"],
  "Education level": [
    "High School",
    "Diploma",
    "Undergraduate",
    "Graduate",
    "Other",
  ],
  "Degree or course": [
    "Computer Science",
    "Mathematics",
    "Physics",
    "Engineering",
    "Other",
  ],
};

export function ProfileField({ k, p, set }) {
  return (
    <label key={k}>
      <Bilingual en={k === "name" ? "Name" : k} />
      {options[k] ? (
        <>
          <Choice
            value={p[k] || ""}
            set={(value) => set({ ...p, [k]: value })}
            options={["", ...options[k]]}
          />
          {p[k] === "Other" && (
            <input
              className="other-input"
              aria-label={optionLabel("Other")}
              placeholder="Please specify"
              value={p[k + "_custom"] || ""}
              onChange={(e) => set({ ...p, [k + "_custom"]: e.target.value })}
            />
          )}
        </>
      ) : (
        <input
          maxLength={k === "name" ? 90 : undefined}
          required={k === "name"}
          value={p[k] || ""}
          onChange={(e) => set({ ...p, [k]: e.target.value })}
        />
      )}
    </label>
  );
}
export function Profile({ wizard = false }) {
  let { user, nav, prefs, refresh, run } = useApp(),
    [i, step] = useState(0),
    [p, set] = useState({ name: user.name, ...user.profile });
  return (
    <div className="split">
      <div className="poster">
        <Art />
        {wizard && <progress max="5" value={i + 1} />}
      </div>
      <div className="stack">
        {wizard && (
          <small>
            <Bilingual
              en={"Step " + (i + 1) + " of 5"}
              kn={"ಹಂತ " + (i + 1) + " / 5"}
            />
          </small>
        )}
        <h2>
          <Bilingual en={wizard ? pages[i] : "Personal details"} />
        </h2>
        {(wizard ? fields[i] || [] : fields.flat()).map((k) => (
          <ProfileField key={k} k={k} p={p} set={set} />
        ))}
        {wizard && i === 2 && <Controls />}
        {i === 4 &&
          Object.entries(p)
            .filter(([k]) => k !== "done" && !k.endsWith("_custom"))
            .map(([k, v]) => (
              <p key={k}>
                <Bilingual en={k === "name" ? "Name" : k} /> ·{" "}
                <span
                  style={
                    k === "name" ? { textTransform: "capitalize" } : undefined
                  }
                >
                  {v === "Other" && p[k + "_custom"] ? (
                    p[k + "_custom"]
                  ) : options[k] ? (
                    <Bilingual en={v} />
                  ) : (
                    v
                  )}
                </span>
              </p>
            ))}
        <div className="row">
          {i > 0 && (
            <button onClick={() => step(i - 1)}>
              <Bilingual en="Back" />
            </button>
          )}
          {wizard && i < 4 ? (
            <button className="primary" onClick={() => step(i + 1)}>
              <Bilingual en="Continue" /> <ArrowRight />
            </button>
          ) : (
            <button
              className="primary"
              onClick={() =>
                run(async () => {
                  await api("profile", {
                    profile: { ...p, done: true },
                    name: p.name,
                    access: prefs,
                  });
                  await refresh();
                  nav("/dashboard");
                })
              }
            >
              <Bilingual en="Save and continue" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
