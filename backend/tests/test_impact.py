from collections import Counter
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.impact import build_review
from .test_flow import app, sample


def student(name):
    c = TestClient(app, headers={"x-study": "1"})
    login = dict(name=name, email=name + "@example.org", password="practice-password")
    assert c.post("/api/auth/signup", json=login).is_success
    return c, login


def test_matched_follow_up_and_resume(monkeypatch):
    c, login = student("impact")
    other, _ = student("different")
    doc = c.post("/api/upload", files={"file": ("networks.pdf", sample())}).json()
    path = f'/api/doc/{doc["id"]}'

    def action(name, **data):
        response = c.post(path + "/" + name, json=data)
        assert response.is_success, response.text
        return response.json()

    def detail():
        return c.get(path).json()

    monkeypatch.setenv("GEMINI_API_KEY", "configured-for-test")
    with (
        patch("app.agents.client", side_effect=AssertionError("Remote call")),
        patch("app.practice.ask", side_effect=AssertionError("Generated quiz")),
        patch("app.main.ask", side_effect=AssertionError("Generated review")),
    ):
        initial = action("quiz", count=5, local=True, impact_from=12345)
        first = action("submit", id=initial["id"], answers={})
        assert first["info"]["score"] == 0 and "impact_from" not in first["info"]
        follow = action("impact", baseline=first["id"])
        assert follow["link"] == detail()["results"][0]["info"]["impact"]
        assert len(follow["items"]) == 5
        assert Counter(q["page"] for q in initial["items"]) == Counter(q["page"] for q in follow["items"])
        stems = {q["question"] for q in initial["items"] + follow["items"]}
        assert len(stems) == 10
        assert all("correct" not in q and "reason" not in q for q in follow["items"])
        assert sum(card["missed"] for card in follow["review"]) == 5
        assert all(card["notes"] for card in follow["review"])
        assert other.post(path + "/impact", json={"baseline": first["id"]}).status_code == 404
        source = {p["num"]: " ".join(p["body"].split()) for p in detail()["pages"]}
        answers = {
            str(q["id"]): next(i for i, option in enumerate(q["options"])
                               if q["question"].replace("____", option) + "." in source[q["page"]])
            for q in follow["items"]
        }
        draft = dict(index=2, review=False, flags={"0": True}, answers=answers)
        assert c.post(path + "/impact-save", json=dict(id=follow["id"], index=9, answers={})).status_code == 422
        action("impact-save", id=follow["id"], **draft)
        c.post("/api/logout", json={})
        c.post("/api/auth/login", json=login)
        resumed = action("impact", baseline=first["id"])
        assert resumed["items"] == follow["items"] and resumed["draft"] == draft
        after = action("submit", id=follow["id"], answers=answers)
        assert after["info"]["score"] == 100 and after["info"]["before_score"] == 0
        assert after["info"]["impact_from"] == first["id"]
        assert detail()["results"][0]["info"]["impact"]["after"] == after["id"]
        assert sum(m["info"]["n"] for m in detail()["mastery"]) == 10
        for name, data in [("impact", {"baseline": first["id"]}),
                           ("submit", {"id": follow["id"], "answers": {}}),
                           ("impact-save", dict(id=follow["id"], **draft))]:
            assert c.post(path + "/" + name, json=data).status_code == 409
        message = dict(message="Show my learning impact", gemini=True)
        reply = c.post("/api/study-chat", json=message).json()
        assert reply["engine"] == "Local ML" and "+100 percentage points" in reply["reply"]
        assert "+100" not in other.post("/api/study-chat", json=message).json()["reply"]
        action("clear")
        assert not detail()["results"]
        assert c.post(path + "/impact", json={"baseline": first["id"]}).status_code == 404


def test_kannada_review_and_sparse_notes():
    row = dict(topic=1, title="ಜಾಲ", page=1, p=0.4, ok=False,
               question="ಜಾಲ ಎಂದರೇನು?", options=["ಜಾಲ", "ಮಾಹಿತಿ", "ಪಠ್ಯ", "ಸಾಧನ"], correct=0)
    pages = {1: "ಕಂಪ್ಯೂಟರ್ ಜಾಲವು ಅನೇಕ ಸಾಧನಗಳನ್ನು ಸಂಪರ್ಕಿಸುತ್ತದೆ. ಜಾಲದಲ್ಲಿ ಸಾಧನಗಳು ಮಾಹಿತಿಯನ್ನು ಹಂಚಿಕೊಳ್ಳುತ್ತವೆ."}
    review, questions = build_review([row], pages, "Kannada")
    assert review[0]["mastery"] == 40
    assert questions[0][1]["question"].startswith("ಖಾಲಿ ಜಾಗ")
    review, questions = build_review([row, dict(row, topic=2, page=2)], {**pages, 2: "Title"}, "Kannada")
    assert not questions
    assert review[0]["notes"] and review[1]["short"]


def test_review_still_opens_when_no_new_questions_remain():
    c, _ = student("shortnotes")
    doc = c.post("/api/upload", files={"file": ("networks.pdf", sample())}).json()
    path = f'/api/doc/{doc["id"]}'
    initial = c.post(path + "/quiz", json={"count": 3, "local": True}).json()
    result = c.post(path + "/submit", json={"id": initial["id"], "answers": {}}).json()
    with (
        patch("app.impact.question_pool", return_value=(["A short page about networks"], {}, [])),
        patch("app.agents.client", side_effect=AssertionError("Remote call")),
    ):
        for _ in range(2):
            response = c.post(path + "/impact", json={"baseline": result["id"]})
            assert response.is_success
            review = response.json()
            assert review["id"] is None and not review["items"]
            assert all(t["short"] for t in review["review"])
            assert sum(t["missed"] for t in review["review"]) == 3
    assert "impact" not in c.get(path).json()["results"][0]["info"]


def test_original_diagnostic_is_preserved_and_linked_even_after_another_quiz(monkeypatch):
    c, _ = student("baseline")
    doc = c.post("/api/upload", files={"file": ("networks.pdf", sample())}).json()
    path = f'/api/doc/{doc["id"]}'
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    item = dict(question="ಪ್ಯಾಕೆಟ್‌ಗಳು ಯಾವುದರ ಮೂಲಕ ಸಾಗುತ್ತವೆ?",
                options=["routers", "buffers", "files", "messages"], correct=0, reason="ಜಾಲ")
    with patch("app.practice.ask", return_value=item) as diagnostic:
        quiz = c.post(path + "/quiz", json={"count": 1, "mode": "Kannada"}).json()
        baseline = c.post(path + "/submit", json={
            "id": quiz["id"], "answers": {str(quiz["items"][0]["id"]): 0},
        }).json()
        follow = c.post(path + "/impact", json={"baseline": baseline["id"]}).json()
        assert follow["items"][0]["question"].startswith("ಖಾಲಿ ಜಾಗ")
        separate = c.post(path + "/quiz", json={"local": True, "count": 1}).json()
        c.post(path + "/submit", json={"id": separate["id"], "answers": {}})
        after = c.post(path + "/submit", json={"id": follow["id"], "answers": {}}).json()
        assert diagnostic.call_count == 1
        assert after["info"]["before_score"] == 100 and after["info"]["score"] == 0
        original, unrelated, final = c.get(path).json()["results"]
        assert original["info"]["impact"]["diagnostic"]
        assert original["info"]["impact"]["after"] == final["id"]
        assert "impact" not in unrelated["info"]
