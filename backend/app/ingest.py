import pymupdf as fitz, re, io, zipfile, logging
from collections import defaultdict
from pathlib import Path
from PIL import Image
from fastapi import HTTPException
from .db import *
from .agents import ask, key, embed, embedding_model

log = logging.getLogger(__name__)
OUTLINE_BATCH_SIZE = 8
MIN_IMAGE_AREA = 25000
MIN_DRAWINGS = 25


def png(img):
    img.thumbnail((1500, 1500))
    b = io.BytesIO()
    img.convert("RGB").save(b, "PNG")
    return b.getvalue()


def read_image(raw):
    im = Image.open(io.BytesIO(raw))
    if im.width * im.height > 24000000:
        raise ValueError()
    return png(im)


def ocr(raw):
    try:
        import pytesseract

        text = pytesseract.image_to_string(Image.open(io.BytesIO(raw)), timeout=30)
        if text.strip():
            return text
    except Exception:
        pass
    if key():
        try:
            return ask("ocr", {}, raw).get("text") or ""
        except HTTPException as ex:
            if ex.status_code in (502, 503):
                log.warning(
                    "Gemini OCR fallback to empty text status=%d", ex.status_code
                )
                return ""
            raise
    raise HTTPException(
        422, "For scans install Tesseract on PATH or configure Gemini vision."
    )


def preview(d, n):
    return (ROOT / d.path).parent / f"{n}.png"


def render_page(page):
    scale = 1400 / max(page.rect.width, page.rect.height)
    return page.get_pixmap(matrix=fitz.Matrix(scale, scale)).tobytes("png")


def page_image(d, n):
    """Render uncached text pages only when the reader requests an image."""
    cached = preview(d, n)
    if cached.is_file():
        return cached.read_bytes()
    path = ROOT / d.path
    if path.suffix == ".pdf" and path.is_file() and n > 0:
        with fitz.open(path) as pdf:
            if not pdf.needs_pass and n <= len(pdf):
                return render_page(pdf[n - 1])


