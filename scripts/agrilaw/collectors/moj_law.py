"""全國法規資料庫 Open API（法務部）— official open data, full text of 法律 and 命令.
Read zipped JSON first, then zipped XML if unavailable. Keep only configured laws."""
from __future__ import annotations

import ast
import io
import json
import re
import zipfile

from lxml import etree

from ..articles import article_key, article_label
from ..http import RobotsDisallowed, SourceError
from ..util import clean, load_yaml, nfkc, now_iso, roc_to_iso
from ..paths import CONFIG
from .base import CollectResult, Collector

ENDPOINTS = {"law": "https://law.moj.gov.tw/api/ch/law/json", "order": "https://law.moj.gov.tw/api/ch/order/json"}


def _attachments(v) -> list[dict]:
    if not v:
        return []
    if isinstance(v, str):
        try:
            v = ast.literal_eval(v)
        except (ValueError, SyntaxError):
            try:
                v = json.loads(v)
            except ValueError:
                return []
    return [{"name": clean(a.get("FileName")), "url": a.get("FileURL")} for a in v if isinstance(a, dict)]


def _histories(text: str) -> list[dict]:
    """'1.中華民國...號令訂定...\r\n  ...' -> [{seq, text, date}]"""
    if not text:
        return []
    joined = re.sub(r"\r?\n\s*", "", text)
    chunks = re.split(r"(?=中華民國[一二三四五六七八九十百零〇]+年)", joined)
    out = []
    for ch in chunks:
        ch = re.sub(r"\s*\d{1,3}\.\s*$", "", ch).strip()  # trailing numbering of the next entry
        ch = re.sub(r"^\d{1,3}\.\s*", "", ch).strip()
        if not ch.startswith("中華民國"):
            continue
        out.append({"seq": len(out) + 1, "text": clean(ch), "date": _roc_cn_date(ch)})
    return out


_CN_YEAR = re.compile(r"中華民國([一二三四五六七八九十百零〇]+)年([一二三四五六七八九十]+)月([一二三四五六七八九十]+)日")


def _roc_cn_date(s: str) -> str | None:
    from ..util import cn_to_int
    m = _CN_YEAR.search(s)
    if not m:
        return roc_to_iso(s)
    y, mo, d = (cn_to_int(x) for x in m.groups())
    if None in (y, mo, d):
        return None
    return roc_to_iso(f"{y}/{mo}/{d}")


def name_key(name):
    # The dataset and website can differ in spacing around the enactment date.
    return re.sub(r"(?<=\d) +(?=訂定\))", "", nfkc(name))


def targets():
    return load_yaml(CONFIG / "sources" / "laws.yaml")["laws"]


def normalize_law(raw: dict, level_hint: str) -> dict:
    pcode = None
    m = re.search(r"pcode=([A-Za-z0-9]+)", raw.get("LawURL") or "", re.I)
    if m:
        pcode = m.group(1).upper()
    articles, chapter = [], None
    for a in raw.get("LawArticles") or []:
        if a.get("ArticleType") == "C":
            chapter = clean(a.get("ArticleContent"))
            continue
        key = article_key(a.get("ArticleNo") or "")
        if not key:
            continue
        articles.append({"key": key, "label": article_label(key), "chapter": chapter,
                         "text": (a.get("ArticleContent") or "").replace("\r\n", "\n").strip()})
    abandon = nfkc(raw.get("LawAbandonNote"))
    eff_note = nfkc(raw.get("LawEffectiveNote"))
    status = "current"
    if abandon:
        status = "abolished"
    elif eff_note and re.search(r"尚未|另定|施行日期", eff_note):
        status = "partially_pending"
    return {
        "id": pcode,
        "name": clean(raw.get("LawName")),
        "level": nfkc(raw.get("LawLevel")) or level_hint,
        "category": nfkc(raw.get("LawCategory")),
        "official_url": f"https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode={pcode}" if pcode else raw.get("LawURL"),
        "modified_date": roc_to_iso(raw.get("LawModifiedDate")) if raw.get("LawModifiedDate") else None,
        "effective_date": roc_to_iso(raw.get("LawEffectiveDate")) if raw.get("LawEffectiveDate") else None,
        "effective_note": clean(raw.get("LawEffectiveNote")),
        "abandon_note": clean(raw.get("LawAbandonNote")),
        "status": status,
        "histories": _histories(raw.get("LawHistories") or ""),
        "foreword": clean(raw.get("LawForeword")),
        "articles": articles,
        "attachments": _attachments(raw.get("LawAttachements")),
    }


def _element_fields(element):
    return {field.tag: field.text or "" for field in element if not len(field)}


