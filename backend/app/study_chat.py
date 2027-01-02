"""Personal study chat. Only the fixed intent examples are shared across users."""

import re
import time
from functools import lru_cache

from fastapi import HTTPException
from sqlalchemy import and_, or_

from . import agents
from .evidence import definition, definition_term, general_definition
from .db import Chunk, Doc, Event, Exam, Gap, Master, Message, Profile, Result, Review, Topic
from .ml import intervention


EXAMPLES = {
    "hello": ["hi", "hey", "hello", "help", "what can you do", "how can you help me"],
    "plan": [
        "make a study plan", "plan my day", "study schedule", "make a timetable",
        "plan my next 20 minutes", "help me prepare for exams", "how should I study",
    ],
    "focus": [
        "what should I study next", "what should I revise", "where should I start",
        "what are my weak topics", "show my learning gaps", "what needs review",
        "what am I struggling with", "what should I focus on", "why this topic",
        "review my weak areas", "I want to review weak areas",
    ],
    "progress": [
        "show my progress", "how am I doing", "how did I do", "my results",
        "latest quiz score", "my marks", "how is my performance", "my strengths",
    ],
    "recent": [
        "where did I leave off", "what did I study last", "my recent activity",
        "resume learning", "continue studying",
    ],
    "profile": [
        "my learning goal", "what do you know about me", "my profile",
        "what is my course", "who am I", "my learning style",
    ],
    "current": [
        "explain this topic", "summarize this page", "explain this concept",
        "help me understand this", "summarize my current topic",
    ],
    "more": ["tell me more", "more", "go on", "continue explaining", "another example"],
}


@lru_cache(maxsize=1)
def intent_model():
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.neighbors import KNeighborsClassifier

    samples = [(text, intent) for intent, phrases in EXAMPLES.items() for text in phrases]
    texts, labels = zip(*samples)
    vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5))
    model = KNeighborsClassifier(n_neighbors=1, metric="cosine")
    model.fit(vectorizer.fit_transform(texts), labels)
    return vectorizer, model


def classify(message):
    if re.match(r"^(?:what (?:is|are)|define)\b", message.strip(), re.I) and not re.search(
        r"\b(my|our|this|current|next|progress|score|goal|name)\b", message, re.I
    ):
        return "notes"
    vectorizer, model = intent_model()
    row = vectorizer.transform([re.sub(r"[^\w\s]", "", message)])
    # Reject unfamiliar requests instead of always returning the nearest intent.
    if model.kneighbors(row)[0][0, 0] > 0.40:
        return "notes"
    intent = str(model.predict(row)[0])
    if intent == "current" and not re.search(r"\b(this|current)\b", message, re.I):
        return "notes"
    return intent


PROFILE_FIELDS = (
    "Education level", "Degree or course", "Semester or year", "Previous medium",
    "English proficiency", "Explanation style", "Learning goal",
)


def student_context(s, user, topic_id):
    raw = s.query(Profile).filter_by(user=user.id).one().info
    profile = {k: raw[k][:250] for k in PROFILE_FIELDS if isinstance(raw.get(k), str) and raw[k].strip()}
    profile["first_name"] = user.name.strip().partition(" ")[0]
    topics = (
        s.query(Topic, Doc.title)
        .select_from(Topic)
        .join(Doc, Topic.doc == Doc.id)
        .filter(Doc.user == user.id, Doc.stage == "Ready")
    )

    def label(topic, title):
        return dict(topic=topic.title[:150], material=title[:150], page=topic.page)

    current = topics.filter(Topic.id == topic_id).first() if topic_id else None
    if topic_id and not current:
        raise HTTPException(404, "Study topic unavailable.")

    def recent(cls, count):
        return (
            topics.add_columns(cls.info, cls.at)
            .join(cls, and_(cls.doc == Doc.id, cls.topic == Topic.id))
            .order_by(cls.at.desc()).limit(count).all()
        )

    quizzes, exams = recent(Result, 3), recent(Exam, 2)
    visits = recent(Event, 3) + recent(Message, 2) + quizzes + exams
    visits.sort(key=lambda row: row.at, reverse=True)
    activity = []
    for topic, title, info, _ in visits:
        item = label(topic, title)
        if item not in activity:
            activity.append(item)

    # Bayesian knowledge tracing updates p after each graded answer. Prioritize
    # outstanding reviews, then the lowest estimated mastery across documents.
    now = time.time()
    checks = (
        topics.add_columns(Master.info, Review.info)
        .join(Master, and_(Master.doc == Doc.id, Master.topic == Topic.id))
        .outerjoin(Review, and_(Review.doc == Doc.id, Review.topic == Topic.id))
        .all()
    )
    ranked = []
    for topic, title, state, review in checks:
        ranked.append(dict(
            **label(topic, title), mastery=round(state["p"] * 100),
            checks=state["n"], misses=state["wrong"],
            due=bool(review and review["due"] <= now), advice=intervention(state),
        ))
    ranked.sort(key=lambda x: (not x["due"], x["mastery"]))
    gaps = [dict(**label(t, title), kind=info["kind"])
            for t, title, info, _ in recent(Gap, 8) if not info.get("resolved")]
    active = label(*current) if current else None
    focus = next(iter(ranked), None) or next(iter(gaps), None) or active or next(iter(activity), None)
    return dict(
        profile=profile, current=active, recent=activity[:4], focus=focus,
        weak_or_due=ranked[:3], gaps=gaps[:3],
        quizzes=[dict(material=title[:150], score=info["score"])
                 for _, title, info, _ in quizzes],
        exams=[dict(**label(t, title), score=info["score"], marks=info["marks"],
                    feedback=info.get("improvement", "")[:300])
               for t, title, info, _ in exams],
    )


