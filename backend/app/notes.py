"""Extract brief, source-linked revision points on the local machine."""

import re

from fastapi import HTTPException
from .db import Master, Page, Saved, Topic, add, dump
from .agents import ask, key
from .impact import source_sentences


def extract_points(pages, title, performance=None):
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity

    candidates, seen = [], set()
    # Give later pages a chance even in long textbooks.
    per_page = max(4, 1200 // max(1, len(pages)))
    for page, body in pages:
        added = 0
        for line in source_sentences(body):
            line = line.lstrip("•●▪–- \t")
            key = " ".join(line.casefold().split())
            if (key in seen or len(line) > 280 or len(key.split()) < 4
                    or not any(c.isalpha() for c in line) or re.search(r"https?://|www\.", key)):
                continue
            candidates.append(dict(page=page, text=line))
            seen.add(key)
            added += 1
            if added >= per_page:
                break
    if not candidates:
        return []

    # Character features work across English and Kannada, including inflections.
    model = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 4), max_features=24000)
    matrix = model.fit_transform(item["text"] for item in candidates)
    centrality = cosine_similarity(matrix, matrix.mean(axis=0).A).ravel()
    relevance = (matrix @ model.transform([title or ""]).T).toarray().ravel()
    scores = centrality + 0.65 * relevance
    if performance:
        # Prefer material from less familiar pages, with no bonus for untested pages.
        for index, item in enumerate(candidates):
            state = performance.get(item["page"])
            if state:
                scores[index] += 0.6 * (1 - state["mastery"])
    chosen = []
    for _ in range(min(5, len(candidates))):
        i = int(scores.argmax())
        if scores[i] == float("-inf"):
            break
        chosen.append(i)
        # Downrank repeated ideas and prefer coverage of different pages.
        similarity = (matrix @ matrix[i].T).toarray().ravel()
        scores -= 0.55 * similarity
        scores[similarity > 0.75] = float("-inf")
        scores[i] = float("-inf")
        for j, item in enumerate(candidates):
            if item["page"] == candidates[i]["page"]:
                scores[j] -= 0.25
    return [candidates[i] for i in sorted(chosen)]


def short_notes(s, d, b):
    topic = s.query(Topic).filter_by(doc=d.id, id=b.get("topic")).first()
    if not topic:
        raise HTTPException(404, "Choose a topic from this material.")
    whole = b.get("scope") == "Document"
    pages = s.query(Page).filter_by(doc=d.id)
    if not whole:
        pages = pages.filter_by(num=topic.page)
    if "points" not in b:
        source = pages.with_entities(Page.num, Page.body).order_by(Page.num).all()
        history = s.query(Topic, Master.info).join(Master, Master.topic == Topic.id).filter(
            Topic.doc == d.id, Master.doc == d.id)
        if not whole:
            history = history.filter(Topic.id == topic.id)
        performance = {}
        for concept, state in history:
            if state.get("n") and state["p"] < performance.get(concept.page, {}).get("mastery", 2):
                performance[concept.page] = dict(topic=concept.title, mastery=state["p"], missed=state["wrong"])
        title = (d.subject or "") if whole else topic.title
        focus = sorted(performance.values(), key=lambda item: item["mastery"])
        query = " ".join([title] + [item["topic"] for item in focus[:3]])
        local = extract_points(source, query, performance)
        evidence = {}
        for item in local:
            evidence.setdefault(item["page"], []).append(item["text"])
        signals = {page: performance[page] for page in evidence if page in performance}
        result = dict(points=local, engine="Local ML", personalized=bool(signals))
        if local and b.get("gemini") is True and key():
            try:
                reply = ask("short_notes", dict(sources=evidence, performance=signals,
                            mode=b.get("mode", "Simple English"), topic=title))
                points = reply["points"]
                texts = {item["text"].strip().casefold() for item in points}
                if (len(points) == len(texts) and 1 <= len(points) <= 5
                        and all(item["page"] in evidence and 0 < len(item["text"].strip()) <= 800
                                for item in points)):
                    result.update(points=points, engine="Gemini")
            except HTTPException as exc:
                if exc.status_code not in (502, 503, 429, 504):
                    raise
        return result

    points = b["points"]
    if not isinstance(points, list) or not 1 <= len(points) <= 12:
        raise HTTPException(422, "Save between 1 and 12 notes.")
    valid_pages = {n for n, in pages.with_entities(Page.num)}
    clean = []
    for point in points:
        if not isinstance(point, dict):
            raise HTTPException(422, "Invalid note.")
        text, page = point.get("text"), point.get("page")
        if not isinstance(text, str) or not 1 <= len(text.strip()) <= 800:
            raise HTTPException(422, "Each note needs 1 to 800 characters.")
        if page is not None and (type(page) is not int or page not in valid_pages):
            raise HTTPException(422, "Choose a page in this material.")
        clean.append(dict(text=text.strip(), page=page))
    scope = "Document" if whole else "Topic"
    info = dict(kind="short-notes", scope=scope, points=clean)
    saved = next((row for row in s.query(Saved).filter_by(doc=d.id)
                  if row.info.get("kind") == "short-notes" and row.info.get("scope") == scope
                  and (whole or row.topic == topic.id)), None)
    if saved:
        saved.info = info
    else:
        saved = add(s, Saved, doc=d.id, topic=topic.id, info=info)
    return dump(saved)