def xml_dataset(stream, wanted):
    """國家法規 XML 檔大，逐部處理，只留追蹤項目。"""
    items = []
    count = 0
    parser = etree.iterparse(stream, events=("end",), tag="Law", resolve_entities=False, no_network=True)
    for _, law in parser:
        count += 1
        if name_key(law.findtext("LawName")) in wanted:
            raw = _element_fields(law)
            raw["LawAttachements"] = [_element_fields(f) for f in law.findall("LawAttachements/File")]
            raw["LawArticles"] = []
            for node in law.findall("LawArticles/Article"):
                article = _element_fields(node)
                # 法務部 XML 原始欄名為 ArticleConctent，JSON 為 ArticleContent。
                if "ArticleConctent" in article:
                    article["ArticleContent"] = article.pop("ArticleConctent")
                if "ArticleContent" not in article:
                    raise ValueError("XML 條文欄位缺漏")
                raw["LawArticles"].append(article)
            if not raw["LawArticles"] or not raw.get("LawURL"):
                raise ValueError("XML 條文或來源缺漏")
            items.append(raw)
        law.clear()
        while law.getprevious() is not None:
            del law.getparent()[0]
    if parser.root.tag != "Laws" or not parser.root.get("UpdateDate") or count < 100 or not items:
        raise ValueError("XML 格式異常或未取得追蹤法規")
    return {"Laws": items, "UpdateDate": parser.root.get("UpdateDate")}


def read_dataset(content, fmt, wanted):
    with zipfile.ZipFile(io.BytesIO(content)) as archive:
        member = next((f for f in archive.infolist() if f.filename.lower().endswith("." + fmt)), None)
        if not member or member.file_size > 300_000_000:
            raise ValueError("缺少資料檔或解壓後超過 300 MB")
        with archive.open(member) as stream:
            if fmt == "xml":
                return xml_dataset(stream, wanted)
            data = json.load(stream)
    laws = data.get("Laws") if isinstance(data, dict) else None
    if not isinstance(laws, list) or len(laws) < 100 or not all(isinstance(l, dict) for l in laws):
        raise ValueError("JSON 法規筆數或格式異常")
    return data


class MojLawCollector(Collector):
    source_id = "moj-law-api"
    kind = "law"

    def targets(self) -> list[dict]:
        return targets()

    def collect(self, mode: str) -> CollectResult:
        res = CollectResult(self.source_id, self.kind)
        want = {name_key(t["name"]): t for t in self.targets()}
        found: set[str] = set()
        update_dates = {}
        for level, primary in ENDPOINTS.items():
            failures = []
            data = None
            for fmt in ("json", "xml"):
                url = primary.rsplit("/", 1)[0] + "/" + fmt
                try:
                    data = read_dataset(self.client.get(url, timeout=300).content, fmt, want)
                    break
                except RobotsDisallowed as exc:
                    failures.append(str(exc))
                    break
                except (SourceError, zipfile.BadZipFile, ValueError, etree.XMLSyntaxError) as exc:
                    failures.append(f"{url}: {exc}")
            if data is None:
                res.errors.append("、".join(failures))
                continue
            if failures:
                res.notes.append(f"{level} 改用官方 XML 備援（{failures[0]}）")
            laws = data["Laws"]
            update_dates[level] = data.get("UpdateDate")
            for raw in laws:
                nm = name_key(raw.get("LawName"))
                if nm in want and nm not in found:
                    rec = normalize_law(raw, "法律" if level == "law" else "命令")
                    if want[nm].get("pcode") and rec["id"] != want[nm]["pcode"]:
                        continue
                    rec["topics"] = want[nm].get("topics", [])
                    rec["core"] = bool(want[nm].get("core"))
                    rec["source"] = {"source_id": self.source_id, "url": url, "dataset_update": data.get("UpdateDate"),
                                     "fetched_at": now_iso()}
                    res.records.append(rec)
                    found.add(nm)
        missing = []
        for key in sorted(set(want) - found):
            target = want[key]
            if target.get("watch") and not res.errors:
                res.notes.append(f"本次資料集未列《{target['name']}》，另查 {target['watch']} 及農業部公告")
            else:
                missing.append(target["name"])
        if missing:
            reason = "資料集未完整取得，以下法規待核對" if res.errors else "本次資料集未比對到以下名稱，請核對官方資料"
            res.notes.append(reason + "：" + "、".join(missing))
        res.notes.append(f"資料集更新日期：{update_dates}")
        res.requests = self.client.requests_made
        if res.errors:
            res.complete = False
            res.status = "partial" if res.records else "failed"
        return res