def passages(s, user_id, question, current_id=None, document=None):
    """Rank a bounded set of this student's note excerpts using TF-IDF cosine similarity."""
    rows = (
        s.query(Doc.title, Chunk.page, Chunk.body)
        .select_from(Doc)
        .join(Chunk, Chunk.doc == Doc.id)
        .filter(Doc.user == user_id, Doc.stage == "Ready")
    )
    if document:
        rows = rows.filter(Doc.id == document)
    if not current_id and definition_term(question):
        evidence = definition(question, rows.order_by(Doc.opened.desc(), Chunk.id).limit(1500))
        if evidence:
            return [dict(evidence, definition=True)]
    if current_id:
        rows = rows.join(Topic, and_(Topic.doc == Doc.id, Topic.page == Chunk.page)).filter(
            Topic.id == current_id
        )
    else:
        from sklearn.feature_extraction.text import TfidfVectorizer, ENGLISH_STOP_WORDS

        ignore = ENGLISH_STOP_WORDS.union({"explain", "tell", "notes", "define", "please"})
        words = [w for w in re.findall(r"[^\W_]{2,}", question.lower()) if w not in ignore]
        if not words:
            return []
        rows = rows.filter(or_(*(Chunk.body.ilike(f"%{w}%") for w in words[:10])))
    matches = [
        dict(material=title[:150], page=page, text=body.strip()[:1200])
        for title, page, body in rows.order_by(Doc.opened.desc(), Chunk.id).limit(100)
    ]
    if current_id or not matches:
        return matches[:3]
    try:
        matrix = TfidfVectorizer().fit_transform([" ".join(words)] + [m["text"] for m in matches])
        scores = (matrix[1:] @ matrix[0].T).toarray().ravel()
        return [matches[i] for i in (-scores).argsort()[:3] if scores[i] > 0]
    except ValueError:
        return matches[:3]


def local_reply(intent, ctx, notes):
    profile = ctx["profile"]
    name = profile["first_name"]
    goal = profile.get("Learning goal") or profile.get("Degree or course")
    focus = ctx["focus"]
    topic = focus["topic"] if focus else goal or "one topic from your course"
    style = {
        "Examples": "Work through one example, then change a detail and try again.",
        "Visual": "Draw a diagram and label the connections from memory.",
        "Step by step": "Write the steps in order, then cover them and repeat.",
    }.get(profile.get("Explanation style"), "Explain it aloud in your own words.")
    if intent == "hello":
        return (f"Hi {name}! I can plan a study session, check your progress or find a passage "
                f"in your notes. A good starting point is {topic}.")
    if intent == "profile":
        fields = [f"{k} · {v}" for k, v in profile.items() if k != "first_name"]
        return f"Hi {name}! " + ("\n".join(fields) if fields else "You can add study preferences in Profile.")
    if intent == "plan":
        start = f"{name}, here’s a 20-minute plan" + (f" for {goal}" if goal else "")
        return (f"{start}.\n\n1. Spend 5 minutes recalling what you know about {topic}.\n"
                f"2. Spend 10 minutes practising. {style}\n"
                "3. Spend 5 minutes checking your recall against your notes. Mark one point to revisit.")
    if intent == "recent":
        if ctx["recent"]:
            last = ctx["recent"][0]
            return f'You last worked on {last["topic"]} in {last["material"]}, page {last["page"]}. {style}'
        return "No study sessions recorded yet. Open a topic in Study space to begin."
    if intent == "progress":
        lines = [f'{q["material"]} · {q["score"]}% on a quiz' for q in ctx["quizzes"]]
        lines += [f'{e["topic"]} · {e["score"]}/{e["marks"]} in Exam coach' for e in ctx["exams"]]
        if lines:
            return "Recent results\n" + "\n".join(lines) + f"\n\nNext, practise {topic}. {style}"
        return f"No graded attempts yet, {name}. Try a short assessment on {topic} to get a baseline."
    if intent == "focus":
        if not focus:
            return f"Start with {topic}. {style} Add notes and take a short assessment to target your review."
        why = f'Start with {topic} in {focus["material"]}, page {focus["page"]}. '
        if "mastery" in focus:
            why += "Review is due. " if focus["due"] else ""
            why += (f'Estimated mastery is {focus["mastery"]}% based on '
                    f'{focus["checks"]} quiz response(s). {focus["advice"]}')
        elif "kind" in focus:
            why += f'Your recorded area for improvement is {focus["kind"].lower()}.'
        return why + " " + style
    if notes:
        note = notes[0]
        return f'{note["text"]}\n\nSource: {note["material"]}, page {note["page"]}'
    return ("I couldn’t find a matching passage. Try a term from your notes, upload study material, "
            "or ask for a study plan or progress summary.")


