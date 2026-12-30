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
    if not public_url(v["evidence"]):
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
            "reviewed_by": v["reviewed_by"], "reviewed_at": v["reviewed_at"], "original_date": str(v["date"]),
            **({"date_basis": str(v["date_basis"]).strip()} if str(v.get("date_basis") or "").strip() else {})}]}
    return by_ref


def assign_reviews(checked, documents):
    """將人工查核對應到函釋。官方頁面未載日期者，須由查核者提供原函日期及其出處，且文號唯一。"""
    by_no = defaultdict(list)
    for r in documents:
        by_no[normalize_docno(r["docno"])].append(r)
    result = {}
    for (no, day), review in checked.items():
        same = by_no.get(no, [])
        hits = [r for r in same if r.get("date") == day]
        if not hits and len(same) == 1 and not same[0].get("date"):
            if not review["basis"][0].get("date_basis"):
                raise ValueError(f"{no} 官方頁面未載日期，須填 date_basis 說明原函日期出處")
            hint = same[0].get("year_hint")
            if hint and int(day[:4]) != hint:
                raise ValueError(f"{no} 查核日期與文號推估年度 {hint} 不符")
            hits = same
        if len(hits) != 1:
            raise ValueError(f"複核資料無法唯一對應原函 {no} {day}")
        if hits[0]["id"] in result:
            raise ValueError(f"{no} 有多筆人工查核對應同一函釋")
        result[hits[0]["id"]] = review
    return result


def public_url(value):
    try:
        u = urlparse(value or "")
        return (u.scheme == "https" and (u.hostname or "").endswith(".gov.tw")
                and u.username is None and u.password is None and u.port in (None, 443))
    except ValueError:
        return False


def passages_for(documents, passages):
    """Retain only live, verifiable quotations. Never adjudicate legal status here."""
    by_id = {r["id"]: r for r in documents}
    by_number = defaultdict(list)
    for document in documents:
        by_number[normalize_docno(document["docno"])].append(document)
    result = defaultdict(list)
    for entry in passages:
        source = by_id.get(entry["source"])
        if not source or source["docno"] != entry["docno"] or source.get("source_missing_since"):
            continue
        if set(source.get("flags", [])) & {"course_summary", "source_missing"}:
            continue
        urls = [s["url"] for s in source.get("sources", []) if public_url(s.get("url"))]
        quote = entry["quote"]
        if not urls or not quote or quote not in (source.get("content") or ""):
            continue
        scope = entry["scope"]
        if scope not in {"named", "partial", "reported", "context"}:
            raise ValueError("未知引文範圍")
        if scope != "context" and "停止適用" not in quote:
            raise ValueError("引文未載停止適用")
        for no in entry["targets"] + entry.get("missing", []):
            # Some older letters spell the department prefix with an additional ROC year.
            if normalize_docno(no) not in re.sub(r"\s+", "", normalize("NFKC", quote)):
                raise ValueError(f"引文未列 {no}")
        missing = [no for no in entry.get("missing", []) if not by_number.get(normalize_docno(no))]
        leads = entry.get("leads", {})
        for no, url in leads.items():
            if no not in entry.get("missing", []) or not public_url(url):
                raise ValueError("附件線索須對應待查文號及政府網址")
        pending = {no: leads[no] for no in missing if no in leads}
        for no in entry["targets"]:
            key = normalize_docno(no)
            options = by_number.get(key, [])
            if len(options) > 1:
                # Only a full date immediately qualifying the number can break a tie.
                dates = set()
                for y, m, d, ref in DATED.findall(re.sub(r"\s+", "", normalize("NFKC", quote))):
                    if normalize_docno(ref) == key:
                        dates.add(date(1911 + int(y), int(m), int(d)).isoformat())
                options = [o for o in options if o.get("date") in dates] if len(dates) == 1 else []
            if len(options) == 1:
                result[options[0]["id"]].append(dict(source=source["id"], docno=source["docno"], date=source.get("date"),
                                        url=urls[-1], quote=quote, note=entry["note"], scope=scope, missing=missing, leads=pending))
    return result
