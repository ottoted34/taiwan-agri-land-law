"""Resolve explicit letter numbers only. A citation by itself never changes validity."""
from collections import defaultdict
import re
from unicodedata import normalize

from .afa_review import CN_SERIAL, SERIAL, numbers

REF = re.compile(rf"([一-龥]{{1,10}}字)第?([{SERIAL}]{{6,12}}[a-zA-Z]?)號")


def refs(text):
    for prefix, serial in REF.findall(re.sub(r"\s+", "", normalize("NFKC", text or ""))):
        if not re.search("[〇○]{3,}", serial):
            yield prefix, serial.translate(CN_SERIAL).upper()


def add_links(rows):
    targets = defaultdict(list)
    for row in rows:
        for prefix, serial in refs(row["no"]):
            targets[serial].append((prefix, row["id"]))
    for row in rows:
        body = "。".join([row["s"] or "", row["c"] or ""])
        ids = set()
        for before, serial in refs(body):
            matches = [(prefix, key) for prefix, key in targets.get(serial, ()) if before.endswith(prefix)]
            # Retain same-number alternatives but never join on an unqualified numeric serial.
            if matches:
                longest = max(len(p) for p, _ in matches)
                ids.update(key for p, key in matches if len(p) == longest and key != row["id"])
        if ids:
            row["refs"] = sorted(ids)
        leads = sorted(set(numbers(body)) - set(numbers(row["no"] or "")))
        if leads:
            row["afa_refs"] = leads


def source_kind(doc):
    if "course_summary" in doc.get("flags", []):
        return "excerpt"
    if not doc.get("content"):
        return "number"
    sources = {s["source_id"] for s in doc["sources"] if s.get("url")}
    if sources & {"forest-interpretations", "talis-green-energy"} and doc.get("agency_id") in {"forest", "moa"}:
        return "official"
    return "published" if sources else "unknown"
