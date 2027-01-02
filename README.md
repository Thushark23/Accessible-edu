# VidyaBridge AI (Accessible Education · GHCI Hackathon)

An accessible student workspace for reading undergraduate materials, practising recall, and improving written answers in English and Kannada.

## Live Demo

- **Frontend (Vercel):** https://vidyabridge-ai.vercel.app
- **Backend API (Render):** https://vidyabridge-ai.onrender.com

> Note: The Render backend runs on a free instance and may take a few seconds to wake up on the first request.

## Key Features

- **English & Kannada Support:** Bilingual interface, reading controls, and Kannada explanations with cited source pages.
- **AI Tutor & Personal Chat:** Ask topic-specific questions grounded in your uploaded notes (Gemini + ML or Local ML mode) with saved chat history and follow-ups.
- **Exam Coach:** Generate mark-based practice prompts, submit draft answers, get feedback across separate rubric dimensions, and rewrite to improve.
- **Read Aloud & Accessibility:** Browser speech synthesis, customizable reading controls, dyslexia-friendly typography (`Atkinson Hyperlegible`, `Noto Sans Kannada`), and high-contrast/accessible layouts.
- **OCR & Document Analysis:** Upload PDFs, slides, and diagrams with PyMuPDF/python-pptx parsing, Tesseract OCR or Gemini Vision, and semantic indexing.
- **Assessments & Revision Tracking:** AI-generated quizzes (with keyword practice fallback), Bayesian Knowledge Tracing (BKT) mastery estimates, and spaced revision queues.
- **Video Discovery:** Find relevant YouTube study videos and match authorized VTT/SRT captions to topics.

## Windows 11 quick start

Extract the complete ZIP to a short writable folder. Install 64-bit Python 3.11–3.13 with python on PATH. Double-click **configure-gemini.cmd**, paste your Gemini API key at the hidden prompt and press Enter. Double-click **start.cmd**. The first launch needs internet for Python dependencies. Open http://127.0.0.1:8739 once Uvicorn starts. Keep the console open and press Ctrl+C there to stop. Node is only needed for rebuilding or browser tests.

PowerShell equivalent from the extracted project root

```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m app.voices
python configure.py
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe serve.py
```

## Switching an existing installation to Gemini

Stop any older copy running on port 8739 before starting this version. Back up the old folder. If moving to a fresh extraction, copy your existing backend/.env, backend/education.db and backend/uploads together while the server is stopped. Keep the same database URL and SECRET_KEY. Do not copy old virtual environments. The configuration helper writes the Gemini key locally, creates a random session secret if empty, and preserves other settings. Old provider keys are ignored and can be removed from your local file.

The startup script installs google-genai and migrates the database. Existing documents retain their history. Search uses keywords until you open **My library → Overview → Index with Gemini** to rebuild a document's embeddings. This sends its extracted text to Google. Upload a new copy only if you also want Gemini to repeat outline extraction or vision analysis.

## Configuration

