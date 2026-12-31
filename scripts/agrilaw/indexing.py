"""Build static data for the website (web/public/data). Regenerated from data/ on every deploy,
so the search index can always be rebuilt and never becomes a second source of truth."""
from __future__ import annotations

import re
import json
import os
import shutil
from urllib.parse import urljoin
from datetime import datetime, timedelta

from . import paths
from .verification import annotate, reviews, passages_for, assign_reviews
from .citation_index import add_links, source_kind
from .agencies import registry
from .regional import saved
from .relations import law_name_map, manual_entries
from .store import Store
from .util import TW, load_yaml, now_iso, read_json, write_json
from .validity import STATUS_LABELS


LIST_FIELDS = ("id", "no", "d", "s", "v", "rel", "fl", "yh", "kind", "seen")


def build() -> dict:
    out = paths.WEB_DATA
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    laws = sorted(Store(paths.LAWS, cache=False).all(), key=lambda l: (not l.get("core"), l["name"]))
    interps = sorted(Store(paths.INTERP, cache=False).all(), key=lambda r: r.get("date") or (f"{r['year_hint']}-00" if r.get("year_hint") else ""), reverse=True)
    techs = sorted(Store(paths.TECH, cache=False).all(), key=lambda r: r.get("date") or "", reverse=True)
    reg = registry()
    agencies = reg["agencies"]
    law_names = {l["id"]: l["name"] for l in laws}
    formal_names = set(law_names.values())
    law_aliases = {alias: lid for alias, lid in law_name_map(laws).items() if alias not in formal_names}

    # ---- laws
    law_index = []
    comparable = {}
    for l in laws:
        versions = []
        vdir = paths.LAWS / "versions" / l["id"]
        if vdir.exists():
            for p in sorted(vdir.glob("*.json")):
                v = read_json(p)
                versions.append({"id": v["version_id"], "date": v.get("modified_date"), "kind": v["kind"],
                                 "full": v.get("is_full_text"), "entry": v.get("entry") or v.get("note"),
                                 "url": v.get("url")})
                write_json(out / "versions" / l["id"] / f"{v['version_id']}.json", v, compact=True)
        versions.sort(key=lambda v: (v["date"] or "", v["kind"] != "captured"))
        detail = {k: l.get(k) for k in ("id", "name", "level", "category", "official_url", "modified_date", "effective_date",
                                        "effective_note", "abandon_note", "status", "histories", "articles", "attachments",
                                        "topics", "core", "sources", "primary_source", "rmis", "cross_check", "flags",
                                        "former_names", "last_checked", "last_changed", "first_seen", "change_log", "foreword",
                                        "county", "docno_text", "published_date", "system_path", "review")}
        detail["versions"] = versions
        if pair := amendment_pair(l, versions):
            comparable[l["id"]] = pair
        write_json(out / "laws" / f"{l['id']}.json", detail, compact=True)
        law_index.append({"id": l["id"], "n": l["name"], "lv": l.get("level"), "st": l.get("status"), "md": l.get("modified_date"),
                          "tp": l.get("topics", []), "core": bool(l.get("core")), "src": l.get("primary_source"),
                          "u": l.get("official_url"), **({"cty": l["county"], "scn": l.get("scenarios", [])} if l.get("county") else {}),
                          "h": [[h.get("date") or "", h.get("text", "")[:160]] for h in l.get("histories", [])],
                          "a": [[a["key"], a.get("label"), a.get("chapter"), a["text"]] for a in l["articles"]]})
    write_json(out / "search-laws.json", law_index, compact=True)
    write_json(out / "annexes.json", facility_annexes(laws), compact=True)

    # ---- interpretations
    it_index = []
    pdfs = load_yaml(paths.CONFIG / "relations/citation_pdfs.yaml")
    course_path = paths.CONFIG / "relations" / "course_summaries.yaml"
    lectures = {(r["docno"], r.get("date")): r["course"]
                for r in (load_yaml(course_path) or {}).get("items", [])} if course_path.exists() else {}
    passages = passages_for(interps, load_yaml(paths.CONFIG / "relations/passages.yaml"))
    checked = apply_reviews(interps)
    write_json(out / "recent.json", updates(laws, interps, comparable), compact=True)
    write_json(out / "faq.json", faq(laws, interps), compact=True)   # 須在套用人工查核之後
    for r in interps:
        if r["id"] not in checked and (r.get("validity") or {}).get("confirmed"):
            raise ValueError("人工查核紀錄已移除，請重算衍生資料")
        rel = [[x["law_id"], x.get("article"), x["kind"]] for x in r.get("relations", [])]
        it_index.append({"id": r["id"], "no": r["docno"], "d": r.get("date"), "ag": r.get("agency_text") or r.get("historical_name") or "",
                         "agid": r.get("agency_id"), "h": bool(r.get("is_historical")), "cat": r.get("category"),
                         "verified": r["id"] in checked, "seen": r.get("first_seen"), "kind": source_kind(r),
                         "s": r.get("subject") or "", "c": r.get("content") or "", "tp": r.get("topics", []),
                         "v": (r.get("validity") or {}).get("status"), "rel": rel, "fl": r.get("flags", []), "yh": r.get("year_hint")})
        if r["id"] in passages:
            it_index[-1]["passages"] = passages[r["id"]]
        for source in r.get("sources", []):
            pdf = pdfs.get(source.get("source_key"))
            if pdf and pdf["docno"] == r["docno"]:
                it_index[-1]["citation_pdf"] = pdf["url"]
                break
        if "course_summary" in r.get("flags", []):
            it_index[-1]["courses"] = lectures.get((r["docno"], r.get("date")), [])
        write_json(out / "interps" / f"{r['id']}.json", {k: r.get(k) for k in (
            "id", "docno", "date", "date_text", "agency_text", "agency_id", "agency_name", "historical_name", "is_historical",
            "category", "subject", "content", "memo", "sources", "validity", "topics", "flags", "relations", "first_seen",
            "last_synced", "version", "history", "source_missing_since", "year_hint")}, compact=True)
    annotate(it_index)
    add_links(it_index)
    write_json(out / "search-interps.json", it_index, compact=True)
    # 首頁與法規頁只列標題，不必下載全部內文
    write_json(out / "list-interps.json", [{k: r[k] for k in LIST_FIELDS} for r in it_index], compact=True)

    # ---- technical
    tech_index = [{"id": t["id"], "t": t["title"], "se": t.get("series"), "is": t.get("issue"), "ag": t.get("agency_id"),
                   "au": t.get("authors"), "d": t.get("date"), "u": t.get("url"), "tp": t.get("topics", []),
                   "isbn": t.get("isbn"), "gpn": t.get("gpn"), "pg": t.get("pages"), "ds": (t.get("dataset") or {}).get("title"),
                   "dsu": (t.get("dataset") or {}).get("url"), "lic": t.get("license"), "ls": t.get("last_synced"),
                   "miss": t.get("source_missing_since"), "ab": t.get("abstract")} for t in techs]
    write_json(out / "search-tech.json", tech_index, compact=True)

    # ---- sources / status
    status = read_json(paths.META / "source-status.json", {}) or {}
    src_reg = load_yaml(paths.CONFIG / "sources" / "registry.yaml")
    audit = read_json(paths.META / "source-audit-latest.json", {}) or {}
    audit_by = {a["source_id"]: a for a in audit.get("results", [])}
    per_agency: dict[str, dict] = {aid: {"laws": 0, "interps": 0, "tech": 0} for aid in agencies}
    for r in interps:
        if r.get("agency_id") in per_agency:
            per_agency[r["agency_id"]]["interps"] += 1
    for t in techs:
        if t.get("agency_id") in per_agency:
            per_agency[t["agency_id"]]["tech"] += 1
    write_json(out / "sources.json", {
        "registry": src_reg, "audit": audit_by, "audit_checked_at": audit.get("checked_at"),
        "agencies": list(agencies.values()), "historical": reg["historical"], "per_agency": per_agency,
        "catalog": read_json(paths.META / "datamoa-catalog.json", None),
        "local_candidates": read_json(paths.META / "local-candidates.json", None)}, compact=True)

    # 更新紀錄（data/updates）只留在 Repository 供維護者查看，不發布到網站

    counts = {"laws": len(laws), "articles": sum(len(l["articles"]) for l in laws), "interps": len(interps),
              "tech": len(techs), "law_versions": sum(1 for _ in (paths.LAWS / "versions").glob("*/*.json")) if (paths.LAWS / "versions").exists() else 0}
    vcount: dict[str, int] = {}
    for r in interps:
        s = (r.get("validity") or {}).get("status")
        vcount[s] = vcount.get(s, 0) + 1
    last_success = {sid: (status.get(sid) or {}).get("last_success") for sid in status}
    manifest = {
        "built_at": now_iso(), "git_sha": os.environ.get("GITHUB_SHA", "")[:12], "counts": counts, "validity_counts": vcount,
        "validity_labels": STATUS_LABELS,
        "source_checks": {sid: {key: values.get(key) for key in ("last_checked", "last_status", "last_full_compare")}
                          for sid, values in status.items() if sid != "source-audit"},
        "last_success_any": max([v for v in last_success.values() if v] or [None], key=lambda x: x or ""),
        "law_names": law_names,
        "law_aliases": law_aliases,
        "law_redirects": {f"RMIS-{l['rmis']['rmis_law_id']}": l["id"] for l in laws
                          if l.get("primary_source") == "moj-law-api" and (l.get("rmis") or {}).get("rmis_law_id")
                          and f"RMIS-{l['rmis']['rmis_law_id']}" not in law_names},
        "agency_names": {k: v.get("short") or v["name"] for k, v in agencies.items()},
        "topics": load_yaml(paths.CONFIG / "topics" / "topics.yaml"),
        "synonyms": load_yaml(paths.CONFIG / "synonyms" / "search_synonyms.yaml")["groups"],
        "related": load_yaml(paths.CONFIG / "synonyms" / "search_synonyms.yaml").get("related") or {},
        "latest": {"interps": [x["id"] for x in [r for r in it_index if r["d"] and r["kind"] != "excerpt"][:8]], "tech": [x["id"] for x in tech_index[:6]],
                   "laws": [l["id"] for l in sorted(laws, key=lambda l: l.get("modified_date") or "", reverse=True)[:6]]},
        "counties": county_summary(laws),
    }
    write_json(out / "manifest.json", manifest, compact=True)
    # Stable, read-only JSON interface. All resource paths are relative to the catalog.
    write_json(out / "api/v1/index.json", {
        "version": 1, "built_at": manifest["built_at"], "git_sha": manifest["git_sha"],
        "counts": counts, "resources": {
            "manifest": "../../manifest.json", "sources": "../../sources.json",
            "laws": "../../search-laws.json", "letters": "../../search-interps.json",
            "law": "../../laws/{id}.json", "letter": "../../interps/{id}.json",
            "revision": "../../versions/{law_id}/{version_id}.json",
        }, "schema": "letters.schema.json",
        "notice": "非官方資料。效力及引文日期須查閱原文及後續修正。"
    })
    write_json(out / "api/v1/letters.schema.json", {
        "$schema": "https://json-schema.org/draft/2020-12/schema", "type": "array",
        "items": {"type": "object", "required": ["id", "no", "d", "v", "fl", "kind", "verified", "priority"],
                  "properties": {
                      **{k: {"type": "string"} for k in ("id", "no", "s", "c", "ag", "kind", "v")},
                      "d": {"type": ["string", "null"], "format": "date"},
                      "fl": {"type": "array", "items": {"type": "string"}},
                      "priority": {"type": "boolean"}, "verified": {"type": "boolean"},
                      "dating": {"type": "object", "required": ["conflict", "evidence"]}}}
    })
    return {"out": str(out), **counts}


