import React from "react";
import { ChevronDown } from "lucide-react";

// English stays the stored form value. Kannada is only used for display.
const translations = {
  Study: "ಅಧ್ಯಯನ",
  Practice: "ಅಭ್ಯಾಸ",
  You: "ನಿಮ್ಮ ವಿಭಾಗ",
  Dashboard: "ಮುಖಪುಟ",
  "My library": "ನನ್ನ ಗ್ರಂಥಾಲಯ",
  "Upload material": "ಪಠ್ಯ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ",
  "Study space": "ಅಧ್ಯಯನ ಸ್ಥಳ",
  "AI tutor": "ಕಲಿಕಾ ಸಹಾಯಕ",
  "Diagram explorer": "ಚಿತ್ರ ವಿವರಣೆ",
  "Technical glossary": "ತಾಂತ್ರಿಕ ಪದಕೋಶ",
  "Video learning": "ವೀಡಿಯೊ ಮೂಲಕ ಕಲಿಕೆ",
  Assessments: "ಮೌಲ್ಯಮಾಪನ",
  "Exam coach": "ಪರೀಕ್ಷಾ ಮಾರ್ಗದರ್ಶಿ",
  Revision: "ಮರುಓದು",
  "Progress and analytics": "ಪ್ರಗತಿ ವಿಶ್ಲೇಷಣೆ",
  "Material overview": "ಪಠ್ಯದ ಪರಿಚಯ",
  Profile: "ಪ್ರೊಫೈಲ್",
  Settings: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು",
  "Sign out": "ಲಾಗ್ ಔಟ್ ಮಾಡಿ",
  Overview: "ಒಟ್ಟುನೋಟ",
  Progress: "ಪ್ರಗತಿ",
  "Edit profile": "ವಿವರಗಳನ್ನು ಬದಲಿಸಿ",
  "Profile completion": "ಪೂರ್ಣಗೊಳಿಸಿದ ವಿವರಗಳು",
  "About you": "ನಿಮ್ಮ ಬಗ್ಗೆ",
  Language: "ಭಾಷೆ",
  "Study streak": "ಸತತ ಅಧ್ಯಯನದ ದಿನಗಳು",
  "Topics assessed": "ಮೌಲ್ಯಮಾಪನ ಮಾಡಿದ ವಿಷಯಗಳು",
  "Assessment average": "ಸರಾಸರಿ ಅಂಕಗಳು",
  "Recent activity": "ಇತ್ತೀಚಿನ ಚಟುವಟಿಕೆ",
  "Continue learning": "ಕಲಿಕೆ ಮುಂದುವರಿಸಿ",
  "Study material": "ಪಠ್ಯ ಸಾಮಗ್ರಿ",
  "Study language": "ಅಧ್ಯಯನದ ಭಾಷೆ",
  "Simple English": "ಸರಳ ಇಂಗ್ಲಿಷ್",
  "Academic English": "ಶೈಕ್ಷಣಿಕ ಇಂಗ್ಲಿಷ್",
  "Save preferences": "ಆದ್ಯತೆಗಳನ್ನು ಉಳಿಸಿ",
  "Preferences saved.": "ಆದ್ಯತೆಗಳನ್ನು ಉಳಿಸಲಾಗಿದೆ.",
  "Reduce motion": "ಚಲನೆ ಕಡಿಮೆ ಮಾಡಿ",
  "Read aloud": "ಓದಿ ಕೇಳಿಸಿ",
  "Stop reading": "ಓದುವುದನ್ನು ನಿಲ್ಲಿಸಿ",
  "Learning memory": "ಕಲಿಕೆಯ ದಾಖಲೆ",
  "Clear learning history": "ಕಲಿಕೆಯ ಇತಿಹಾಸ ಅಳಿಸಿ",
  "Sign out?": "ಲಾಗ್ ಔಟ್ ಮಾಡುವಿರಾ?",
  "Unsaved changes": "ಉಳಿಸದ ಬದಲಾವಣೆಗಳು",
  "Profile saved.": "ವಿವರಗಳನ್ನು ಉಳಿಸಲಾಗಿದೆ.",
  Save: "ಉಳಿಸಿ",
  Cancel: "ರದ್ದುಮಾಡಿ",
  "Learning overview": "ಕಲಿಕೆಯ ಒಟ್ಟುನೋಟ",
  "Score trend": "ಅಂಕಗಳ ಬದಲಾವಣೆ",
  "Topic coverage": "ವಿಷಯಗಳ ವ್ಯಾಪ್ತಿ",
  "Topic performance": "ವಿಷಯವಾರು ಸಾಧನೆ",
  "Latest score": "ಇತ್ತೀಚಿನ ಅಂಕಗಳು",
  "Average score": "ಸರಾಸರಿ ಅಂಕಗಳು",
  "Correct answers": "ಸರಿಯಾದ ಉತ್ತರಗಳು",
  "Terms mastered": "ಕರಗತವಾದ ಪದಗಳು",
  Strengths: "ಬಲವಾದ ವಿಷಯಗಳು",
  "Needs practice": "ಅಭ್ಯಾಸ ಬೇಕಾದ ವಿಷಯಗಳು",
  "Sign in": "ಲಾಗಿನ್ ಮಾಡಿ",
  "Create your account": "ನಿಮ್ಮ ಖಾತೆ ತೆರೆಯಿರಿ",
  "Create account": "ಖಾತೆ ತೆರೆಯಿರಿ",
  "Create an account": "ಖಾತೆ ತೆರೆಯಿರಿ",
  "Creating account…": "ಖಾತೆ ತೆರೆಯಲಾಗುತ್ತಿದೆ…",
  "Signing in…": "ಲಾಗಿನ್ ಆಗುತ್ತಿದೆ…",
  "Full name": "ಪೂರ್ಣ ಹೆಸರು",
  "Email address": "ಇಮೇಲ್ ವಿಳಾಸ",
  Password: "ಪಾಸ್‌ವರ್ಡ್",
  Show: "ತೋರಿಸಿ",
  Hide: "ಮರೆಮಾಡಿ",
  "Use at least 8 characters.": "ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳನ್ನು ಬಳಸಿ.",
  "Check email and password.": "ಇಮೇಲ್ ಮತ್ತು ಪಾಸ್‌ವರ್ಡ್ ಪರಿಶೀಲಿಸಿ.",
  "Enter your name and an unused email.":
    "ನಿಮ್ಮ ಹೆಸರು ಮತ್ತು ಈ ಮೊದಲು ಬಳಸಿರದ ಇಮೇಲ್ ನಮೂದಿಸಿ.",
  "Check your inputs and connection, then try again.":
    "ನೀವು ನಮೂದಿಸಿದ ಮಾಹಿತಿ ಮತ್ತು ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  "Failed to fetch": "ಸಂಪರ್ಕ ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  "Already have an account?": "ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ?",
  "Don’t have an account?": "ಖಾತೆ ಇಲ್ಲವೇ?",
  Name: "ಹೆಸರು",
  Education: "ಶಿಕ್ಷಣ",
  "Learning preferences": "ಕಲಿಕೆಯ ಆದ್ಯತೆಗಳು",
  Accessibility: "ಸುಲಭ ಬಳಕೆ",
  "Your goals": "ನಿಮ್ಮ ಗುರಿಗಳು",
  "Your learning profile": "ನಿಮ್ಮ ಕಲಿಕೆಯ ವಿವರಗಳು",
  "Personal details": "ವೈಯಕ್ತಿಕ ವಿವರಗಳು",
  "Education level": "ಶಿಕ್ಷಣದ ಹಂತ",
  "Degree or course": "ಪದವಿ ಅಥವಾ ಕೋರ್ಸ್",
  "Semester or year": "ಸೆಮಿಸ್ಟರ್ ಅಥವಾ ವರ್ಷ",
  "Previous medium": "ಹಿಂದಿನ ಶಿಕ್ಷಣದ ಮಾಧ್ಯಮ",
  "English proficiency": "ಇಂಗ್ಲಿಷ್ ಭಾಷಾ ಮಟ್ಟ",
  "Explanation style": "ವಿವರಿಸುವ ಶೈಲಿ",
  Interaction: "ಸಂವಹನ ವಿಧಾನ",
  "Vision (optional)": "ದೃಷ್ಟಿ ಸಾಮರ್ಥ್ಯ (ಐಚ್ಛಿಕ)",
  "Learning goal": "ಕಲಿಕೆಯ ಗುರಿ",
  "Choose or skip": "ಆಯ್ಕೆಮಾಡಿ ಅಥವಾ ಬಿಟ್ಟುಬಿಡಿ",
  "High School": "ಪ್ರೌಢಶಾಲೆ",
  Diploma: "ಡಿಪ್ಲೊಮಾ",
  Undergraduate: "ಪದವಿ ವಿದ್ಯಾರ್ಥಿ",
  Graduate: "ಪದವೀಧರ",
  "Computer Science": "ಗಣಕ ವಿಜ್ಞಾನ",
  Mathematics: "ಗಣಿತ",
  Physics: "ಭೌತಶಾಸ್ತ್ರ",
  Engineering: "ಎಂಜಿನಿಯರಿಂಗ್",
  Kannada: "ಕನ್ನಡ",
  English: "ಇಂಗ್ಲಿಷ್",
  Other: "ಇತರೆ",
  Beginner: "ಆರಂಭಿಕ",
  Intermediate: "ಮಧ್ಯಮ",
  Advanced: "ಮುಂದುವರಿದ",
  Examples: "ಉದಾಹರಣೆಗಳು",
  "Step by step": "ಹಂತ ಹಂತವಾಗಿ",
  Visual: "ಚಿತ್ರಗಳ ಮೂಲಕ",
  Text: "ಬರಹ",
  Audio: "ಧ್ವನಿ",
  "Prefer not to say": "ಹೇಳಲು ಇಷ್ಟವಿಲ್ಲ",
  "No visual impairment": "ದೃಷ್ಟಿ ಸಮಸ್ಯೆ ಇಲ್ಲ",
  "Low vision": "ಕಡಿಮೆ ದೃಷ್ಟಿ",
  Blind: "ದೃಷ್ಟಿಹೀನತೆ",
  "Text size": "ಅಕ್ಷರದ ಗಾತ್ರ",
  "Line spacing": "ಸಾಲುಗಳ ನಡುವಿನ ಅಂತರ",
  "Reading speed": "ಓದುವ ವೇಗ",
  "High contrast": "ಹೆಚ್ಚಿನ ಬಣ್ಣ ವ್ಯತ್ಯಾಸ",
  "Prefer my device’s voice for Read aloud": "ಓದಿ ಕೇಳಿಸಲು ನನ್ನ ಸಾಧನದ ಧ್ವನಿ ಬಳಸಿ",
  Back: "ಹಿಂದೆ",
  Continue: "ಮುಂದುವರಿಸಿ",
  "Save and continue": "ಉಳಿಸಿ ಮತ್ತು ಮುಂದುವರಿಸಿ",
};

export function translationFor(en) {
  return Object.hasOwn(translations, en) ? translations[en] : "";
}

export function optionLabel(value) {
  const kn = translationFor(value);
  return kn ? value + " (" + kn + ")" : value;
}

export function Bilingual({
  en,
  kn = translationFor(en),
  variant = "default",
}) {
  if (!kn) return en;
  return (
    <span className={"bilingual bilingual-" + variant}>
      <span lang="en">{en}</span>
      <span lang="kn">{kn}</span>
    </span>
  );
}

// The native control handles the keyboard and popup. Mirror its selected
// value so long Kannada strings wrap, including at large text sizes.
export function Choice({ value, set, options }) {
  return (
    <span className="language-choice">
      <span aria-hidden="true">
        <Bilingual en={value || "Choose or skip"} />
        <ChevronDown />
      </span>
      <select value={value} onChange={(e) => set(e.target.value)}>
        {options.map((option) => (
          <option value={option} key={option}>
            {optionLabel(option || "Choose or skip")}
          </option>
        ))}
      </select>
    </span>
  );
}
