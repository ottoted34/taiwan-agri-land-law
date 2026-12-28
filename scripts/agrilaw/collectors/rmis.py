"""農業部農村發展及水土保持署「農地及農舍法規檢索系統」(RMIS).
Access is checked against robots.txt on every run.
Three collectors share the parsers below:
  RmisInterpretations : 最新解釋函列表 (NewsList, full archive since 民國89) + NewsDetail full text
  RmisLaws            : 法規目錄 / 法規內容 / 歷史沿革 (incl. administrative rules not in MOJ)
  RmisLawExp          : 法規對應解釋函 (official law -> interpretation listing)"""
from __future__ import annotations

import re
import time
from datetime import date
from urllib.parse import urljoin

from ..articles import article_key, article_label, split_fulltext_articles
from ..html import by_id_suffix, soup, text_of
from ..http import SourceError
from ..scope import excluded
from ..util import clean, nfkc, normalize_docno, now_iso, roc_to_iso, sha256, subject_key
from .base import CollectResult, Collector

BASE = "https://rmis.ardswc.gov.tw/Web/"


# ---------------------------------------------------------------- parsers
def parse_news_list(html: str) -> tuple[list[dict], int | None]:
    doc = soup(html)
    rows = []
    for a in doc.find_all("a", id=re.compile(r"lvList_hlkEdit_\d+$")):
        idx = re.search(r"_(\d+)$", a["id"]).group(1)
        get = lambda k: nfkc(text_of(doc.find(id=re.compile(rf"lvList_{k}_{idx}$")), False))
        m = re.search(r"id=(\d+)", a.get("href", ""))
        if not m:
            continue
        rows.append({
            "rmis_id": int(m.group(1)),
            "date_text": get("lblExpDate"),
            "docno_text": get("lblExpWord"),
            "subject": clean(a.get_text()),
            "category": get("lblExpClass"),
        })
    last = None
    for href in [x.get("href", "") for x in doc.find_all("a")]:
        m = re.search(r"NewsList\.aspx\?page=(\d+)", href)
        if m:
            last = max(last or 0, int(m.group(1)))
    return rows, last


def parse_news_detail(html: str) -> dict | None:
    doc = soup(html)
    word = by_id_suffix(doc, "ucNewsDetailOut1_lblExpWord")
    if word is None:  # invalid ids redirect to the list page
        return None
    g = lambda k: text_of(by_id_suffix(doc, f"ucNewsDetailOut1_{k}"))
    serial = doc.find(id=re.compile(r"ucNewsDetailOut1_hfExpSn$"))
    return {
        "category": clean(g("lblExpClass")),
        "date_text": nfkc(g("lblExpDate")),
        "docno_text": nfkc(g("lblExpWord")),
        "agency_text": clean(g("lblExpDept")),
        "subject": clean(g("lblExpTitle")),
        "content": g("lblExpContent"),
        "memo": g("lblExpMemo"),
        "serial": serial.get("value") if serial else None,
    }


def parse_directory(html: str) -> list[dict]:
    doc = soup(html)
    out, seen = [], set()
    for a in doc.find_all("a", href=True):
        name = clean(a.get_text())
        href = urljoin(BASE, a["href"])
        if not name or len(name) < 3 or href in seen:
            continue
        m = re.search(r"LawDetail\.aspx\?id=(\d+)", href)
        if m:
            seen.add(href)
            out.append({"name": name, "rmis_law_id": int(m.group(1)), "url": href, "external": False})
        elif "law.moj.gov.tw" in href or "glrs.moi.gov.tw" in href:
            seen.add(href)
            out.append({"name": name, "url": href, "external": True})
    return out