def facility_annexes(laws: list[dict]) -> dict:
    """附表細目。官方附件網址與擷取時不同，代表附表可能已修正，標示 outdated 供網站提醒。"""
    folder = paths.CONFIG / "facilities"
    data = read_json(folder / "annexes.json")
    names = load_yaml(folder / "aliases.yaml")
    law = next((l for l in laws if l["id"] == data["law"]), None)
    pdfs = [a for a in (law or {}).get("attachments", []) if a.get("name", "").upper().endswith(".PDF")]
    current = {a.get("url") for a in pdfs}

    def latest(annex: dict) -> str:
        """已更換時連到同名附表的新檔；找不到就留空，由網站改連法規頁。"""
        if annex["url"] in current:
            return annex["url"]
        return next((a["url"] for a in pdfs if a["name"].startswith(annex["title"][:3])), "")
    items, used = [], set()
    for annex in data["annexes"]:
        for i, row in enumerate(annex["items"], 1):
            key = f"{annex['annex']} {row['name']}"
            hits = [k for k in names["aliases"] if key.startswith(k)]
            used.update(hits)
            items.append({"id": f"{annex['annex']}-{i}", "annex": annex["annex"], "category": row["category"], "name": row["name"],
                          "rule": row["rule"], "land": row["land"], "pages": row["pages"],
                          "alias": sorted({a for k in hits for a in names["aliases"][k]})})
    if unused := set(names["aliases"]) - used:
        raise ValueError(f"附表俗稱對照找不到細目 {sorted(unused)}")
    return {"law": data["law"], "modified_date": data["modified_date"], "notes": names["notes"], "items": items,
            "annexes": [{"annex": a["annex"], "title": a["title"], "url": latest(a), "outdated": a["url"] not in current}
                        for a in data["annexes"]]}