The defaults are GEMINI_MODEL=gemini-3.5-flash-lite and GEMINI_EMBEDDING_MODEL=gemini-embedding-2. Choose models available to your project with structured multimodal responses and text embeddings respectively. See [Google's model list](https://ai.google.dev/gemini-api/docs/models), [structured output guide](https://ai.google.dev/gemini-api/docs/generate-content/structured-output) and [embedding guide](https://ai.google.dev/gemini-api/docs/embeddings). A value set in the shell takes priority over the corresponding .env entry.

If the default model reaches its daily quota, the app tries Gemini 3.1 Flash-Lite under the same Google project. It waits 30 minutes before checking an exhausted model again. Set `GEMINI_FALLBACK_MODEL` to choose another available Gemini model, or set `GEMINI_FALLBACK_MODEL=` to disable this behavior. For custom primary models, a backup is opt-in. Personal chat identifies local responses and explains why it switched.

For manual setup, skip the configuration helper.

If backend/.env is missing, copy backend/.env.example to backend/.env and edit it locally. Never commit secrets. Configure GEMINI_API_KEY for structured document analysis, semantic embeddings, vision, teaching, translation, question generation and grading. Configure YOUTUBE_API_KEY with Data API v3 enabled for video discovery. Restart after changing credentials or model names. Use a random private SECRET_KEY to bind existing opaque sessions to the installation. For the bundled local server set FRONTEND_URL to http://127.0.0.1:8739. The template also supports Vite on localhost:5173.

Without keys the server supports accounts, text-based material, keyword practice, reading and progress. There is no offline web app. Install Tesseract on PATH for local OCR or use configured vision. AI calls can incur costs and send document text, page images, selected profile fields and learning history to Google Gemini. Video search sends subject and topic to YouTube. Use only materials and data you have permission to process. Start with a short PDF as analysis can make multiple requests per page.

**Read aloud** uses local [Piper](https://pypi.org/project/piper-tts/) neural voices for English and Kannada. On first launch, `start.cmd` downloads and verifies about 127 MB of voice data in `backend/voices`. Later launches reuse those files. Reading sends sentences to the app server, where audio is generated in memory without an external speech service, Gemini key or microphone. Kannada definitions keep their Kannada voice through English technical terms. The next sentence is prepared while the current one plays.

If a voice is missing, [eSpeak NG](https://github.com/espeak-ng/espeak-ng) provides basic speech. Restart online with `start.cmd` to retry installation. **Accessibility → Prefer my device’s voice for Read aloud** tries an installed matching voice first. Sound must be allowed in the browser. Dictation and voice commands still require microphone permission.

The [English LJ Speech voice](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ljspeech/medium/MODEL_CARD) uses public-domain recordings. The [Kannada voice by micahchoo](https://huggingface.co/micahchoo/piper-kn) uses [SYSPIN recordings](https://syspin.iisc.ac.in/datasets) from the Indian Institute of Science, Bengaluru, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Its author recommends non-commercial use only because of the base checkpoint's research licence. This setup is intended for the non-commercial hackathon demo.

SQLite is the default. For PostgreSQL provision the vector extension first and use a postgresql+psycopg:// connection URL. Run migrations on the chosen database. Local uploads are under backend/uploads. Run from the backend directory. Do not expose this development server publicly.

## Personal chat, tutoring and quizzes

Open **Study space** and upload a PDF or choose **Select notes from library** to search your saved material by title or subject. Personal chat opens when the document is ready. For new uploads in other supported formats, use **Upload material**.

Chat uses the existing profile and checks the current topic, recent activity, assessment results, review dates and Bayesian knowledge tracing estimates across the signed-in student's materials. A nearest-neighbor classifier trained on fixed examples interprets study requests. Local ML uses English study prompts and TF-IDF to find passages. It does not train on private conversations.

When a Gemini key is configured, personal chat defaults to Gemini + ML. Sending a message in that mode shares the message, first name, selected education and goal fields, study context, relevant note excerpts and up to five previous Gemini exchanges with Google. Choose **Local ML** to keep the chat on the app server. The browser remembers that choice per account. Personal chat keeps the last 30 exchanges across materials. **Clear chat** removes those exchanges. Clearing or deleting an individual document does not remove personal chat.

**AI tutor** answers a specific question using general subject knowledge and separates evidence from the selected notes. Its **History** button opens previous questions for the current topic. Select an answer to ask a follow-up.

**Assessments** offers a Gemini diagnostic and a local keyword assessment. Choose **Start local assessment** to keep the entire test and review cycle local. When Gemini isn't configured, **Start assessment** already uses local practice. If a diagnostic fails, the app tries keyword practice and shows a notice. For a cover page or diagram with little text, choose Document coverage to draw from other pages.

### Profile and preferences

Open **Profile** to see activity for the selected study material. The streak counts consecutive local calendar days ending today with a recorded lesson visit, tutor message, assessment or saved short notes. Topic coverage counts assessed topics. The profile completion bar counts filled profile fields, excluding the optional vision question. The Progress, Accessibility and Settings tabs use the same data and controls as their sidebar pages. Save preferences to carry them across sessions. The [English and Kannada labels](KANNADA.md) are listed for review.

### Glossary and revision

The glossary starts with up to eight key terms. Search includes the other indexed terms, with capitalization, spacing and common plural variants grouped together. **Revision → Make short notes** creates an editable draft for a topic or a whole document. A local text model selects passages and prioritizes areas of lower estimated mastery when there are assessment results. With Gemini enabled, selected passages, topic titles, estimated mastery and missed question counts for those pages are sent to Gemini to prepare points. Turn off **Use Gemini** for local extraction. Local points are also used if Gemini is unavailable or cites an unknown page. **Save notes** stores the edited points in the signed-in student's material.

### Learning impact

After submitting an assessment, choose **Review with local tutor**. The completed score becomes the baseline. The local tutor prioritises missed topics and lower Bayesian knowledge tracing estimates. Character-level TF-IDF ranks passages from the corresponding pages. **Test my improvement** starts an untimed follow-up with the same number of items per topic. The app creates new fill-in-the-blank questions and multiple-choice options from the uploaded text. Kannada instructions are available, and passages retain their original language. If a full matching set is impossible, the review remains available and identifies pages needing more text. No partial comparison is recorded.

Answers and review position are saved to the student's document. Resume in **Assessments** or **Progress and analytics**. Completed comparisons show scores, percentage-point changes and correct answers per topic. Personal chat can answer “Show my learning impact” locally. The review, follow-up and comparison do not call Gemini. Scores measure performance on those questions. A diagnostic and a local recall quiz can differ in difficulty, and a score change alone cannot establish that tutoring caused it.

## Demonstration

1. Try the landing page language switch and reading controls. Register a temporary account and select your learning goals.
2. Upload sample.pdf as Computer Networks. Inspect the extracted chapter headings and source pages. With credentials, allow time for structured analysis.
3. Take a three-question assessment and inspect the answer evidence, estimated mastery and study plan. Repeat checks before discussing possible gaps.
4. Open a topic in Study space. Switch to the original PDF. With AI enabled, choose Topic tutor, request an analogy, explicitly select Kannada, check cited pages and save a response.
5. In Exam coach generate a five-mark prompt. Submit a short draft, review the separate dimensions and rewrite. Upload a separate clear labelled diagram to demonstrate vision and graph traversal. Use authorised VTT or SRT captions for video matching.
6. Review the revision queue, sign out and sign back in. Use Settings to clear history per document or My library to delete a document.

## Development and verification

With Node installed, in a separate PowerShell window from the root

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run build
npm.cmd run dev
```

The Vite proxy targets the packaged backend on 8739. For browser tests run the packaged server on a disposable database with both API keys empty, then run npm.cmd test in frontend. Requires installed Chrome. The test creates a temporary student, uploads sample.pdf and writes screenshots. Backend tests run from backend with .\.venv\Scripts\python.exe -m pytest -q. See REPORT.md for coverage and limitations.

## Mastery model

Initial untrained BKT probabilities are 0.20 prior mastery, 0.15 learning, 0.25 guess and 0.10 slip. Each scored response updates the posterior then applies the learning transition. Misses are due immediately. Correct recall intervals grow with streak and mastery and decrease with cumulative errors. The model is a study aid and has no validated predictive accuracy.

From backend run python -m training.fit consented.csv inside the activated environment. Supply student,concept,timestamp,correct,consent columns with pseudonymous student IDs, sortable timestamps, binary outcomes and explicit boolean consent. Use only authorised histories with multiple students. The script filters consent, holds out whole students, fits by log loss and persists parameters.json plus a database record. Run python -m training.fit consented.csv --evaluate to measure held-out sequential predictions and a training-mean baseline. No training dataset is bundled.

## Architecture

```mermaid
flowchart TD
 UI[React • Router • Tailwind • PDF.js • React Flow • Recharts] --> API[FastAPI and opaque cookie sessions]
 UI --> Speech[Browser speech and accessibility]
 API --> DB[(SQLAlchemy • SQLite or PostgreSQL)]
 API --> Upload[Validated uploads and page previews]
 Upload --> Parse[PyMuPDF • python-pptx • OCR]
 Parse --> Index[Chunks • BM25 • embeddings]
 Index --> DB
 API --> Agent[Teaching and assessment orchestration]
 Agent --> Index
 Agent --> AI[Google Gemini structured responses and vision]
 Agent --> Graph[NetworkX graph algorithms]
 Agent --> BKT[Bayesian tracing and revision]
 BKT --> DB
 API --> Video[YouTube search and caption matching]
```

See [implementation report](REPORT.md) and [screenshots](screenshots/).