def parse_law_detail(html: str) -> dict | None:
    doc = soup(html)
    name = by_id_suffix(doc, "ucLawDetailOut1_lblLawName")
    if name is None:
        return None
    arts = []
    for lab in doc.find_all(id=re.compile(r"dl4_lbl_ContentOrder_\d+$")):
        idx = re.search(r"_(\d+)$", lab["id"]).group(1)
        body = doc.find(id=re.compile(rf"dl4_lbl_Content_{idx}$"))
        label = nfkc(lab.get_text())
        key = article_key(label) or _point_key(label)
        if not key:
            continue
        arts.append({"key": key, "label": article_label(key) if article_key(label) else label,
                     "chapter": None, "text": _list_text(body)})
    hist = []
    for a in doc.find_all("a", id=re.compile(r"dl3_hlRelation_\d+$")):
        t = clean(a.get_text())
        m = re.search(r"id=(\d+)", a.get("href", ""))
        hist.append({"text": re.sub(r"^\d+、", "", t), "date": roc_to_iso(t), "rmis_history_id": int(m.group(1)) if m else None})
    att = []
    for lab in doc.find_all(id=re.compile(r"dl5_lbl_DocName_\d+$")):
        idx = re.search(r"_(\d+)$", lab["id"]).group(1)
        link = doc.find(id=re.compile(rf"dl5_hl_DocFile_{idx}$"))
        att.append({"name": clean(lab.get_text()), "url": urljoin(BASE, link["href"]) if link and link.get("href") else None})
    exp = by_id_suffix(doc, "ucLawDetailOut1_hl_LawExp")
    return {
        "name": clean(name.get_text()),
        "docno_text": clean(text_of(by_id_suffix(doc, "ucLawDetailOut1_lblLawCode"), False)),
        "date_text": nfkc(text_of(by_id_suffix(doc, "ucLawDetailOut1_lblLaw_Date"), False)),
        "articles": arts,
        "histories": hist,
        "attachments": att,
        "lawexp_url": urljoin(BASE, exp["href"]) if exp is not None and exp.get("href") else None,
    }


def _point_key(label: str) -> str | None:
    """行政規則 use 點: '一、' / '第1點' -> 'P1'."""
    from ..util import cn_to_int
    m = re.search(r"第?\s*([0-9一二三四五六七八九十百]+)(?:\s*[-之]\s*([0-9一二三四五六七八九十]+))?\s*[點、]", nfkc(label))
    if m and cn_to_int(m.group(1)) is not None:
        k = f"P{cn_to_int(m.group(1))}"
        if m.group(2) and cn_to_int(m.group(2)) is not None:
            k += f"-{cn_to_int(m.group(2))}"
        return k
    return None


def _list_text(node) -> str:
    """Keep <ol><li> numbering as 一、二、 like the official gazette text."""
    if node is None:
        return ""
    cn = "一二三四五六七八九十"
    for ol in node.find_all("ol"):
        for i, li in enumerate(ol.find_all("li", recursive=False), 1):
            prefix = (cn[i - 1] if i <= 10 else str(i)) + "、"
            li.insert(0, prefix)
    return text_of(node)


def parse_law_history(html: str) -> dict | None:
    doc = soup(html)
    name = by_id_suffix(doc, "ucLawHistoryDetailOut1_lblLawName")
    if name is None:
        return None
    content = text_of(by_id_suffix(doc, "ucLawHistoryDetailOut1_lbl_LawHistoryContent"))
    arts = split_fulltext_articles(content)
    return {
        "name": clean(name.get_text()),
        "docno_text": clean(text_of(by_id_suffix(doc, "ucLawHistoryDetailOut1_lblLawCode"), False)),
        "date": roc_to_iso(text_of(by_id_suffix(doc, "ucLawHistoryDetailOut1_lblLaw_Date"), False)),
        "content": content,
        "articles": arts if len(arts) >= 3 else [],
        "is_full_text": len(arts) >= 3,
    }


def parse_law_exp(html: str) -> dict | None:
    doc = soup(html)
    name = by_id_suffix(doc, "ucLawExpOut1_lblLawName")
    if name is None:
        return None
    # Index the three fields once, even for pages with thousands of letters.
    fields = {}
    pattern = re.compile(r"dl4_lbl_exp_(wprd|title|content)_(\d+)$")
    for node in doc.find_all(id=pattern):
        kind, idx = pattern.search(node["id"]).groups()
        fields.setdefault(idx, {})[kind] = node
    items = []
    for row in fields.values():
        if "wprd" not in row:
            return None
        number = row["wprd"].get_text()
        items.append({
            "docno_text": clean(number),
            "docno": normalize_docno(number),
            "title": clean(text_of(row.get("title"), False)),
            "content": text_of(row.get("content")),
        })
    return {"name": clean(name.get_text()), "items": items}