def amendment_pair(law: dict, versions: list[dict]) -> dict | None:
    """最新版與修正日期較早的前一份全文。同一次修正可能有多份擷取，不可互相比對。gap 表示兩版之間另有修正。"""
    full = [v for v in versions if v["full"] and v["date"]]
    latest = law.get("modified_date")
    after = [v for v in full if v["date"] == latest]
    before = [v for v in full if latest and v["date"] < latest]
    if not after or not before:
        return None
    a, b = max(before, key=lambda v: v["date"]), after[-1]
    gap = any(a["date"] < (h.get("date") or "") < latest and re.search("修正(?:公布|發布)|增訂|刪除", h.get("text", ""))
              for h in law.get("histories", []))
    return {"a": a["id"], "b": b["id"], "d": a["date"], "gap": gap}


def updates(laws: list[dict], interps: list[dict], comparable: dict | None = None, today: str | None = None) -> dict:
    """近一年官方修正的法規與發布的函釋，以官方日期排列。課程摘錄與未載日期的函釋不列。"""
    today = today or datetime.now(TW).date().isoformat()
    since = f"{int(today[:4]) - 1}{today[4:]}"
    rows = []
    for l in laws:
        entries = [h for h in l.get("histories", []) if since <= (h.get("date") or "") <= today]
        # 沿革未更新時，仍以法規的修正日期列出
        if not entries and since <= (l.get("modified_date") or "") <= today:
            entries = [{"date": l["modified_date"], "text": ""}]
        rows += [{"t": "law", "id": l["id"], "d": h["date"], "s": l["name"], "x": h.get("text", ""),
                  "cty": l.get("county"), "cmp": (comparable or {}).get(l["id"]) if h["date"] == l.get("modified_date") else None} for h in entries]
    rows += [{"t": "interp", "id": r["id"], "d": r["date"], "s": r.get("subject") or r["docno"], "x": r["docno"],
              "v": (r.get("validity") or {}).get("status"), "seen": (r.get("first_seen") or "")[:10]}
             for r in interps if since <= (r.get("date") or "") <= today and "course_summary" not in r.get("flags", [])]
    rows.sort(key=lambda r: (r["d"], r["t"] == "law", r["id"]), reverse=True)
    return {"since": since, "rows": rows}


