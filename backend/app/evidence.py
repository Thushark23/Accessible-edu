"""Find short, directly relevant evidence instead of returning entire report chunks."""
import re
from difflib import get_close_matches

_DEFINITION = re.compile(
    r"^(?:please\s+)?(?:what\s+(?:is|are)|define|explain|meaning of|what does)\s+"
    r"(?:an? |the )?(.+?)(?:\s+(?:mean|stand for|in simple words|(?:from|in) (?:my |the )?(?:uploaded )?(?:notes|report|pdf|document)))?[?.!]*$",
    re.I,
)
_LINK = r"\s*(?:\([^)]+\)\s*)?(?:is|are|means|refers to|stands for|occurs when|provides|describes|involves)\b"


def definition_term(question):
    match = _DEFINITION.match(question.strip())
    if match:
        term = match[1].strip().lower()
        if term and len(term.split()) <= 6 and term not in {"this topic", "this", "more", "this page"}:
            return term


def definition(question, chunks):
    """Chunks are (material, page, body) from an already authorized document."""
    term = definition_term(question)
    if not term:
        return None
    rows = [(title, page, " ".join(body.split())) for title, page, body in chunks]
    if len(term) >= 6 and term.isalpha() and not any(term in body.lower() for _, _, body in rows):
        vocab = {w for _, _, body in rows for w in re.findall(r"[a-z]{5,}", body.lower())
                 if abs(len(w) - len(term)) <= 1}
        close = get_close_matches(term, sorted(vocab), n=2, cutoff=0.88)
        if len(close) == 1:
            term = close[0]
    pattern = re.compile(r"(?<!\w)" + re.escape(term) + r"(?!\w)", re.I)
    best = None
    for title, page, body in rows:
        sentences = re.split(r"(?<=[.!?])\s+", body)
        for i, sentence in enumerate(sentences):
            hits = list(pattern.finditer(sentence))
            hit = next((h for h in hits if re.match(_LINK, sentence[h.end():], re.I)), None)
            if not hit and hits:
                hit = hits[0]
            if not hit:
                continue
            tail = sentence[hit.end():]
            direct = re.match(_LINK, tail, re.I)
            if direct and len(tail.split()) >= 3:
                text = sentence[hit.start():]
                text = text[:1].upper() + text[1:]
                score = 10
                if re.match(r"\s*(?:is|are)\s+(?:a |an |the |types? of )", tail, re.I):
                    score += 3
            elif hit.start() < 75 and re.match(r"\s*(?:[:\u2013\u2014]|[-] |, (?:an? |the ))", tail) and len(tail.split()) >= 4:
                text = sentence[hit.start():]
                score = 6
            else:
                continue
            if re.search(r"\b(?:this (?:paper|report|project|study)|our (?:work|study)|abstract|keywords)\b", text, re.I):
                continue
            if len(text) > 480:
                continue
            for nxt in sentences[i+1:i+3]:
                if len(text) + len(nxt) > 520 or re.search(r"\b(?:paper|report|study|project|keywords)\b", nxt, re.I):
                    break
                if len(text) > 150 and not (pattern.search(nxt) or re.match(r"(?:it|they|this|these|for example)\b", nxt, re.I)):
                    break
                text += " " + nxt
            if best is None or score > best[0]:
                best = score, dict(material=title, page=page, text=text)
    return best[1] if best else None

# A small offline reference, never attributed to a student's document.
_REFERENCE = {
    "ransomware": "Ransomware is malicious software that blocks access to files or devices and demands payment to restore access. For example, it might encrypt a folder of assignments and display a payment demand. Paying does not guarantee recovery.",
    "malware": "Malware is software designed to harm a device, steal information or disrupt its use. Viruses and ransomware are examples.",
    "dhcp": "DHCP stands for Dynamic Host Configuration Protocol. It automatically gives a device an IP address and other network settings. For example, your router can assign your phone an address when it joins Wi-Fi.",
    "dns": "DNS stands for Domain Name System. It looks up information about domain names, such as the IP address your browser needs to reach a website.",
    "phishing": "Phishing is an attempt to trick someone into revealing sensitive information or taking an unsafe action by impersonating a trusted source. A fake account warning asking for your password is one example.",
}


def general_definition(question):
    term = definition_term(question)
    if not term:
        return None
    if len(term) >= 6 and term not in _REFERENCE:
        candidates = get_close_matches(term, _REFERENCE, n=1, cutoff=0.90)
        if candidates:
            term = candidates[0]
    return _REFERENCE.get(term)