# ---------------------------------------------------------------- collectors
def interp_record(rmis_id: int, d: dict, list_row: dict | None) -> dict:
    url = f"{BASE}NewsDetail.aspx?id={rmis_id}"
    return {
        "source_key": f"rmis:{rmis_id}",
        "docno": normalize_docno(d["docno_text"]),
        "date": roc_to_iso(d["date_text"]),
        "date_text": d["date_text"],
        "agency_text": d.get("agency_text") or "",
        "category": d.get("category") or (list_row or {}).get("category") or "",
        "subject": d.get("subject") or (list_row or {}).get("subject") or "",
        "content": d.get("content") or "",
        "memo": d.get("memo") or "",
        "doc_class": "interpretation",
        "source": {"source_id": "rmis-interpretations", "url": url, "serial": d.get("serial"),
                   "fetched_at": now_iso()},
    }


def archive_window(last: int, recent: int, day: date, size: int = 10) -> range:
    """Daily catch-up independent of weekly crawl failures. Skip recent pages."""
    if last <= recent:
        return range(0)
    blocks = (last - recent + size - 1) // size
    start = recent + 1 + (day.toordinal() % blocks) * size
    return range(start, min(start + size, last + 1))


class RmisInterpretations(Collector):
    source_id = "rmis-interpretations"
    kind = "interpretation"

    def _listing(self, mode: str, res: CollectResult) -> list[dict]:
        """Retry missing pages in rounds. Never spin through a whole offline archive."""
        full = mode in ("weekly", "monthly", "full")
        res.extra["full_crawl"] = full
        recent = int(self.cfg.get("daily_pages", 3))
        last = None
        pending = [1]
        accepted = {}
        seen = set()
        failures = {}
        for delay in (0, 15, 45, 120):
            if delay:
                time.sleep(delay)
            consecutive = 0
            for page in pending:
                url = BASE + "NewsList.aspx" + (f"?page={page}" if page > 1 else "")
                try:
                    batch, end = parse_news_list(self.client.get(url, expect_html=True).text)
                    ids = {r["rmis_id"] for r in batch}
                    if not batch:
                        failures[page] = "空白頁"
                    elif len(ids) != len(batch) or seen.intersection(ids):
                        failures[page] = "重複資料"
                    elif page < (last or end or 1) and len(batch) != 10:
                        failures[page] = f"非末頁只有 {len(batch)} 筆"
                    else:
                        if page == 1:
                            last = end or 1
                            # Once the first page succeeds, enqueue its remaining pages for this pass.
                            pending.extend(range(2, (last if full else min(recent, last)) + 1))
                            if not full and last > recent:
                                window = archive_window(last, recent, date.fromisoformat(now_iso()[:10]))
                                pending.extend(window)
                                res.notes.append(f"每日輪查歷史列表第 {window.start} 至 {window.stop - 1} 頁")
                                # Re-read the official page before retrying any detail. Limit extra daily traffic.
                                extra = []
                                for number in self.cfg.get("_detail_retry", {}).values():
                                    if (isinstance(number, int) and recent < number <= last
                                            and number not in pending and number not in extra):
                                        extra.append(number)
                                        if len(extra) == 3:
                                            break
                                pending.extend(extra)
                                res.extra["retry_pages"] = extra
                        for row in batch:
                            row["page"] = page
                            row["listing_url"] = url
                        accepted[page] = batch
                        seen.update(ids)
                        failures.pop(page, None)
                        consecutive = 0
                        continue
                except SourceError as exc:
                    failures[page] = str(exc)
                    if page == 1 or exc.kind == "robots_disallowed":
                        res.status, res.complete = exc.kind, False
                        res.errors.append(str(exc))
                        return []
                consecutive += 1
                if consecutive >= 3:
                    res.notes.append(f"至第 {page} 頁連續 3 頁異常，暫停本輪")
                    break
            pending = [p for p in pending if p not in accepted]
            if not pending:
                break
        res.complete = full and not pending
        if pending:
            res.status = "partial" if accepted else "failed"
            sample = "、".join(str(p) for p in pending[:12])
            res.notes.append(f"列表第 {sample} 頁重試後仍無資料或未通過檢查，共缺 {len(pending)} 頁")
            res.errors.append(f"列表缺 {len(pending)} 頁，首筆第 {pending[0]} 頁：{failures[pending[0]]}")
        if last:
            res.notes.append(f"列表頁數：{last}，本次讀取 {len(accepted)} 頁、列表 {len(seen)} 筆（不重複）")
        return [row for page in sorted(accepted) for row in accepted[page]]

    def _verify_alternate(self, row: dict, pages: dict) -> dict | None:
        """Only recover a list redirect from the same authority's live law-specific copy."""
        lookup = self.cfg.get("_lawexp_lookup")
        no = normalize_docno(row["docno_text"])
        title = subject_key(row["subject"])
        date_iso = roc_to_iso(row["date_text"])
        if not (lookup and no and title and date_iso):
            return None
        old = lookup(no, title)
        if not old or old["docno"] != no or old.get("date") not in (None, date_iso):
            return None
        if subject_key(old["subject"]) != title or not old["content"].strip():
            return None
        sources = [s for s in old["sources"] if s["source_id"] == "rmis-lawexp"]
        if len(sources) != 1:
            return None
        url = sources[0]["url"]
        if not re.fullmatch(re.escape(BASE) + r"LawExp\.aspx\?id=\d+", url):
            return None
        if url not in pages:
            if len(pages) >= 5:
                return None
            pages[url] = None
            response = self.client.get(url, expect_html=True, timeout=120)
            if response.url == url:
                pages[url] = parse_law_exp(response.text)
        items = [item for item in (pages[url] or {}).get("items", [])
                 if item["docno"] == no and subject_key(item["title"]) == title]
        if len(items) != 1 or items[0]["content"] != old["content"] or excluded(self.kind, items[0]):
            return None
        # Keep the original record id and primary source. No list_hash: retry the detail next time.
        return {**{k: old.get(k, "") for k in ("agency_text", "memo", "subject", "content")},
                "docno": no, "date": date_iso, "date_text": row["date_text"], "category": row["category"],
                "source_key": f"rmis:{row['rmis_id']}", "verified_id": old["id"],
                "source": {"source_id": self.source_id, "url": row["listing_url"],
                           "verified_against": url, "fetched_at": now_iso()}}

    def collect(self, mode: str) -> CollectResult:
        res = CollectResult(self.source_id, self.kind)
        known = self.cfg.get("_known", {})
        rows = self._listing(mode, res)
        res.extra["listed_keys"] = [f"rmis:{r['rmis_id']}" for r in rows]
        if not rows or (res.extra["full_crawl"] and not res.complete):
            # Keep the previous snapshot. A daily window may still import valid new rows.
            return res
        eligible = [r for r in rows if not excluded(self.kind, r)]
        if len(rows) != len(eligible):
            res.notes.append(f"列表先排除回饋金資料 {len(rows) - len(eligible)} 筆")
        retry = dict(self.cfg.get("_detail_retry", {}))
        pages = {f"rmis:{r['rmis_id']}": r["page"] for r in eligible}
        if res.complete:
            retry = {k: pages[k] for k in retry if k in pages}
        else:
            # Rotate pages even if the listing shifted or a page is temporarily down.
            for key, page in list(retry.items()):
                if page in res.extra.get("retry_pages", []):
                    retry[key] = retry.pop(key)
            for key in set(res.extra["listed_keys"]) - pages.keys():
                retry.pop(key, None)
        res.extra["detail_retry"] = retry
        rows = eligible
        refetch_all = mode in ("monthly", "full")
        max_detail = int(self.cfg.get("max_detail_per_run", 2500))
        fetched = 0
        alternate_pages = {}
        for row in rows:
            key = f"rmis:{row['rmis_id']}"
            lh = sha256([row["date_text"], row["docno_text"], row["subject"], row["category"]])
            k = known.get(key)
            if key not in retry and k and k.get("list_hash") == lh and not refetch_all:
                continue
            # Count failed attempts against the budget too. Retain the key until validation succeeds.
            retry[key] = row["page"]
            if fetched >= max_detail:
                if not res.extra.get("detail_limit"):
                    res.errors.append("已達單次明細擷取上限，其餘於下次執行補足")
                    res.extra["detail_limit"] = True
                res.complete = False
                continue
            fetched += 1
            try:
                response = self.client.get(f"{BASE}NewsDetail.aspx?id={row['rmis_id']}", expect_html=True)
                d = parse_news_detail(response.text)
                if d is None and response.url.split("?")[0] == BASE + "NewsList.aspx":
                    verified = self._verify_alternate(row, alternate_pages)
                    if verified:
                        res.records.append(verified)
                        res.notes.append(f"{key} 官方導回列表，已核對法規對應函釋原文，{verified['docno']}，{verified['date']}")
                        continue
            except SourceError as e:
                res.errors.append(f"detail {row['rmis_id']}: {e}")
                continue
            if d is None:
                reason = "官方導回列表" if "NewsList.aspx" in response.url else "明細頁無資料"
                res.errors.append(f"detail {row['rmis_id']}: {reason}（{row['docno_text']}，{row['date_text']}，"
                                  f"{row['subject'][:110]}，{row['listing_url']}）")
                continue
            rec = interp_record(row["rmis_id"], d, row)
            rec["list_hash"] = lh
            res.records.append(rec)
        res.notes.append(f"明細擷取 {fetched} 筆")
        res.requests = self.client.requests_made
        if res.errors:
            res.status = "partial"
        return res