def impact_reply(s, user, topic_id):
    # Explicit comparison requests always stay local, even in a Gemini chat.
    results = s.query(Result.info, Doc.title).join(Doc, Result.doc == Doc.id).filter(Doc.user == user.id)
    if topic_id:
        results = results.join(Topic, Topic.doc == Doc.id).filter(Topic.id == topic_id)
    pair = results.filter(Result.info["impact_from"].as_integer().isnot(None)).order_by(Result.id.desc()).first()
    if not pair:
        return "Complete an assessment and choose Review with local tutor to compare your scores."
    info, title = pair
    before, after = info["before_score"], info["score"]
    delta = after - before
    change = f"{delta:+d} percentage points" if delta else "no score change"
    missed = [r for r in info["rows"] if not r["ok"]]
    advice = "Try applying the ideas to a new example."
    if missed:
        target = min(missed, key=lambda r: r["p"])
        advice = f'Review {target["title"]} on page {target["page"]} next.'
    return f"{title} · Before review {before}%, after review {after}% ({change}). {advice}"


def respond(s, user, request, history):
    if re.search(r"\b(learning impact|my improvement|did i improve|before and after)\b", request.message, re.I):
        return dict(message=request.message, reply=impact_reply(s, user, request.topic),
                    engine="Local ML", fallback=False)
    ctx = student_context(s, user, request.topic)
    intent = classify(request.message)
    query = request.message
    if intent == "more" and history and not request.gemini:
        query = history[-1].get("query", history[-1]["message"])
    notes = []
    if intent in ("current", "notes", "more"):
        current = request.topic if intent == "current" else None
        document = s.get(Topic, request.topic).doc if request.topic else None
        notes = passages(s, user.id, query, current, document)
        if intent == "more" and len(notes) > 1:
            notes = notes[1:]
    unavailable = "Gemini is not configured on this server."
    if request.gemini and agents.key():
        previous = [
            dict(message=h["message"], reply=h["reply"][:1200])
            for h in history if h["engine"] == "Gemini"
        ][-5:]
        try:
            result = agents.ask("study_chat", dict(
                **ctx, mode=request.mode, notes=notes, history=previous, message=request.message,
            ))
            if result["text"].strip():
                return dict(message=request.message, reply=result["text"].strip()[:6000],
                            engine="Gemini", model=result.get("model"))
            unavailable = "Gemini returned an empty answer."
        except HTTPException as exc:
            if exc.status_code not in (502, 503):
                raise
            unavailable = exc.detail
    if intent == "notes" and definition_term(query) and not (notes and notes[0].get("definition")):
        reference = general_definition(query)
        if reference:
            reply = reference + "\n\nGeneral explanation from the offline glossary."
        elif re.match(r"^(?:what (?:is|are)|define)\b", query, re.I):
            reply = "I couldn't find a clear definition in your notes."
        else:
            reply = local_reply(intent, ctx, notes)
    else:
        reply = local_reply(intent, ctx, notes)
    turn = dict(message=request.message, reply=reply,
                query=query, engine="Local ML", fallback=request.gemini)
    if request.gemini:
        turn["reason"] = unavailable
    return turn
