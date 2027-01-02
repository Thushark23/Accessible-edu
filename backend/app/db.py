import os, time
from pathlib import Path
from sqlalchemy.engine import make_url
from dotenv import load_dotenv
from sqlalchemy import *
from sqlalchemy.orm import declarative_base, sessionmaker
from pgvector.sqlalchemy import Vector

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
url = make_url(os.getenv("DATABASE_URL") or "sqlite:///./education.db")
if url.get_backend_name() == "sqlite" and url.database not in (None, "", ":memory:"):
    url = url.set(database=str((ROOT / url.database).resolve()))
engine = create_engine(url)
UPLOAD_ROOT = (Path(url.database).parent if engine.dialect.name == "sqlite"
               and url.database and url.database != ":memory:" else ROOT) / "uploads"
if engine.dialect.name == "sqlite":

    @event.listens_for(engine, "connect")
    def fk(conn, _):
        conn.execute("pragma foreign_keys=ON")


Session = sessionmaker(engine, expire_on_commit=False)
Base = declarative_base()


def ref(table):
    return Column(
        Integer,
        ForeignKey(table + ".id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )


def table(name, /, **cols):
    return type(
        name,
        (Base,),
        dict(
            __tablename__=name,
            id=Column(Integer, primary_key=True),
            at=Column(Float, default=time.time, index=True),
            **cols,
        ),
    )


def data():
    return Column(JSON, default=dict)


User = table(
    "users",
    email=Column(String, unique=True),
    name=Column(String),
    password=Column(String),
)


def personal(name, **kw):
    return table(name, user=ref("users"), **kw)


Login = personal("sessions", token=Column(String, unique=True))
Profile = personal("profiles", info=data())
StudyTurn = personal("study_turns", info=data())
Access = personal("accessibility", info=data())
Doc = personal(
    "documents",
    title=Column(String),
    subject=Column(String),
    path=Column(String),
    stage=Column(String),
    embedding_model=Column(String(200)),
    current=Column(Integer, default=1),
    opened=Column(Float, default=time.time),
    star=Column(Boolean, default=False),
)


def content(name, **kw):
    return table(name, doc=ref("documents"), **kw)


Page = content(
    "pages",
    num=Column(Integer),
    body=Column(Text),
    layout=data(),
    visual=Column(Boolean),
)
Chapter = content("chapters", title=Column(String))
Topic = content(
    "concepts", chapter=ref("chapters"), page=Column(Integer), title=Column(String)
)
Edge = content("prerequisites", src=ref("concepts"), dst=ref("concepts"))
Chunk = content(
    "chunks",
    page=Column(Integer),
    body=Column(Text),
    vector=Column(JSON().with_variant(Vector(), "postgresql")),
)
Term = content("terms", word=Column(String), page=Column(Integer))


def record(name, **kw):
    return content(name, topic=ref("concepts"), info=data(), **kw)


Diagram = record("diagrams")
Component = record("components", diagram=ref("diagrams"))
Vocab = record("vocabulary", term=ref("terms"))
Event = record("events")
Chat = record("conversations")
Message = record("messages", chat=ref("conversations"))
Quiz = record("assessments")
Question = record("questions", quiz=ref("assessments"))
Answer = record("answers", question=ref("questions"))
Result = record("results", quiz=ref("assessments"))
Master = record("mastery")
Gap = record("gaps")
Review = record("revision")
Exam = record("exams")
Video = record("videos")
Saved = record("saved")
Param = table("parameters", info=data())


def add(s, cls, **kw):
    x = cls(**kw)
    s.add(x)
    s.flush()
    return x


def dump(x):
    return {
        a.name: getattr(x, a.name)
        for a in x.__table__.columns
        if a.name not in ["password", "path", "token", "vector"]
    }


def db():
    with Session() as s:
        yield s
        s.commit()
