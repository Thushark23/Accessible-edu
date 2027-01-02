"""Regression tests for persistent authentication, upload and focused tutoring."""
from unittest.mock import patch

import pymupdf as fitz
from fastapi import HTTPException
from fastapi.testclient import TestClient

from .test_flow import app, engine


def client():
    return TestClient(app, headers={"x-study": "1"})


def test_reopen_database_and_login(monkeypatch, tmp_path):
    creds = {"email": "Restart@Example.org", "password": " preserve spaces "}
    with client() as c:
        assert c.post("/api/auth/signup", json=dict(creds, name="Test")).is_success
        assert c.post("/api/logout").is_success
    engine.dispose()
    monkeypatch.chdir(tmp_path)
    with client() as c:
        assert c.post("/api/auth/login", json=dict(creds, password="preserve spaces")).status_code == 401
        assert c.post("/api/auth/login", json=dict(creds, email="  restart@example.org ")).is_success
        assert c.get("/api/me").json()["name"] == "Test"


def test_report_definition_and_provider_outage(monkeypatch):
    with fitz.open() as pdf:
        for text in (
            "Abstract\nThis report examines ransomware detection. We compare three classifiers.",
            "Background\nRansomware is malicious software that blocks access to files. "
            "It demands a payment to restore access.",
            "Glossary\nA thermistor is a resistor that changes resistance with temperature.",
        ):
            pdf.new_page().insert_textbox((50, 60, 500, 500), text, fontsize=14)
        data = pdf.tobytes()
    with client() as c:
        assert c.post("/api/auth/signup", json=dict(name="Alex", email="report@example.org", password="temporary-pass")).is_success
        monkeypatch.setenv("GEMINI_API_KEY", "mock")
        with patch("app.ingest.ask", side_effect=HTTPException(503,"Busy")) as outline, patch("app.ingest.embed") as embed:
            doc = c.post("/api/upload", files={"file": ("report.pdf", data)}).json()
            assert outline.call_count == 1
            embed.assert_not_called()
        path = f'/api/doc/{doc["id"]}'
        detail = c.get(path).json()
        assert detail["stage"] == "Ready"
        assert c.get(path + "/file/2").headers["content-type"] == "image/png"
        topic = detail["concepts"][0]["id"]
        offline = c.post("/api/study-chat", json=dict(topic=topic, message="What is DHCP?")).json()
        assert "offline glossary" in offline["reply"] and "page" not in offline["reply"]
        for term, text, page in [("ransomeware","malicious software",2),("thermistor","resistance",3)]:
            query = f"What is {term}?"
            reply = c.post("/api/study-chat", json=dict(topic=topic,message=query)).json()["reply"]
            assert text in reply and f"page {page}" in reply
            assert "abstract" not in reply.lower()
            with patch("app.main.ask", side_effect=HTTPException(503,"Busy")), patch("app.agents.embed") as remote:
                answer = c.post(path+"/teach",json=dict(topic=topic,question=query)).json()["info"]
                assert answer["local"] and text in answer["explanation"]
                assert answer["pages"] == [page]
                remote.assert_not_called()
