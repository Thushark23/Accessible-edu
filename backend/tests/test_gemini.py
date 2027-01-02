import json
from unittest.mock import patch
import httpx
import pytest
from fastapi import HTTPException
from .test_flow import c, post, tmp, sample
from app.agents import ask, embed, embedding_model


def test_daily_quota_uses_backup_then_skips_exhausted_model(monkeypatch):
    from app import agents
    from google.genai.errors import ClientError
    from types import SimpleNamespace

    monkeypatch.setenv("GEMINI_API_KEY", "test-only")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    monkeypatch.delenv("GEMINI_FALLBACK_MODEL", raising=False)
    monkeypatch.setenv("GEMINI_MIN_INTERVAL_SEC", "0")
    monkeypatch.setattr(agents, "_quota_until", {})
    exhausted = ClientError(429, {"error": {"message": "RequestsPerDayPerProjectPerModel"}})
    ok = SimpleNamespace(text='{"text":"Hello"}')
    with patch("app.agents.client") as factory:
        generate = factory.return_value.models.generate_content
        generate.side_effect = [exhausted, ok, ok, exhausted]
        for _ in range(2):
            result = ask("study_chat", {"message": "Hello"})
            assert result == {"text": "Hello", "model": "gemini-3.1-flash-lite"}
        assert [c.kwargs["model"] for c in generate.call_args_list] == [
            "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.1-flash-lite",
        ]
        for _ in range(2):
            with pytest.raises(HTTPException, match="daily quota"):
                ask("study_chat", {"message": "Hello"})
        assert generate.call_count == 4


def test_gemini_sdk(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-credential")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    monkeypatch.setenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-2")
    seen = []

    def send(self, request, **kwargs):
        body = json.loads(request.content)
        seen.append(body)
        if request.url.path.endswith(":generateContent"):
            assert "gemini-3.5-flash-lite" in request.url.path
            image = body["contents"][0]["parts"][1]["inlineData"]
            assert image.get("mimeType", image.get("mime_type")) == "image/png"
            assert image["data"] == "c2FtcGxl"
            assert body["generationConfig"]["responseMimeType"] == "application/json"
            assert body["generationConfig"]["responseJsonSchema"]["properties"]["text"]
            data = {
                "candidates": [
                    {
                        "content": {
                            "role": "model",
                            "parts": [{"text": json.dumps({"text": "TCP"})}],
                        }
                    }
                ]
            }
        else:
            assert "gemini-embedding-2" in request.url.path
            assert len(body["requests"]) == 2
            data = {"embeddings": [{"values": [v] * 768} for v in [0.1, 0.2]]}
        return httpx.Response(200, json=data, request=request)

    with patch.object(httpx.Client, "send", send):
        assert ask("ocr", {}, b"sample")["text"] == "TCP"
        assert len(embed(["one", "two"])) == 2
    assert len(seen) == 2


