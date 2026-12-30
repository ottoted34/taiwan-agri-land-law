"""Separately reviewed public text snapshots. Never feed the law or case index."""
import json
import re
from datetime import date
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from . import paths
from .collectors.local_glrs import parse_glrs_law
from .scope import has_fee
from .util import load_yaml, read_json, write_json


def settled():
    """已收錄或決定不收錄的法規，不再列為待核或新線索。"""
    counties = load_yaml(paths.CONFIG / "local/counties.yaml")["counties"]
    return {c["code"]: {law["law_system_id"] for law in c.get("laws", [])} | set(c.get("rejected") or []) for c in counties}


def catalog():
    local = paths.CONFIG / "local"
    portals = load_yaml(local / "portals.yaml")
    inventory = load_yaml(local / "review.yaml")
    for code, rows in load_yaml(local / "announcements.yaml").items():
        for row in rows:
            if match := re.fullmatch(r"LawContent\.aspx\?id=((?:GL|FL)\d{6})", row["url"].removeprefix(portals[code])):
                inventory.setdefault(code, {}).setdefault(match[1], {"name": row["title"]})
    done = settled()
    return {code: {key: {**rec, "url": urljoin(portals[code], "LawContent.aspx?id=" + key)}
                   for key, rec in entries.items() if key not in done.get(code, ())} for code, entries in inventory.items()}


def snapshot(html, final_url, expected):
    """Check identity, body, numbering and attachment host before accepting an import."""
    if expected["url"] != final_url:
        raise ValueError("連結已轉址")
    current = parse_glrs_law(html, final_url)
    if not current or current["status"] != "current" or current["name"] != expected["name"]:
        raise ValueError("名稱或狀態不同")
    if not current["modified_date"] or not current["docno_text"] or has_fee(str(current)):
        raise ValueError("欄位缺漏或範圍不符")
    if current["foreword"] or not current["articles"]:
        raise ValueError("正文無法完整拆分")
    if any(a["chapter"] or not a["text"] or a["key"] not in (str(i), "P"+str(i))
           for i, a in enumerate(current["articles"], 1)):
        raise ValueError("條次中斷或含章節，需另查原文")
    for a in current["attachments"]:
        u = urlsplit(a["url"])
        if u.scheme != "https" or u.netloc != urlsplit(final_url).netloc:
            raise ValueError("附件網址須核對")
    return dict(name=current["name"], date=current["modified_date"], docno=current["docno_text"],
                url=final_url, attachments=current["attachments"],
                articles=[[a["label"], a["text"]] for a in current["articles"]])


def saved():
    return read_json(paths.CONFIG / "local/texts.json", {})


def review_status(row):
    if row.get("pages"):
        return "partial" if row.get("error") else "read"
    error = row.get("error", "")
    if "robots.txt rule" in error:
        return "robots"
    if "HTTP 403" in error:
        return "forbidden"
    if "SSLError" in error:
        return "certificate"
    if "Timeout" in error:
        return "timeout"
    return "unavailable"


def publish_report(rows, run):
    """Publish only enumerated results. The untrusted discovery artifact never supplies page text."""
    portals = load_yaml(paths.CONFIG / "local/portals.yaml")
    by_code = {r["code"]: r for r in rows if r["code"] in portals}
    if set(by_code) != set(portals) or not str(run).isdigit() or not any(r.get("pages") for r in by_code.values()):
        raise ValueError("地方查核報告不完整")
    results = {}
    for code, row in by_code.items():
        checked = date.fromisoformat(row["checked"][:10]).isoformat()
        checks = {r["id"]: r.get("body_check") for r in row.get("verified", [])}
        results[code] = dict(checked=checked, status=review_status(row),
                             texts={k: v for k,v in checks.items() if v in ("same", "changed")
                                    and re.fullmatch(r"(GL|FL)\d{6}", k)})
    target = paths.META / "local-check.json"
    previous = read_json(target, {})
    if int(previous.get("run", 0)) > int(run):
        raise ValueError("不能用舊的盤點覆蓋較新的結果")
    write_json(target, {"run": str(run), "counties": results})


if __name__ == "__main__":
    import os
    import sys
    publish_report(json.loads(Path(sys.argv[1]).read_text()), os.environ["GITHUB_RUN_ID"])