def apply_reviews(interps: list[dict]) -> dict:
    """以人工查核登錄覆蓋儲存的效力狀態，讓各頁與健康檢查一致。"""
    checked = assign_reviews(reviews(manual_entries().get("validity")), interps)
    for r in interps:
        if r["id"] in checked:
            r["validity"] = checked[r["id"]]
    return checked


def faq(laws: list[dict], interps: list[dict]) -> dict:
    """常見問題。逐字核對引文；法規再修正、引文不符或函釋效力改變時列入 stale，不中斷建置。"""
    data = load_yaml(paths.CONFIG / "faq.yaml")
    annexes = facility_annexes(laws)
    by_law = {l["id"]: l for l in laws}
    by_id = {r["id"]: r for r in interps}

    def flat(text: str) -> str:
        return "".join((text or "").split())
    items = []
    for x in data["items"]:
        stale, quotes, letters = [], [], []
        for law_id, key, text in x.get("laws", []):
            law = by_law.get(law_id) or {}
            article = next((a for a in law.get("articles", []) if a["key"] == key), None)
            if not article or flat(text) not in flat(article["text"]):
                stale.append(f"{law.get('name', law_id)}第{key}條文字已變動")
            elif law.get("modified_date") != data["checked"][law_id] or law.get("status") != "current":
                stale.append(f"{law['name']}已於{law.get('modified_date')}修正")
            quotes.append({"law": law_id, "name": law.get("name", law_id), "key": key, "text": text})
        for number, name, text in x.get("annex", []):
            row = next((i for i in annexes["items"] if i["annex"] == number and i["name"].startswith(name)), None)
            if not row or flat(text) not in flat(row["rule"]):
                stale.append(f"附表{number}文字已變動")
            elif annexes["annexes"][number - 1]["outdated"]:
                stale.append(f"附表{number}官方檔案已更換")
            quotes.append({"annex": number, "name": (row or {}).get("category", ""), "text": text})
        for letter_id, text, about in x.get("letters", []):
            r = by_id.get(letter_id)
            if not r or flat(text) not in flat(r.get("content")):
                stale.append(f"函釋 {letter_id} 文字已變動")
                continue
            if r["validity"]["status"] != "no_known_cessation" or r.get("source_missing_since"):
                stale.append(f"引用的函釋 {r['docno']} 效力資訊已變動")
            letters.append({"id": letter_id, "no": r["docno"], "d": r.get("date"), "v": r["validity"]["status"], "text": text, "about": about})
        items.append({**{k: x[k] for k in ("id", "group", "q", "point", "search")}, "link": x.get("link"),
                      "quotes": quotes, "letters": letters, "stale": sorted(set(stale))})
    return {"checked": max(data["checked"].values()), "items": items}


