import logging, random, re, os, httpx
from .db import *
from .agents import ask, key, HTTPException, rank
from .ml import trace
from .impact import build_review, make_item, question_pool

log = logging.getLogger(__name__)


def keyword_items(targets, pages, count, mode="Simple English"):
    """Build distinct blanks in coverage order, skipping sparse pages."""
    candidates = {}
    for topic in targets:
        if topic.page in candidates:
            continue
        lines, words, pool = question_pool(pages[topic.page])
        random.shuffle(pool)
        if len(words) >= 4:
            candidates[topic.page] = (lines, pool, words)

    seen, pairs = set(), []
    while len(pairs) < count:
        before = len(pairs)
        for topic in targets:
            if topic.page not in candidates:
                continue
            lines, pool, words = candidates[topic.page]
            while pool:
                line, word, question = pool.pop()
                if question in seen:
                    continue
                seen.add(question)
                pairs.append((topic, make_item(question, word, words, lines[line], mode)))
                break
            if len(pairs) == count:
                break
        if len(pairs) == before:
            break
    return pairs


def diagnostic_items(s, targets, pages, count, settings):
    chosen = [targets[i % len(targets)] for i in range(count)]
    mastery = {m.topic: m.info for m in s.query(Master).filter_by(doc=chosen[0].doc)}
    prompts = [
        dict(topic=a.title, page=a.page, mastery=mastery.get(a.id, {}))
        for a in chosen
    ]
    mode = settings.get("mode", "Simple English")
    if count == 1:
        item = ask("quiz", dict(
            **prompts[0], mode=mode, settings=settings, source=pages[chosen[0].page][:11000],
        ))
        return [(chosen[0], item)]
    result = ask("quiz_batch", dict(
        mode=mode, settings=settings, targets=prompts,
        sources={a.page: pages[a.page][:6000] for a in chosen},
    ))
    return list(zip(chosen, result["items"], strict=True))


def quiz(s, d, t, b):
    # Only the impact endpoint may link a follow-up to another result.
    b = {k: v for k, v in b.items() if k in {
        "scope", "kind", "reference", "mode", "count", "difficulty", "minutes", "local", "topic",
    }}
    pool = s.query(Topic).filter_by(doc=d.id).order_by(Topic.id).all()
    targets = (
        [t]
        if b.get("scope") == "Topic"
        else [r for r in pool if b.get("scope") != "Chapter" or r.chapter == t.chapter]
    )
    if b.get("kind") == "Prerequisite":
        foundations = {e.src for e in s.query(Edge).filter_by(doc=d.id, dst=t.id)}
        targets = [r for r in pool if r.id in foundations] or targets
    try:
        count = min(12, max(1, int(b.get("count", 3))))
    except (TypeError, ValueError):
        raise HTTPException(422, "Choose a valid number of questions.")
    pages = dict(s.query(Page.num, Page.body).filter_by(doc=d.id).all())
    targets = [a for a in targets if pages.get(a.page, "").strip()]
    targets.sort(key=lambda a: a.id != t.id)
    # Prefer content over covers and section dividers, within the requested scope.
    substantial = [a for a in targets if len(pages[a.page].strip()) >= 80]
    pairs, notices = [], []
    if not b.get("local") and targets and key():
        try:
            pairs = diagnostic_items(s, substantial or targets, pages, count, b)
        except HTTPException as exc:
            if exc.status_code not in (502, 503):
                raise
            log.warning(
                "AI quiz generation failed mode=%s count=%d status=%d detail=%s; falling back to English keyword practice",
                b.get("mode", "Simple English"),
                count,
                exc.status_code,
                exc.detail,
            )
            notices.append("AI questions were unavailable. Using English keyword practice.")
    if not pairs:
        language = "Kannada" if not notices and b.get("mode") == "Kannada" else "Simple English"
        pairs = keyword_items(targets, pages, count, language)
        b = {**b, "mode": language, "local": True}
    if not pairs:
        raise HTTPException(
            422, "Too little usable text in this selection. Choose Document coverage or material with more text."
        )
    if len(pairs) < count:
        notices.append(f"Only {len(pairs)} distinct questions could be made from this selection.")

    q = add(s, Quiz, doc=d.id, topic=t.id, info=b)
    out = []
    for a, x in pairs:
        row = add(s, Question, doc=d.id, topic=a.id, quiz=q.id, info=x)
        out.append(dict(id=row.id, question=x["question"], options=x["options"], page=a.page))
    return dict(id=q.id, items=out, mode=b.get("mode"), notice=" ".join(notices))


