from fastapi import (
    FastAPI,
    Depends,
    Request,
    Response,
    UploadFile,
    BackgroundTasks,
    HTTPException,
)
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field, field_validator
import secrets, hashlib, shutil, networkx as nx
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from .db import *
from .ingest import process, preview, page_image, read_image, index_document
from .agents import ask, key, sources, embedding_model
from .practice import quiz, grade, videos, timestamp, impact, save_impact
from .notes import short_notes
from .ml import intervention
from .study_chat import respond
from .speech import SpeechRequest, render
from .evidence import definition, general_definition
from typing import Literal

app = FastAPI()
ph = PasswordHasher()


@app.middleware("http")
async def protect(req, call):
    if req.method != "GET" and req.headers.get("x-study") != "1":
        return JSONResponse({"detail": "Refresh the app."}, 403)
    res = await call(req)
    res.headers["Cache-Control"] = "no-store"
    res.headers["X-Content-Type-Options"] = "nosniff"
    return res


class Identity(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=254)
    password: str = Field(min_length=8, max_length=256)
    name: str = Field(default="", max_length=90)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value):
        return value.strip().lower() if isinstance(value, str) else value


def digest(token):
    return hashlib.sha256((token + os.getenv("SECRET_KEY", "")).encode()).hexdigest()


def user(request: Request, s=Depends(db)):
    l = (
        s.query(Login)
        .filter_by(token=digest(request.cookies.get("session", "")))
        .first()
    )
    if not l or l.at < time.time() - 604800:
        raise HTTPException(401, "Sign in to continue.")
    return s.get(User, l.user)


@app.post("/api/auth/{mode}")
def auth(mode: str, b: Identity, response: Response, s=Depends(db)):
    email = b.email
    u = s.query(User).filter_by(email=email).first()
    if mode == "signup":
        if u or not b.name.strip():
            raise HTTPException(400, "Enter your name and an unused email.")
        u = add(s, User, email=email, name=b.name, password=ph.hash(b.password))
        add(s, Profile, user=u.id)
        add(s, Access, user=u.id)
    else:
        if u is None:
            raise HTTPException(401, "Check email and password.")
        try:
            ph.verify(u.password, b.password)
        except VerifyMismatchError:
            raise HTTPException(401, "Check email and password.")
    token = secrets.token_urlsafe(40)
    add(s, Login, user=u.id, token=digest(token))
    s.commit()
    response.set_cookie(
        "session",
        token,
        max_age=604800,
        httponly=True,
        samesite="strict",
        secure=os.getenv("FRONTEND_URL", "").startswith("https"),
    )
    return dump(u)


@app.post("/api/logout")
def logout(request: Request, response: Response, s=Depends(db)):
    s.query(Login).filter_by(token=digest(request.cookies.get("session", ""))).delete()
    response.delete_cookie("session")


@app.get("/api/me")
def me(u=Depends(user), s=Depends(db)):
    return dict(
        **dump(u),
        ai=bool(key()),
        profile=s.query(Profile).filter_by(user=u.id).one().info,
        access=s.query(Access).filter_by(user=u.id).one().info,
        docs=[
            dump(d)
            for d in s.query(Doc).filter_by(user=u.id).order_by(Doc.opened.desc())
        ],
    )


@app.post("/api/profile")
def profile(b: dict, u=Depends(user), s=Depends(db)):
    for c, k in [(Access, "access"), (Profile, "profile")]:
        if k in b:
            s.query(c).filter_by(user=u.id).one().info = b[k]
    if b.get("name"):
        u.name = b["name"][:90]


class StudyRequest(BaseModel):
    model_config = {"str_strip_whitespace": True, "extra": "forbid"}
    message: str = Field(min_length=1, max_length=2000)
    topic: int | None = Field(default=None, gt=0)
    gemini: bool = False
    mode: Literal["Simple English", "Academic English", "Kannada"] = "Simple English"


CHAT_LIMIT = 30


def study_turns(s, u):
    return s.query(StudyTurn).filter_by(user=u.id).order_by(StudyTurn.id.desc())