def extract(d, skip_pages=()):
    path = ROOT / d.path
    if path.suffix == ".pptx":
        from pptx import Presentation

        with zipfile.ZipFile(path) as z:
            if sum(x.file_size for x in z.infolist()) > 120000000:
                raise ValueError()
        for n, slide in enumerate(Presentation(path).slides, 1):
            if n in skip_pages:
                continue
            blocks = []
            pictures = []
            for a in slide.shapes:
                if a.has_text_frame:
                    blocks.append(a.text)
                if a.has_table:
                    blocks.extend(
                        " | ".join(c.text for c in r.cells) for r in a.table.rows
                    )
                if a.shape_type == 13:
                    pictures.append(a.image.blob)
            if pictures:
                preview(d, n).write_bytes(read_image(max(pictures, key=len)))
            body = "\n".join(blocks)
            if pictures and not body.strip():
                body = ocr(preview(d, n).read_bytes())
            yield n, body, blocks, bool(pictures)
    elif path.suffix == ".pdf":
        with fitz.open(path) as pdf:
            if pdf.needs_pass or len(pdf) > 300:
                raise HTTPException(422, "Use an unlocked PDF of up to 300 pages.")
            xref_pages = defaultdict(set)
            for p in pdf:
                for img in p.get_images(full=True):
                    xref_pages[img[0]].add(p.number)
            repeat_threshold = max(3, len(pdf) // 2)
            repeated_xrefs = {
                xref for xref, pgs in xref_pages.items() if len(pgs) >= repeat_threshold
            }
            for p in pdf:
                n = p.number + 1
                if n in skip_pages:
                    continue
                blocks = p.get_text("blocks", sort=True)
                body = "\n".join(b[4] for b in blocks if b[6] == 0)
                page_images = p.get_images(full=True)
                unique_large_img = False
                for info in p.get_image_info(xrefs=True):
                    xref = info.get("xref")
                    if xref and xref in repeated_xrefs:
                        continue
                    bx0, by0, bx1, by1 = info["bbox"]
                    if (bx1 - bx0) * (by1 - by0) >= MIN_IMAGE_AREA:
                        unique_large_img = True
                        break
                drawings = p.get_cdrawings()
                has_vector_diagram = len(drawings) >= MIN_DRAWINGS
                visual = unique_large_img or has_vector_diagram
                scan = not body.strip() and (page_images or drawings)
                if n == 1 or visual or scan:
                    raw = render_page(p)
                    preview(d, n).write_bytes(raw)
                if scan:
                    body = ocr(raw)
                yield n, body, blocks, visual
    else:
        if 1 in skip_pages:
            return
        raw = read_image(path.read_bytes())
        preview(d, 1).write_bytes(raw)
        yield 1, ocr(raw), [], True


def process(id):
    with Session() as s:
        d = s.get(Doc, id)

        def stage(name):
            d.stage = name
            s.commit()

        try:
            stage("Extracting content")
            existing_pages = {
                p.num for p in s.query(Page).filter_by(doc=id).all()
            }
            for n, body, layout, v in extract(d, skip_pages=existing_pages):
                if n > 300 or len(body) > 150000:
                    raise ValueError()
                s.add(Page(doc=id, num=n, body=body, layout=layout, visual=v))
                chunk = ""
                for part in re.split(r"(?<=[.!?])\s+|\n+", body):
                    chunk += " " + part
                    while len(chunk) >= 1100:
                        s.add(Chunk(doc=id, page=n, body=chunk[:1700]))
                        chunk = chunk[1700:]
                if chunk.strip():
                    s.add(Chunk(doc=id, page=n, body=chunk))
                s.commit()
            if not s.query(Chunk).filter_by(doc=id).first():
                raise ValueError()
            stage("Identifying concepts")
            chapters = {c.title: c.id for c in s.query(Chapter).filter_by(doc=id)}
            topics = {t.title: t.id for t in s.query(Topic).filter_by(doc=id)}
            covered_pages = {t.page for t in s.query(Topic).filter_by(doc=id)}
            pairs = []
            terms = {t.word for t in s.query(Term).filter_by(doc=id)}

            def heuristic_outline(page_row):
                lines = [l.strip() for l in page_row.body.splitlines() if l.strip()]
                title = (lines[0][:90] if lines else f"Page {page_row.num}")
                return dict(
                    page=page_row.num,
                    chapter=title,
                    topics=[title],
                    terms=re.findall(
                        r"\b[A-Z][A-Za-z-]{2,}(?: [A-Z][a-z]+)*", page_row.body
                    )[:10],
                    prerequisites=[],
                    visuals=[],
                )

            pending_pages = [
                p
                for p in s.query(Page).filter_by(doc=id).order_by(Page.num)
                if p.num not in covered_pages and p.body.strip()
            ]
            online = bool(key())
            for i in range(0, len(pending_pages), OUTLINE_BATCH_SIZE):
                batch = pending_pages[i : i + OUTLINE_BATCH_SIZE]
                by_page = {}
                if online:
                    try:
                        res = ask("outline_batch", dict(
                            pages=[dict(page=p.num, text=p.body[:4000]) for p in batch],
                            earlier=list(topics)[-40:], subject=d.subject,
                        ))
                        by_page = {item["page"]: item for item in res.get("pages", [])}
                    except HTTPException as exc:
                        if exc.status_code not in (502, 503):
                            raise
                        log.warning("Using local outline for doc=%d status=%d", id, exc.status_code)
                        online = False
                for p in batch:
                    lines = [l.strip() for l in p.body.splitlines() if l.strip()]
                    title = lines[0][:90] if lines else f"Page {p.num}"
                    o = by_page.get(p.num) or heuristic_outline(p)
                    name = o["chapter"] or title
                    if name not in chapters:
                        chapters[name] = add(s, Chapter, doc=id, title=name).id
                    for word in o["terms"]:
                        if word and word not in terms:
                            terms.add(word)
                            add(s, Term, doc=id, word=word, page=p.num)
                    for label in o["topics"] or [title]:
                        topics[label] = add(
                            s,
                            Topic,
                            doc=id,
                            chapter=chapters[name],
                            page=p.num,
                            title=label,
                        ).id
                    pairs += o["prerequisites"]
                s.commit()
            stage("Checking visual pages")
            analyzed_topics = {
                a.topic for a in s.query(Diagram).filter_by(doc=id)
            }
            for p in s.query(Page).filter_by(doc=id, visual=True).order_by(Page.num):
                t = s.query(Topic).filter_by(doc=id, page=p.num).first()
                if t and online and t.id not in analyzed_topics:
                    try:
                        x = ask("diagram", {}, preview(d, p.num).read_bytes())
                    except HTTPException as ex:
                        if ex.status_code == 503:
                            online = False
                            break
                        if ex.status_code == 502:
                            log.warning(
                                "Skipping diagram page=%d doc=%d due to validation failure",
                                p.num,
                                id,
                            )
                            continue
                        raise
                    if x["clear"]:
                        a = add(s, Diagram, doc=id, topic=t.id, info=x)
                        for node in x["nodes"]:
                            add(
                                s,
                                Component,
                                doc=id,
                                topic=t.id,
                                diagram=a.id,
                                info=node,
                            )
                    s.commit()
            stage("Building knowledge graph")
            existing_edges = {
                (e.src, e.dst) for e in s.query(Edge).filter_by(doc=id)
            }
            for pair in pairs:
                if (
                    len(pair) == 2
                    and all(i in topics for i in pair)
                    and pair[0] != pair[1]
                    and (topics[pair[0]], topics[pair[1]]) not in existing_edges
                ):
                    add(s, Edge, doc=id, src=topics[pair[0]], dst=topics[pair[1]])
                    existing_edges.add((topics[pair[0]], topics[pair[1]]))
            s.commit()
            stage("Preparing assessment index")
            if online:
                try:
                    index_document(s, d)
                except HTTPException as exc:
                    if exc.status_code not in (502, 503):
                        raise
                    log.warning("Using text search for doc=%d status=%d", id, exc.status_code)
            stage("Ready")
        except Exception as e:
            s.rollback()
            log.error("Ingestion failed doc=%d err=%s", id, e)
            if s.get(Doc, id):
                stage(
                    "Error: "
                    + (
                        str(e.detail)
                        if isinstance(e, HTTPException)
                        else "Cannot process this file. Check format, text and size."
                    )
                )


def index_document(s, d):
    chunks = s.query(Chunk).filter_by(doc=d.id).order_by(Chunk.id).all()
    for i in range(0, len(chunks), 32):
        batch = chunks[i : i + 32]
        if all(r.vector is not None for r in batch):
            continue
        for r, v in zip(batch, embed([r.body for r in batch]), strict=True):
            r.vector = v
        s.commit()
    d.embedding_model = embedding_model()
    s.commit()