def county_summary(laws: list[dict]) -> list[dict]:
    """縣市選單：依 config/local/counties.yaml；收錄數以實際資料計算，未查核者 checked=false。"""
    p = paths.CONFIG / "local" / "counties.yaml"
    cfg = (load_yaml(p) or {}).get("counties", []) if p.exists() else []
    n: dict[str, int] = {}
    for l in laws:
        if l.get("county"):
            n[l["county"]] = n.get(l["county"], 0) + 1
    portals = load_yaml(p.parent / "governments.yaml")
    systems = load_yaml(p.parent / "portals.yaml")
    directories = load_yaml(p.parent / "review.yaml")
    services = load_yaml(p.parent / "agriculture.yaml")
    announcements = load_yaml(p.parent / "announcements.yaml")
    inventory = load_yaml(p.parent / "inventory.yaml")
    report = read_json(paths.META / "local-check.json", {})
    snapshots = saved()
    def evidence(code):
        row = report.get("counties", {}).get(code, {})
        return {"scan": {**row, "run": report.get("run")} if row else None,
                "previews": [{**doc["body"], "id": code+"-"+k, "captured": doc["captured"],
                              "run": doc["run"], "comparison": row.get("texts", {}).get(k)}
                             for k,doc in snapshots.get(code, {}).items()]}
    out = [{**evidence(c["code"]), "portal": portals[c["code"]], "inventory_at": inventory["checked_at"],
            "services": [{"title": item["title"], "url": item["url"]}
                         for item in services.get(c["code"], [])],
            "announcements": announcements.get(c["code"], []),
            "directory": [{"url": urljoin(systems[c["code"]], "LawContent.aspx?id=" + gid), **item}
                          for gid, item in directories.get(c["code"], {}).items()],
            "name": c["name"], "checked": bool(c.get("checked")), "laws": n.get(c["name"], 0),
            "law_system": c.get("law_system") or systems[c["code"]],
            "portal_read": c["code"] in inventory["reachable"],
            "auto_sync": bool(c.get("auto_sync")), "note": " ".join(str(c.get("audit") or "").split())} for c in cfg]
    return sorted(out, key=lambda c: (not c["checked"], -c["laws"]))


def health(max_age_hours: float) -> tuple[bool, str]:
    from .sync import COURSE, PLANS

    status = read_json(paths.META / "source-status.json", {}) or {}
    now = datetime.now(TW)
    bad = []
    for sid in PLANS["daily"]:
        if sid == COURSE:
            continue
        ls = (status.get(sid) or {}).get("last_success")
        if not ls:
            bad.append(f"{sid}: 從未成功")
            continue
        age = now - datetime.fromisoformat(ls)
        if age > timedelta(hours=max_age_hours):
            bad.append(f"{sid}: 上次成功 {ls}（{age.total_seconds() / 3600:.0f} 小時前）")
    rmis = status.get("rmis-interpretations", {})
    last_list = rmis.get("last_full_listing") or rmis.get("last_full_compare")
    if not last_list or now - datetime.fromisoformat(last_list) > timedelta(days=8):
        bad.append(f"rmis-interpretations: 超過 8 天未取得完整列表（上次 {last_list or '無紀錄'}）")
    law = Store(paths.LAWS, cache=False).get("M0020022")
    stale = [str(a["annex"]) for a in facility_annexes([law] if law else [])["annexes"] if a["outdated"]] if law else []
    if stale:
        bad.append(f"容許辦法附表{'、'.join(stale)}的官方檔案已更換，請重新擷取核對（scripts/tools/extract_annexes.py）")
    if law:
        letters = list(Store(paths.INTERP, cache=False).all())
        apply_reviews(letters)
        old = [f"{x['q']}（{'、'.join(x['stale'])}）" for x in faq(list(Store(paths.LAWS, cache=False).all()), letters)["items"] if x["stale"]]
        if old:
            bad.append("常見問題引用的規定已變動，請核對 config/faq.yaml：" + "；".join(old))
    if bad:
        return False, "資料同步逾時：\n" + "\n".join(bad)
    return True, "所有每日來源皆於期限內成功同步"