@app.get("/api/study-chat")
def conversation(u=Depends(user), s=Depends(db)):
    return [row.info for row in study_turns(s, u).limit(CHAT_LIMIT)][::-1]


@app.post("/api/study-chat")
def study_chat(b: StudyRequest, u=Depends(user), s=Depends(db)):
    history = conversation(u, s)
    turn = respond(s, u, b, history)
    add(s, StudyTurn, user=u.id, info=turn)
    for row in study_turns(s, u).offset(CHAT_LIMIT):
        s.delete(row)
    return turn


@app.post("/api/study-chat/clear")
def clear_conversation(u=Depends(user), s=Depends(db)):
    s.query(StudyTurn).filter_by(user=u.id).delete()


@app.post("/api/upload")
def upload(
    file: UploadFile,
    tasks: BackgroundTasks,
    subject: str = "General",
    u=Depends(user),
    s=Depends(db),
):
    ext = Path(file.filename).suffix.lower()
    raw = file.file.read(25000001)
    if (
        ext not in [".pdf", ".pptx", ".png", ".jpg", ".jpeg"]
        or len(raw) > 25000000
        or not raw
    ):
        raise HTTPException(422, "Choose a PDF, PPTX, PNG or JPEG under 25 MB.")
    path = UPLOAD_ROOT / secrets.token_hex(16) / ("source" + ext)
    path.parent.mkdir(parents=True)
    path.write_bytes(raw)
    d = add(
        s,
        Doc,
        user=u.id,
        title=Path(file.filename).stem,
        subject=subject[:90],
        path=str(path),
        stage="Uploaded",
    )
    s.commit()
    tasks.add_task(process, d.id)
    return dump(d)


def owned(id: int, u=Depends(user), s=Depends(db)):
    d = s.query(Doc).filter_by(user=u.id, id=id).first()
    if not d:
        raise HTTPException(404, "Material unavailable.")
    return d


@app.get("/api/doc/{id}/file/{n}")
def file(n: int, d=Depends(owned)):
    f = preview(d, n) if n else ROOT / d.path
    if not f.exists():
        if n and d.stage == "Ready":
            raw = page_image(d, n)
            if raw:
                return Response(raw, media_type="image/png")
        raise HTTPException(404, "No preview.")
    return FileResponse(
        f,
        media_type="image/png"
        if n
        else "application/pdf"
        if f.suffix == ".pdf"
        else "application/octet-stream",
    )


memory = [
    Message,
    Chat,
    Event,
    Result,
    Answer,
    Question,
    Quiz,
    Master,
    Gap,
    Review,
    Exam,
    Vocab,
    Video,
    Saved,
]


@app.get("/api/doc/{id}")
def detail(d=Depends(owned), s=Depends(db)):
    out = dict(
        **dump(d),
        pdf=d.path.endswith(".pdf"),
        needs_index=bool(key()) and d.embedding_model != embedding_model(),
    )
    if d.stage == "Ready":
        for c in [
            Chapter,
            Topic,
            Edge,
            Term,
            Diagram,
            Message,
            Result,
            Master,
            Gap,
            Review,
            Exam,
            Vocab,
            Video,
            Saved,
            Event,
        ]:
            out[c.__tablename__] = [
                dump(x) for x in s.query(c).filter_by(doc=d.id).order_by(c.id)
            ]
        out["pages"] = [
            dict(num=p.num, body=p.body, visual=out["pdf"] or preview(d, p.num).exists())
            for p in s.query(Page).filter_by(doc=d.id).order_by(Page.num)
        ]
        for t in out["concepts"]:
            t["next"] = intervention(
                next((m["info"] for m in out["mastery"] if m["topic"] == t["id"]), None)
            )
    return out