class RmisLaws(Collector):
    """Laws hosted on RMIS (incl. 行政規則 not in the MOJ database) and their 歷史沿革 pages."""
    source_id = "rmis-laws"
    kind = "law"

    def collect(self, mode: str) -> CollectResult:
        res = CollectResult(self.source_id, self.kind)
        try:
            entries = parse_directory(self.client.get(BASE + "Directory.aspx", expect_html=True).text)
        except SourceError as e:
            res.status, res.complete, res.errors = e.kind, False, [str(e)]
            return res
        local = [e for e in entries if not e["external"]]
        if len(local) < 5:
            res.status, res.complete = "failed", False
            res.errors.append(f"法規目錄僅解析到 {len(local)} 筆，疑似版面變更")
            return res
        known_hist: set = set(self.cfg.get("_known_history_ids", []))
        fetch_history = mode in ("weekly", "monthly", "full")
        for e in local:
            try:
                d = parse_law_detail(self.client.get(e["url"], expect_html=True).text)
            except SourceError as ex:
                res.errors.append(f"{e['name']}: {ex}")
                continue
            if not d or not d["articles"]:
                res.errors.append(f"{e['name']}: 法規內容解析失敗")
                continue
            versions = []
            if fetch_history:
                for h in d["histories"]:
                    hid = h.get("rmis_history_id")
                    if not hid or (hid in known_hist and mode != "full"):
                        continue
                    try:
                        hv = parse_law_history(self.client.get(f"{BASE}LawHistoryDetail.aspx?id={hid}", expect_html=True).text)
                    except SourceError as ex:
                        res.errors.append(f"history {hid}: {ex}")
                        continue
                    if hv:
                        hv.update(rmis_history_id=hid, url=f"{BASE}LawHistoryDetail.aspx?id={hid}", entry=h["text"])
                        versions.append(hv)
            level = "行政規則" if e["rmis_law_id"] >= 3000 else ("法律" if e["rmis_law_id"] < 2000 else "命令")
            res.records.append({
                "rmis_law_id": e["rmis_law_id"],
                "name": d["name"] or e["name"],
                "level": level,
                "docno_text": d["docno_text"],
                "modified_date": roc_to_iso(d["date_text"]),
                "articles": d["articles"],
                "histories": d["histories"],
                "attachments": d["attachments"],
                "lawexp_url": d["lawexp_url"],
                "versions": versions,
                "source": {"source_id": self.source_id, "url": e["url"], "fetched_at": now_iso()},
            })
        res.extra = {"external_links": [e for e in entries if e["external"]]}  # type: ignore[attr-defined]
        res.requests = self.client.requests_made
        if res.errors:
            res.status = "partial"
        return res


class RmisLawExp(Collector):
    source_id = "rmis-lawexp"
    kind = "relation"

    def collect(self, mode: str) -> CollectResult:
        res = CollectResult(self.source_id, self.kind)
        for law in self.cfg.get("_laws", []):  # [{"law_id", "lawexp_url"}]
            try:
                d = parse_law_exp(self.client.get(law["lawexp_url"], expect_html=True, timeout=120).text)
            except SourceError as ex:
                res.errors.append(f"{law['law_id']}: {ex}")
                continue
            if not d or not d["name"]:
                res.errors.append(f"{law['law_id']}: 無法辨識法規對應函釋頁")
                continue
            for it in d["items"]:
                res.records.append({"law_id": law["law_id"], "docno": it["docno"], "docno_text": it["docno_text"], "title": it["title"],
                                    "content": it["content"], "evidence_url": law["lawexp_url"]})
        res.requests = self.client.requests_made
        if res.errors:
            res.complete = False
            res.status = "partial" if res.records else "failed"
        return res