def impact(s, d, b):
    """Make or reopen one local follow-up for a completed attempt in this document."""
    if type(b.get("baseline")) is not int:
        raise HTTPException(422, "Choose a completed assessment.")
    base = s.query(Result).filter_by(doc=d.id, id=b["baseline"]).with_for_update().first()
    if not base or base.info.get("impact_from"):
        raise HTTPException(404, "Original assessment unavailable.")
    link = base.info.get("impact")
    if link and link.get("after"):
        raise HTTPException(409, "This comparison is complete. Open it in Progress.")
    if not link:
        original = s.query(Quiz).filter_by(doc=d.id, id=base.quiz).one()
        mode = original.info.get("mode", "Simple English")
        pages = {row["page"] for row in base.info["rows"]}
        text = dict(s.query(Page.num, Page.body).filter_by(doc=d.id).filter(Page.num.in_(pages)).all())
        review, pairs = build_review(base.info["rows"], text, mode)
        if not pairs:
            # Leave the original attempt unlinked. An empty follow-up cannot be
            # graded and a partial one would distort the before/after score.
            return dict(id=None, baseline=base.id, items=[], review=review, mode=mode)
        q = add(s, Quiz, doc=d.id, topic=base.topic, info=dict(
            local=True, mode=mode, impact_from=base.id, review=review,
        ))
        for topic, item in pairs:
            add(s, Question, doc=d.id, topic=topic, quiz=q.id, info=item)
        base.info = {**base.info, "impact": {"quiz": q.id, "diagnostic": not original.info.get("local")}}
    else:
        q = s.query(Quiz).filter_by(doc=d.id, id=link["quiz"]).one()
    items = [
        dict(id=item.id, question=item.info["question"], options=item.info["options"], page=page)
        for item, page in s.query(Question, Topic.page).join(Topic, Topic.id == Question.topic)
        .filter(Question.quiz == q.id, Question.doc == d.id).order_by(Question.id)
    ]
    return dict(id=q.id, baseline=base.id, items=items, review=q.info["review"],
                mode=q.info["mode"], draft=q.info.get("draft"), link=base.info["impact"])


def save_impact(s, d, b):
    q = s.query(Quiz).filter_by(doc=d.id, id=b.get("id")).with_for_update().first()
    if not q or not q.info.get("impact_from") or s.query(Result).filter_by(quiz=q.id).first():
        raise HTTPException(409, "Follow-up unavailable or already submitted.")
    ids = {str(i) for (i,) in s.query(Question.id).filter_by(quiz=q.id)}
    answers, index = b.get("answers"), b.get("index")
    review = b.get("review") is True
    size = len(q.info["review"]) if review else len(ids)
    if (type(index) is not int or not 0 <= index < size or not isinstance(answers, dict)
            or any(k not in ids or type(v) is not int or v not in range(4) for k, v in answers.items())):
        raise HTTPException(422, "Invalid follow-up answers.")
    flags = b.get("flags", {})
    if not isinstance(flags, dict) or not set(flags) <= set(map(str, range(len(ids)))):
        raise HTTPException(422, "Invalid review markers.")
    draft = dict(answers=answers, index=index, review=review, flags={k: True for k in flags if flags[k]})
    q.info = {**q.info, "draft": draft}
    return {"saved": True}


