"""Build-only evidence. A citation cannot change a date, validity or search order."""
import re
from collections import Counter, defaultdict
from datetime import date
from unicodedata import normalize
from urllib.parse import urlparse

from .util import normalize_docno

DATED = re.compile(r"(?<!\d)(\d{2,3})年(\d{1,2})月(\d{1,2})日([一-龥]{1,10}字第[\dA-Za-z-]{6,13}號)")
CORE = {"M0020015", "M0020022"}


def annotate(rows):
    numbers = Counter(normalize_docno(r["no"]) for r in rows)
    evidence = defaultdict(lambda: defaultdict(set))
    for r in rows:
        r["priority"] = any(rel[0] in CORE for rel in r["rel"]) and r["kind"] != "excerpt"
        if r["kind"] not in {"published", "official"} or "source_missing" in r["fl"]:
            continue
        text = normalize("NFKC", r["s"] + "。" + r["c"])
        for y, m, d, no in DATED.findall(re.sub(r"\s+", "", text)):
            try:
                iso = date(1911 + int(y), int(m), int(d)).isoformat()
            except ValueError:
                continue
            no = normalize_docno(no)
            if numbers[no] == 1 and no != normalize_docno(r["no"]):
                evidence[no][iso].add(r["id"])
    for r in rows:
        if r["d"] or r["kind"] == "excerpt":
            continue
        choices = evidence.get(normalize_docno(r["no"]))
        if not choices:
            continue
        conflict = len(choices) > 1 or any(r["yh"] and int(dt[:4]) != r["yh"] for dt in choices)
        r["dating"] = {"conflict": conflict, "evidence": [
            {"date": dt, "sources": sorted(ids)} for dt, ids in sorted(choices.items())]}


def check_review(v):
    """Reject unsupported or single-person determinations before a public build."""
    if not all(str(v.get(k) or "").strip() for k in (
        "docno", "date", "status", "basis", "evidence", "confirmed_by", "confirmed_at", "reviewed_by", "reviewed_at"
    )):
        raise ValueError("人工效力查核須有原函日期、依據及兩人複核紀錄")
    if v["confirmed_by"].strip().casefold() == v["reviewed_by"].strip().casefold():
        raise ValueError("複核者須與初核者不同")
    url = urlparse(v["evidence"])
    if url.scheme != "https" or not (url.hostname or "").endswith(".gov.tw") or url.username:
        raise ValueError("須提供政府網站 HTTPS 依據")
    if v["status"] not in {"no_known_cessation", "ceased", "revoked", "amended_by_later", "possibly_affected", "needs_review"}:
        raise ValueError("未知效力代碼")
    dates = [date.fromisoformat(str(v[k])) for k in ("date", "confirmed_at", "reviewed_at")]
    if dates != sorted(dates):
        raise ValueError("請核對原函及複核日期")


def reviews(entries):
    by_ref = {}
    for v in entries or []:
        check_review(v)
        key = (normalize_docno(v["docno"]), str(v["date"]))
        if key in by_ref:
            raise ValueError("同字號及日期有重複人工判定")
        by_ref[key] = {"status": v["status"], "confirmed": True, "basis": [{
            "type": "manual", "text": v["basis"], "evidence": v["evidence"],
            "by": v["confirmed_by"], "at": v["confirmed_at"],
            "reviewed_by": v["reviewed_by"], "reviewed_at": v["reviewed_at"]}]}
    return by_ref
