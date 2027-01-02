from unittest.mock import patch

from fastapi import HTTPException
from fastapi.testclient import TestClient

from .test_flow import app, sample, tmp
from app.db import Session, StudyTurn
from app.main import CHAT_LIMIT


def student(email, name):
    c = TestClient(app, headers={"x-study": "1"})
    credentials = dict(email=email, name=name, password="example-pass")
    assert c.post("/api/auth/signup", json=credentials).is_success
    return c


def send(c, message, **kw):
    res = c.post("/api/study-chat", json=dict(message=message, **kw))
    assert res.is_success, res.text
    return res.json()


def test_local_study_chat(monkeypatch):
    monkeypatch.chdir(tmp.name)
    path = "/api/study-chat"
    anon = TestClient(app, headers={"x-study": "1"})
    assert anon.get(path).status_code == 401
    assert anon.post(path, json={"message": "hey"}).status_code == 401
    a = student("chat-a@example.org", "Isha Rao")
    b = student("chat-b@example.org", "Vani")
    for invalid in ["   ", "a" * 2001]:
        assert a.post(path, json={"message": invalid}).status_code == 422
    a.post("/api/profile", json={"profile": {
        "Learning goal": "Pass networks", "Explanation style": "Visual", "done": True,
    }})
    plan = send(a, "Make a study plan")
    assert plan["engine"] == "Local ML"
    assert all(x in plan["reply"] for x in ("Isha", "Pass networks", "diagram"))
    assert "No graded" in send(a, "How am I doing?")["reply"]
    doc = a.post("/api/upload", files={"file": ("networks.pdf", sample())}).json()
    url = f'/api/doc/{doc["id"]}'
    first, second = a.get(url).json()["concepts"][:2]
    a.post(url + "/visit", json={"topic": second["id"]})
    assert second["title"] in send(a, "Where did I leave off?")["reply"]
    assert "routers" in send(a, "Explain this topic", topic=first["id"])["reply"]
    assert "packet loss" in send(a, "What is congestion?")["reply"]
    q = a.post(url + "/quiz", json={"topic": first["id"], "count": 1}).json()
    a.post(url + "/submit", json={"id": q["id"], "answers": {}})
    focus = send(a, "What should I study next?", topic=second["id"])["reply"]
    assert "mastery" in focus and first["title"] in focus and "due" in focus
    assert "0%" in send(a, "Show my progress")["reply"]
    assert b.get(path).json() == []
    assert b.post(path, json={"message": "hi", "topic": first["id"]}).status_code == 404
    assert "packet loss" not in send(b, "What is congestion?")["reply"]
    assert "Isha" not in send(b, "hello")["reply"]
    assert a.post(path + "/clear", json={}).is_success
    assert a.get(path).json() == [] and len(b.get(path).json()) == 2
    assert "0%" in send(a, "Show my progress")["reply"]
    a.post(url + "/clear", json={})
    assert "No graded" in send(a, "Show my progress")["reply"]


def test_chat_context_and_memory(monkeypatch):
    a = student("chat-c@example.org", "Deepa Kumar")
    a.post("/api/profile", json={"profile": {
        "Degree or course": "BTech", "Vision (optional)": "Low vision",
        "email": "hidden@example.org", "done": True,
    }})
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    with patch("app.agents.ask", return_value={"text": "Study algebra."}) as ask:
        send(a, "private local question")
        ask.assert_not_called()
        send(a, "Help me prepare", gemini=True)
        send(a, "Explain more", gemini=True)
        role, payload = ask.call_args.args
        assert role == "study_chat"
        assert payload["profile"] == {"first_name": "Deepa", "Degree or course": "BTech"}
        assert payload["history"] == [{"message": "Help me prepare", "reply": "Study algebra."}]
        assert "private local question" not in str(payload)
        ask.side_effect = HTTPException(503, "offline")
        local = send(a, "Make a study plan", gemini=True)
        assert local["fallback"] and local["reason"] == "offline"
    for n in range(CHAT_LIMIT):
        send(a, "hello " + str(n))
    user_id = a.get("/api/me").json()["id"]
    a.post("/api/logout", json={})
    assert a.get("/api/study-chat").status_code == 401
    a.post("/api/auth/login", json={"email": "chat-c@example.org", "password": "example-pass"})
    assert a.get("/api/study-chat").json()[0]["message"] == "hello 0"
    with Session() as s:
        assert s.query(StudyTurn).filter_by(user=user_id).count() == CHAT_LIMIT