@app.post("/api/doc/{id}/{action}")
def act(action: str, b: dict, d=Depends(owned), s=Depends(db)):
    def rows(c):
        return s.query(c).filter_by(doc=d.id)

    if action == "delete":
        if d.stage != "Ready" and not d.stage.startswith("Error"):
            raise HTTPException(409, "Wait for processing.")
        s.delete(d)
        s.commit()
        shutil.rmtree((ROOT / d.path).parent)
        return
    if action == "reindex":
        if d.stage != "Ready":
            raise HTTPException(409, "Wait for document analysis before indexing.")
        index_document(s, d)
        return {"indexed": True}
    if action == "clear":
        for c in memory:
            rows(c).delete()
        d.current = 1
        return
    if action == "edit":
        d.title = b.get("title", d.title)[:150]
        d.star = b.get("star", d.star)
        return
    if action == "impact":
        return impact(s, d, b)
    if action == "impact-save":
        return save_impact(s, d, b)
    if action == "short-notes":
        return short_notes(s, d, b)
    t = (
        rows(Topic).filter_by(id=b.get("topic", d.current)).first()
        or rows(Topic).first()
    )
    if not t:
        raise HTTPException(409, "Wait for analysis.")
    # Avoid holding SQLite's writer lock during a remote tutor request.
    if action not in ("teach", "gap", "revision"):
        d.current = t.id
        d.opened = time.time()

    def save(c, x, **kw):
        return add(s, c, doc=d.id, topic=t.id, info=x, **kw)

    if action == "visit":
        save(Event, dict(action="study"))
        return
    if action == "quiz":
        return quiz(s, d, t, b)
    if action == "submit":
        return grade(s, d, b)
    if action == "videos":
        return videos(s, d, t, b)
    if action == "stamp":
        return timestamp(b["text"], t.title)
    if action == "save":
        if b.get("kind") == "short-notes":
            raise HTTPException(422, "Save short notes in Revision.")
        return dump(save(Saved, b))
    if action == "vocab":
        term = rows(Term).filter_by(id=b["term"]).one()
        v = rows(Vocab).filter_by(term=term.id).first() or save(Vocab, {}, term=term.id)
        v.info = {**v.info, **b, "views": v.info.get("views", 0) + 1}
        return
    if action == "graph":
        x = rows(Diagram).filter_by(id=b["diagram"]).one().info
        g = nx.DiGraph() if x["directed"] else nx.Graph()
        g.add_nodes_from(i["label"] for i in x["nodes"])
        g.add_edges_from((e["source"], e["target"]) for e in x["edges"])
        a, z = b["start"], b["end"]
        if b.get("remove") and g.has_edge(a, z):
            g.remove_edge(a, z)
        queue = [a]
        seen = {a}
        steps = []
        while queue:
            cur = queue.pop(0)
            for j in g.neighbors(cur):
                if j not in seen:
                    queue.append(j)
                    seen.add(j)
            steps.append(dict(node=cur, queue=list(queue)))
        return dict(
            neighbours=list(g.neighbors(a)),
            path=nx.shortest_path(g, a, z) if nx.has_path(g, a, z) else [],
            steps=steps,
        )
    question = b.get("question", "")[:5000]
    query = question.strip() if action == "teach" else t.title + " " + question
    context = sources(s, d, t, query or t.title, question_first=action == "teach")
    m = rows(Master).filter_by(topic=t.id).first()
    payload = dict(
        sources=context,
        topic=t.title,
        mode=b.get("mode", "Simple English"),
        profile=s.query(Profile).filter_by(user=d.user).one().info,
        mastery=m.info if m else {},
        question=question,
    )
    previous = rows(Message).filter_by(topic=t.id).order_by(Message.id.desc())
    if action == "teach":
        # Use only the selected conversation for follow-ups. A fresh question
        # should not inherit an unrelated previous response or quiz.
        reply_to = b.get("reply_to")
        if reply_to is not None and not isinstance(reply_to, int):
            raise HTTPException(422, "Invalid tutor message.")
        payload["history"] = [
            dict(question=row.info["question"][:500], answer=row.info["explanation"][:1200])
            for row in previous.filter(Message.id == reply_to)
        ] if reply_to else []
    else:
        payload.update(
            plan=intervention(m.info if m else None),
            gaps=[r.info for r in rows(Gap).filter_by(topic=t.id).limit(4)],
            recent_checks=[
                r.info for r in rows(Result).order_by(Result.id.desc()).limit(2)
            ],
            review=[r.info for r in rows(Review).filter_by(topic=t.id)],
            exam_feedback=[
                r.info.get("improvement")
                for r in rows(Exam).filter_by(topic=t.id).order_by(Exam.id.desc()).limit(2)
            ],
            history=[r.info for r in previous.limit(5)],
            vocabulary=[r.info for r in rows(Vocab).order_by(Vocab.id.desc()).limit(5)],
        )
    if action == "prompt":
        x = ask("prompt", dict(**payload, marks=b["marks"], kind=b["kind"]))
        return dump(
            save(
                Event,
                dict(
                    action="prompt",
                    marks=b["marks"],
                    question=x["text"],
                    pages=list(context),
                ),
            )
        )
    if action == "grade":
        prompt = rows(Event).filter_by(topic=t.id, id=b["prompt"]).one().info
        prev = [
            a.info
            for a in rows(Exam).filter_by(topic=t.id)
            if a.info["prompt"] == b["prompt"]
        ]
        x = ask(
            "grade",
            dict(
                **payload,
                exam_question=prompt["question"],
                answer=b["answer"][:12000],
                previous=prev[-1:],
                marks=prompt["marks"],
            ),
        )
        score = round(
            prompt["marks"]
            * (
                0.45 * x["concept"]
                + 0.2 * x["terminology"]
                + 0.2 * x["completeness"]
                + 0.1 * x["relevance"]
                + 0.05 * x["structure"]
            )
            / 100,
            2,
        )
        if (
            x["concept"] >= 70
            and x["structure"] < 55
            and any(i["concept"] >= 70 and i["structure"] < 55 for i in prev)
        ):
            save(
                Gap,
                dict(
                    kind="Expression",
                    confidence="moderate",
                    evidence="Strong concepts but structure below 55 twice.",
                    resolved=False,
                ),
            )
        return dump(
            save(
                Exam,
                dict(
                    **x,
                    prompt=b["prompt"],
                    answer=b["answer"],
                    score=score,
                    marks=prompt["marks"],
                    pages=list(context),
                ),
            )
        )
    if action in ["teach", "gap", "revision"]:
        lock_text = question if action == "teach" else question + " " + t.title
        locks = [
            r.word
            for r in rows(Term).filter_by(page=t.page)
            if r.word.lower() in lock_text.lower()
        ][:4]
        image = page_image(d, t.page) if b.get("visual") else None
        try:
            x = ask(action, payload, image, locks)
        except HTTPException as exc:
            if (action != "teach" or exc.status_code not in (502, 503)
                    or image or payload["mode"] == "Kannada"):
                raise
            match = definition(question, ((d.title, n, text) for n, text in context.items()))
            explanation = match["text"] if match else general_definition(question)
            if not explanation:
                raise
            x = dict(
                explanation=explanation, pages=[match["page"]] if match else [],
                follow_up="", note_evidence="", local=True, reason=exc.detail,
            )
        d.current = t.id
        d.opened = time.time()
        c = rows(Chat).filter_by(topic=t.id).first() or save(Chat, {})
        return dump(
            save(Message, dict(**x, question=question, mode=payload["mode"]), chat=c.id)
        )
    raise HTTPException(404, "Unknown action.")


@app.post("/api/speech")
def speech(request: SpeechRequest):
    # Also used for the public demo. Only synthesize the supplied short text.
    try:
        audio, engine = render(request)
        return Response(audio, media_type="audio/wav", headers={"X-Speech-Engine": engine})
    except (ImportError, OSError, RuntimeError):
        raise HTTPException(503, "Local speech unavailable. Restart with start.cmd.") from None


@app.post("/api/read")
def handwriting(file: UploadFile, u=Depends(user)):
    try:
        raw = read_image(file.file.read(8000000))
    except Exception:
        raise HTTPException(422, "Choose a clear answer image under 8 MB.")
    return ask("ocr", {}, raw)
