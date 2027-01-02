from unittest.mock import patch

from .test_flow import sample
from .test_impact import student
from app.notes import extract_points


def test_short_notes_are_local_editable_and_scoped(monkeypatch):
    c, login = student("short-notes")
    other, _ = student("other-notes")
    doc = c.post("/api/upload", files={"file": ("networks.pdf", sample())}).json()
    path = f'/api/doc/{doc["id"]}'
    material = c.get(path).json()
    topic = material["concepts"][0]
    url = path + "/short-notes"
    body = {"scope": "Document", "topic": topic["id"]}
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    with (
        patch("app.agents.client", side_effect=AssertionError("Remote call")),
        patch("app.main.ask", side_effect=AssertionError("Generated summary")),
    ):
        draft = c.post(url, json=body).json()["points"]
        assert 2 <= len(draft) <= 5
        assert {p["page"] for p in draft} == {1, 2}
        source = {p["num"]: " ".join(p["body"].split()) for p in material["pages"]}
        assert all(p["text"] in source[p["page"]] for p in draft)
        assert not c.get(path).json()["saved"]
        assert other.post(url, json=body).status_code == 404
        created = c.post(url, json=dict(body, points=draft)).json()
        draft[0]["text"] = "My own revision point"
        edited = c.post(url, json=dict(body, points=draft)).json()
        assert created["id"] == edited["id"]
        body["scope"] = "Topic"
        points = c.post(url, json=body).json()["points"]
        assert {p["page"] for p in points} == {topic["page"]}
        assert c.post(url, json=dict(body, points=draft)).status_code == 422
        assert c.post(url, json=dict(body, points=[{"text": " "}])).status_code == 422
        assert c.post(url, json=dict(body, points=points)).is_success
        c.post("/api/logout", json={})
        c.post("/api/auth/login", json=login)
        document_notes, topic_notes = c.get(path).json()["saved"]
        assert document_notes["info"]["points"] == draft
        assert topic_notes["info"]["points"] == points


def test_short_notes_ignore_repetition_and_keep_kannada():
    sentence = "ಕಂಪ್ಯೂಟರ್ ಜಾಲವು ಅನೇಕ ಸಾಧನಗಳನ್ನು ಸಂಪರ್ಕಿಸುತ್ತದೆ"
    assert extract_points([(1, sentence + "."), (2, sentence + ".")], "ಜಾಲ") == [
        {"page": 1, "text": sentence}
    ]
    assert extract_points([(1, "Title")], "") == []


def test_gemini_notes_use_performance_only_when_available(monkeypatch):
    from fastapi import HTTPException
    c, _ = student("adaptive-notes")
    doc = c.post("/api/upload", files={"file": ("networks.pdf", sample())}).json()
    path = f'/api/doc/{doc["id"]}'
    topic = c.get(path).json()["concepts"][0]
    body = dict(topic=topic["id"], scope="Topic", gemini=True, mode="Kannada")
    url = path + "/short-notes"
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    generated = [{"page": topic["page"], "text": "ಜಾಲವು ಸಂದೇಶಗಳನ್ನು ಪ್ಯಾಕೆಟ್‌ಗಳಾಗಿ ವಿಭಜಿಸುತ್ತದೆ."}]
    with patch("app.notes.ask", return_value={"points": generated}) as ask:
        first = c.post(url, json=body).json()
        assert not first["personalized"] and first["engine"] == "Gemini"
        initial = c.post(path + "/quiz", json={**body, "count": 1, "local": True}).json()
        c.post(path + "/submit", json={"id": initial["id"], "answers": {}})
        result = c.post(url, json=body).json()
        assert result["personalized"] and result["points"] == generated
        role, payload = ask.call_args.args
        assert role == "short_notes" and payload["mode"] == "Kannada"
        assert payload["performance"][topic["page"]]["missed"] == 1
        assert set(payload["sources"]) == {topic["page"]}
        ask.return_value = {"points": [dict(page=999, text="Unsupported")]}
        assert c.post(url, json=body).json()["engine"] == "Local ML"
        ask.side_effect = HTTPException(503, "Unavailable")
        fallback = c.post(url, json=body).json()
        assert fallback["points"] and fallback["engine"] == "Local ML"
        ask.reset_mock()
        assert c.post(url, json=dict(body, gemini=False)).json()["engine"] == "Local ML"
        ask.assert_not_called()