def grade(s, d, b):
    q = s.query(Quiz).filter_by(doc=d.id, id=b["id"]).with_for_update().first()
    if not q or s.query(Result).filter_by(quiz=q.id).first():
        raise HTTPException(409, "Attempt unavailable or already graded.")
    baseline = q.info.get("impact_from")
    if baseline:
        base = s.query(Result).filter_by(doc=d.id, id=baseline).with_for_update().one()
        link = base.info.get("impact", {})
        if link.get("quiz") != q.id or link.get("after"):
            raise HTTPException(409, "This follow-up is no longer available.")
    rows = []
    for r in s.query(Question).filter_by(quiz=q.id).order_by(Question.id):
        a = b["answers"].get(str(r.id), -1)
        y = a == r.info["correct"]
        t = s.get(Topic, r.topic)
        add(
            s,
            Answer,
            doc=d.id,
            topic=t.id,
            question=r.id,
            info=dict(choice=a, correct=y),
        )
        p = trace(
            s, t, y, q.info.get("mode", "Simple English"), r.info["question"][:100]
        )
        rows.append(
            dict(**r.info, choice=a, ok=y, p=p, topic=t.id, title=t.title, page=t.page)
        )
    result = dict(rows=rows, score=round(100 * sum(r["ok"] for r in rows) / len(rows)),
                  local=bool(q.info.get("local")))
    if baseline:
        result["impact_from"] = baseline
        result["before_score"] = base.info["score"]
        q.info = {k: v for k, v in q.info.items() if k not in ("draft", "review")}
    saved = add(s, Result, doc=d.id, topic=q.topic, quiz=q.id, info=result)
    if baseline:
        base.info = {**base.info, "impact": {**link, "after": saved.id}}
    return dump(saved)


def videos(s, d, t, b):
    k = os.getenv("YOUTUBE_API_KEY")
    if not k:
        raise HTTPException(503, "Set YOUTUBE_API_KEY in backend/.env and restart.")

    def api(route, **kw):
        try:
            r = httpx.get(
                "https://www.googleapis.com/youtube/v3/" + route,
                params=dict(key=k, **kw),
                timeout=15,
            )
            r.raise_for_status()
            return r.json()["items"]
        except Exception:
            raise HTTPException(503, "Check YouTube API key, quota and connection.")

    lang = "kn" if b.get("mode") == "Kannada" else "en"
    ids = [
        v["id"]["videoId"]
        for v in api(
            "search",
            part="snippet",
            q=d.subject + " " + t.title + " lecture " + lang,
            type="video",
            videoEmbeddable="true",
            relevanceLanguage=lang,
            maxResults=6,
        )
    ]
    if not ids:
        return []
    rows = []
    for v in api("videos", part="snippet,contentDetails", id=",".join(ids)):
        a = v["snippet"]
        language = a.get("defaultAudioLanguage", "unknown")
        match = set(t.title.lower().split()) & set(a["title"].lower().split())
        x = dict(
            id=v["id"],
            title=a["title"],
            channel=a["channelTitle"],
            image=a["thumbnails"]["medium"]["url"],
            language=language,
            duration=v["contentDetails"]["duration"][2:],
            rank=len(match)
            + int(language.startswith(lang))
            + int("lecture" in a["title"].lower()),
        )
        rows.append(dump(add(s, Video, doc=d.id, topic=t.id, info=x)))
    return sorted(rows, key=lambda r: -r["info"]["rank"])


def timestamp(raw, q):
    from .agents import embed, client
    from types import SimpleNamespace

    rows = []
    for segment in re.split(r"\n\s*\n", raw.replace("\r", ""))[:150]:
        m = re.search(r"(?:(\d+):)?(\d+):(\d+)[.,]\d+ --> [^\n]+\n(.+)", segment, re.S)
        if m:
            rows.append(
                SimpleNamespace(
                    start=int(m[1] or 0) * 3600 + int(m[2]) * 60 + int(m[3]),
                    body=m[4][:400],
                )
            )
    if not rows:
        raise HTTPException(422, "Provide valid VTT or SRT captions.")
    client()
    for a, v in zip(rows, embed([r.body for r in rows])):
        a.vector = v
    a = rank(rows, q)[0]
    return dict(start=a.start, text=a.body)
