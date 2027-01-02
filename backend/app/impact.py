"""Local, source-based review and parallel recall questions. No provider calls."""

from collections import defaultdict
import random
import re


_WORD = re.compile(r"\b[a-zA-Z]{2,}\b|[\u0c80-\u0cff]+")
_META = re.compile(r"\b(module|chapter|unit|page|slide|section)\s*(?:\d+|number|no\.?|#)\b|table of contents", re.I)
_KANNADA_PROMPT = "ಖಾಲಿ ಜಾಗಕ್ಕೆ ಸರಿಯಾದ ಪದವನ್ನು ಆಯ್ಕೆಮಾಡಿ."


def prompt(text, mode):
    return f"{_KANNADA_PROMPT}\n{text}" if mode == "Kannada" else text


def _stem(text):
    return " ".join(text.replace(_KANNADA_PROMPT, "").casefold().split()).strip(".!?")


def source_sentences(body):
    # Rejoin wrapped lines without folding a short page heading into the first sentence.
    lines = [line.strip() for line in body.splitlines() if line.strip()]
    if len(lines) > 1 and len(lines[0].split()) <= 4 and not re.search(r"[.!?]", lines[0]):
        lines = lines[1:]
    # Preserve separate bullets on slides with no sentence-ending punctuation.
    sentences = re.split(r"[.!?।](?:\s+|$)", " ".join(lines))
    if len(sentences) == 1 or any(len(part) > 440 for part in sentences):
        sentences = [part for line in lines for part in re.split(r"[.!?।](?:\s+|$)", line)]
    return list(dict.fromkeys(part.strip() for part in sentences
                              if 18 <= len(part.strip()) <= 440 and not _META.search(part)))[:160]


def question_pool(body):
    from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS

    sentences = source_sentences(body)
    words, pool = {}, []
    for i, line in enumerate(sentences):
        for word in dict.fromkeys(_WORD.findall(line)):
            key = word.casefold()
            if (len(word) < 4 and not word.isupper()) or (key in ENGLISH_STOP_WORDS and not word.isupper()):
                continue
            words[key] = word
            stem = _WORD.sub(lambda m: "____" if m[0].casefold() == key else m[0], line)
            pool.append((i, word, stem))
    return sentences, words, pool


def make_item(stem, answer, words, line, mode):
    key = answer.casefold()
    choices = [v for k, v in words.items() if k != key]
    # Don't turn a recall question into a choice between "packet" and "packets".
    distinct = [v for v in choices if v.casefold() + "s" != key and key + "s" != v.casefold()]
    options = random.sample(distinct if len(distinct) >= 3 else choices, 3)
    options.append(answer)
    random.shuffle(options)
    return dict(question=prompt(stem, mode), options=options, correct=options.index(answer), reason=line)


def build_review(rows, pages, mode):
    """Review every topic, but offer a comparison only for a full matched set."""
    from sklearn.feature_extraction.text import TfidfVectorizer

    by_page = defaultdict(list)
    by_topic = {}
    for row in rows:
        by_page[row["page"]].append(row)
        topic = by_topic.setdefault(row["topic"], dict(
            topic=row["topic"], title=row["title"], page=row["page"],
            missed=0, total=0, notes=[],
        ))
        topic["total"] += 1
        topic["missed"] += int(not row["ok"])
        # The last trace for a repeated topic includes all its answers.
        topic["mastery"] = round(100 * row["p"])

    used = {_stem(row["question"]) for row in rows}
    questions = []
    for page, targets in by_page.items():
        sentences, words, pool = question_pool(pages.get(page, ""))
        if not sentences:
            # A diagram or title may have enough information for a diagnostic
            # but no passage. The review can still use the graded feedback.
            for row in targets:
                by_topic[row["topic"]]["short"] = True
            continue
        # Character features support both Kannada and English, including word variants.
        vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5))
        matrix = vectorizer.fit_transform(sentences)
        queries = [
            " ".join([r["title"], r["question"], r["options"][r["correct"]]])
            for r in targets
        ]
        similarities = (vectorizer.transform(queries) @ matrix.T).toarray()
        chosen = set()
        previous = {_stem(r.get("reason", "")) for r in targets}
        for row, scores in zip(targets, similarities):
            topic = by_topic[row["topic"]]
            ranked = sorted(range(len(sentences)), key=lambda i: -scores[i])
            # Review the strongest evidence for each mistake, not a page dump.
            if scores[ranked[0]] > 0 and (not row["ok"] or not topic["missed"]):
                note = sentences[ranked[0]]
                if note not in topic["notes"]:
                    topic["notes"].append(note)
            if len(words) < 4:
                topic["short"] = True
                continue
            old_answer = row["options"][row["correct"]].casefold()
            candidates = []
            for i, word, stem in pool:
                if _stem(stem) in used:
                    continue
                # Prefer related evidence, a fresh sentence and the same recall target.
                weight = (scores[i] + 0.9 * (word.casefold() == old_answer)
                          - 0.8 * (i in chosen) - 0.65 * (_stem(sentences[i]) in previous))
                candidates.append((weight, i, word, stem))
            if not candidates:
                topic["short"] = True
                continue
            _, i, answer, stem = max(candidates, key=lambda item: item[0])
            used.add(_stem(stem))
            chosen.add(i)
            questions.append((row["topic"], make_item(stem, answer, words, sentences[i], mode)))

    review = sorted(by_topic.values(), key=lambda item: (not item["missed"], item["mastery"]))
    for topic in review:
        topic["notes"] = topic["notes"][:3]
    if len(questions) != len(rows):
        return review, []
    random.shuffle(questions)
    return review, questions