def test_empty_ocr_returns_blank(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-credential")
    monkeypatch.setenv("GEMINI_MIN_INTERVAL_SEC", "0")

    def send(self, request, **kwargs):
        return httpx.Response(
            200,
            json={"candidates": [{"content": {"role": "model", "parts": [{"text": ""}]}}]},
            request=request,
        )

    with patch.object(httpx.Client, "send", send):
        assert ask("ocr", {}, b"sample") == {"text": ""}


def test_configuration(tmp_path):
    from configure import configure
    from dotenv import dotenv_values

    path = tmp_path / ".env"
    path.write_text("YOUTUBE_API_KEY=unchanged\nSECRET_KEY=\n", encoding="utf8")
    configure(tmp_path, "test-only-placeholder")
    initial = dotenv_values(path)
    assert len(initial["SECRET_KEY"]) == 64
    configure(tmp_path, "another-test-placeholder")
    updated = dotenv_values(path)
    assert updated["GEMINI_API_KEY"] == "another-test-placeholder"
    assert updated["YOUTUBE_API_KEY"] == "unchanged"
    assert updated["SECRET_KEY"] == initial["SECRET_KEY"]


def test_quota_and_missing_key(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    with pytest.raises(HTTPException, match="GEMINI_API_KEY"):
        ask("prompt", {})
    monkeypatch.setenv("GEMINI_API_KEY", "test-credential")
    from google.genai.errors import ClientError

    with patch("app.agents.client") as factory:
        factory.return_value.models.generate_content.side_effect = ClientError(
            429, {"error": {"message": "secret"}}
        )
        with pytest.raises(HTTPException, match="quota") as ex:
            ask("prompt", {})
        assert "secret" not in ex.value.detail


def test_tutor_answers_the_question(monkeypatch):
    from app.agents import TutorAnswer

    monkeypatch.setenv("GEMINI_MIN_INTERVAL_SEC", "0")
    page = (
        "Network configuration includes several protocols and parameters. "
        "For automated network configuration, the client can use DHCP."
    )
    direct = TutorAnswer(
        explanation="DHCP (Dynamic Host Configuration Protocol) automatically assigns "
        "network settings. For example, your home router leases your phone an IP "
        "address when you join Wi-Fi.",
        note_evidence="The notes mention DHCP for automatic configuration.",
        follow_up="How does a lease work?",
        pages=[4],
    )
    with patch("app.agents.client") as client:
        generate = client.return_value.models.generate_content
        answers = [
            direct.model_copy(update={"explanation": page}),
            direct.model_copy(update={"pages": [99]}),
            direct,
        ]
        from unittest.mock import Mock
        generate.side_effect = [Mock(text=x.model_dump_json()) for x in answers]
        result = ask("teach", dict(sources={4: page}, question="What is DHCP?"))
        assert result == direct.model_dump()
        assert generate.call_count == 3
        instructions = generate.call_args.kwargs["config"].system_instruction
        assert "first sentence" in instructions and "established subject knowledge" in instructions
        assert "Use only the supplied evidence" not in instructions


def test_tutor_selects_evidence_and_history(monkeypatch):
    from app.db import Session, add, Chunk

    monkeypatch.chdir(tmp.name)
    post("auth/signup", name="Tara", email="tutor@example.org", password="example-pass")
    doc = c.post("/api/upload", files={"file": ("network.pdf", sample())}).json()["id"]
    base = f"doc/{doc}"
    topic = c.get("/api/" + base).json()["concepts"][0]["id"]
    with Session.begin() as s:
        for i in range(6):
            add(s, Chunk, doc=doc, page=1, body=f"Unrelated heading {i}")
        add(s, Chunk, doc=doc, page=1, body="DHCP provides configuration.")
    with patch("app.main.ask", return_value=dict(
        explanation="An answer", follow_up="More?", pages=[1],
    )) as model:
        first = post(base + "/teach", topic=topic, question="What is DHCP?")
        assert model.call_args.args[1]["sources"][1].strip().startswith("DHCP")
        post(base + "/teach", topic=topic, question="Explain routing")
        assert model.call_args.args[1]["history"] == []
        post(base + "/teach", topic=topic, question="Explain more", reply_to=first["id"])
        assert model.call_args.args[1]["history"] == [
            {"question": "What is DHCP?", "answer": "An answer"}
        ]
        assert len(c.get("/api/" + base).json()["messages"]) == 3


def test_reindex(monkeypatch):
    monkeypatch.chdir(tmp.name)
    post(
        "auth/signup",
        name="Reader",
        email="reader@example.org",
        password="sample-password",
    )
    id = c.post("/api/upload", files={"file": ("old.pdf", sample())}).json()["id"]
    path = f"doc/{id}"
    monkeypatch.setenv("GEMINI_API_KEY", "mock")
    assert c.get("/api/" + path).json()["needs_index"]
    with patch(
        "app.ingest.embed", side_effect=lambda texts: [[0.3] * 768 for t in texts]
    ):
        post(path + "/reindex")
    d = c.get("/api/" + path).json()
    assert d["embedding_model"] == embedding_model() and not d["needs_index"]
    monkeypatch.setenv("GEMINI_EMBEDDING_MODEL", "other")
    assert c.get("/api/" + path).json()["needs_index"]
    post(path + "/delete")
