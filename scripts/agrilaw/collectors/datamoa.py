"""農業資料開放平臺 (data.moa.gov.tw) — 政府資料開放授權; JSON via DataFileService.
Used for publication catalogues of the research institutes / district agricultural
research & extension stations. We store bibliographic metadata + official links only;
PDF full text is NOT mirrored (publication copyright is not covered by the open-data licence)."""
from __future__ import annotations

import json
import re

from urllib.parse import parse_qs, urlsplit

from ..http import SourceError, SourceUnavailable
from ..util import clean, load_yaml, nfkc, now_iso, sha256
from ..paths import CONFIG
from .base import CollectResult, Collector

SVC = "https://data.moa.gov.tw/Service/OpenData/DataFileService.aspx?UnitId={}"

# field aliases across datasets
TITLE = ["題目", "標題", "書名", "篇名", "內容", "問題", "主題", "名稱", "Title"]
DATE = ["出版日期年月", "出刊時間", "出版日期", "發布日期", "公告日期", "出版年月", "資料日期", "日期"]
LINK = ["連結位址1PDF", "檔案連結", "下載連結", "刊物網址", "詳細網址", "連結", "網址", "連結位址", "URL", "PDF連結"]
ABSTRACT = ["解答", "摘要", "說明"]
PERSONAL_FIELDS = {"姓名", "電子信箱", "聯絡電話", "聮絡電話", "手機", "地址", "身分證"}
MOBILE = re.compile(r"(?<!\d)(?<!第)(?<!第 )09\d{2}[-－– ]?\d{3}[-－– ]?\d{3}(?!\d)")
CONTACT = re.compile(r"(?<!\d)(?<!第)[(（]?0[2-8]\d{0,2}[)）]?[-－– ]?\d{3,4}[-－– ]?\d{3,4}(?!\d)|[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
PERSON = re.compile(r"先生|小姐|女士|太太|班長|農友|農民|老闆|主席|顧問|經理|君")


def has_personal_contact(row: dict) -> bool:
    """問答內容常附農友手機。有手機，或電話、信箱前後緊接個人稱謂者，整筆不收錄。機關總機不受影響。"""
    text = " ".join(re.sub(r"https?://\S+", " ", nfkc(str(v))) for v in row.values() if v not in (None, ""))
    if MOBILE.search(text):
        return True
    return any(PERSON.search(text[max(0, m.start() - 22):m.end() + 8]) for m in CONTACT.finditer(text))


AUTHOR = ["作者", "撰稿人"]
ISSUE = ["編號", "期別", "期數", "卷期"]


def _first(rec: dict, keys: list[str]):
    for k in keys:
        if k in rec and rec[k] not in (None, ""):
            return rec[k]
    return None


def _ym(s) -> str | None:
    """'11508' (ROC yyy mm) / '202606' / '2026-06' / '105年6月' / '2017-11-01' -> ISO (year-month or date)."""
    if s is None:
        return None
    m = re.match(r"\s*(\d{2,3})\s*年\s*(\d{1,2})\s*月", str(s))
    if m and 1 <= int(m.group(2)) <= 12:
        return f"{int(m.group(1)) + 1911}-{int(m.group(2)):02d}"
    m = re.match(r"\s*((?:19|20)\d{2})[-/](\d{1,2})(?:[-/](\d{1,2}))?", str(s))
    if m:
        return f"{m.group(1)}-{int(m.group(2)):02d}" + (f"-{int(m.group(3)):02d}" if m.group(3) else "")
    t = re.sub(r"\D", "", str(s))
    if len(t) == 6 and t.startswith(("19", "20")):
        return f"{t[:4]}-{t[4:6]}"
    if len(t) in (4, 5):
        y, m = int(t[:-2]), int(t[-2:])
        if 1 <= m <= 12:
            return f"{y + 1911}-{m:02d}"
    if len(t) == 8 and t.startswith(("19", "20")):
        return f"{t[:4]}-{t[4:6]}-{t[6:]}"
    return None


LIST_API = "https://data.moa.gov.tw/api/open_list.ashx"
PUB_TITLE = re.compile(r"專刊|彙報|專訊|月刊|季刊|期刊|出版|叢書|專輯|手冊|技術|農情|研究|成果|問答")
EXCLUDE_TITLE = re.compile(r"技術移轉|技術轉移|技轉|商標|品種權|品種研發成果|專利|授權|徵才|採購|預算|決算|名冊|通訊錄|聯絡")


def discover(client, agencies: dict) -> tuple[list[dict], list[str]]:
    """Find publication datasets of research institutes / stations in the MOA open-data catalogue."""
    found, notes, seen = [], [], set()
    names = {a["id"]: a for a in agencies.values() if a.get("priority", 3) <= 2}
    for aid, a in names.items():
        kw = a.get("short") or a["name"]
        for page in range(1, 4):
            try:
                r = client.request_once(LIST_API, data={"Page": page, "Limit": 50, "Keyword": kw, "Ord": 1,
                                                  "Sel_Catalog": "", "Sel_Organ": "", "Sel_Format": ""}, timeout=60)
                payload = r.json()
            except Exception as e:  # noqa: BLE001
                notes.append(f"目錄查詢失敗 {kw}: {type(e).__name__}")
                break
            data = payload.get("Data") or []
            for it in data:
                title, organ = nfkc(it.get("Title")), nfkc(it.get("Organ"))
                short = a.get("short") or ""
                if it["ID"] in seen or not (short and (short in title or short in organ or short[:2] in organ)):
                    continue
                if PUB_TITLE.search(title) and not EXCLUDE_TITLE.search(title):
                    seen.add(it["ID"])
                    found.append({"unit_id": it["ID"], "title": title, "organ": organ, "agency_id": aid,
                                  "series": re.sub(r"^(.*?(改良場|試驗所|繁殖場|中心))", "", title) or title})
            if page >= int(payload.get("Total_pages") or 1):
                break
    return found, notes


DIRECTORY = "https://data.gov.tw/api/v2/rest/dataset/{}"


def verify_directory(client, datasets, ids):
    """Check official metadata independently. Never import it as publication rows."""
    verified = []
    for ds in datasets:
        unit = ds["unit_id"]
        dataset_id = ids.get(unit)
        if not dataset_id:
            raise ValueError(f"{unit} 未設定政府目錄代碼")
        url = DIRECTORY.format(dataset_id)
        obj = json.loads(client.get(url, timeout=30).content)["result"]
        if obj["datasetId"] != dataset_id or nfkc(obj["title"]) != nfkc(ds["title"]):
            raise ValueError(f"{unit} 目錄名稱或代碼不符")
        for item in obj["distribution"]:
            link = urlsplit(item["resourceDownloadUrl"])
            if (item["resourceFormat"].upper() == "JSON"
                    and link._replace(query="", fragment="").geturl() == SVC.split("?")[0]
                    and parse_qs(link.query).get("UnitId") == [unit]):
                verified.append({"unit_id": unit, "title": ds["title"], "url": url,
                                 "metadata_modified": obj.get("modifiedDate")})
                break
        else:
            raise ValueError(f"{unit} 目錄下載網址不符")
    return verified


class DataMoaPublications(Collector):
    source_id = "datamoa-publications"
    kind = "technical"

    def collect(self, mode: str) -> CollectResult:
        from ..agencies import registry
        from ..paths import META
        from ..util import read_json
        res = CollectResult(self.source_id, self.kind)
        res.extra = {}  # type: ignore[attr-defined]
        config = load_yaml(CONFIG / "sources" / "technical_datasets.yaml")
        static = config["datasets"]
        cat_path = META / "datamoa-catalog.json"
        catalog = read_json(cat_path, None)
        if mode in ("monthly", "full") or catalog is None:
            disc, notes = discover(self.client, registry()["agencies"])
            res.notes.extend(notes)
            if disc:
                catalog = {"discovered_at": now_iso(), "datasets": disc}
                res.extra["catalog"] = catalog
            elif catalog is None:
                catalog = {"datasets": []}
        by_id = {d["unit_id"]: d for d in (catalog or {}).get("datasets", [])}
        for d in static:
            by_id[d["unit_id"]] = {**by_id.get(d["unit_id"], {}), **d}
        excluded = {str(x) for x in config.get("exclude", [])}
        sets = [d for k, d in by_id.items() if k not in excluded]
        res.notes.append(f"出版品資料集 {len(sets)} 個")
        unavailable = 0
        for ds in sets:
            url = SVC.format(ds["unit_id"])
            try:
                r = self.client.get(url, timeout=90)
                data = json.loads(r.content.decode("utf-8-sig"))
            except (SourceError, ValueError) as e:
                if isinstance(e, SourceUnavailable) and "HTTP 4" not in str(e):
                    unavailable += 1
                res.errors.append(f"{ds['unit_id']} {ds['title']}: {e}")
                continue
            if not isinstance(data, list) or not data or not all(isinstance(row, dict) for row in data):
                res.errors.append(f"{ds['unit_id']}: 非預期格式")
                continue
            if any(PERSONAL_FIELDS & set(row) for row in data[:20] if isinstance(row, dict)):
                res.notes.append(f"{ds['title']}（{ds['unit_id']}）含個人聯絡資料欄位，依個資原則不收錄")
                res.extra.setdefault("complete_units", []).append(ds["unit_id"])
                continue
            n = skipped = 0
            for row in data:
                if has_personal_contact(row):
                    skipped += 1
                    continue
                title = clean(str(_first(row, TITLE) or ""))
                issue = nfkc(str(_first(row, ISSUE) or ""))
                link = _first(row, LINK)
                if not title:
                    title = f"{ds['series']} {issue}".strip()
                if not title:
                    continue
                key = sha256(sorted((k, str(v)) for k, v in row.items() if v not in (None, "")))[:16]
                ab = _first(row, ABSTRACT)
                res.records.append({
                    "source_key": f"datamoa:{ds['unit_id']}:{key}",
                    "title": title,
                    "series": ds["series"],
                    "issue": issue,
                    "agency_id": ds["agency_id"],
                    "authors": clean(str(_first(row, AUTHOR) or "")),
                    "date": _ym(_first(row, DATE)),
                    "abstract": clean(str(ab))[:600] if ab else None,
                    "url": link,
                    "isbn": row.get("ISBN"),
                    "gpn": row.get("政府出版品編號GPN"),
                    "pages": row.get("頁數"),
                    "doc_class": "technical",
                    "license": "政府資料開放授權條款（書目資料）；出版品全文著作權依原發布機關",
                    "dataset": {"unit_id": ds["unit_id"], "title": ds["title"], "url": url},
                    "source": {"source_id": self.source_id, "url": url, "fetched_at": now_iso()},
                    "raw": {k: v for k, v in row.items() if v not in (None, "")},
                })
                n += 1
            res.notes.append(f"{ds['title']}：{n} 筆" + (f"（另 {skipped} 筆含個人聯絡方式，不收錄）" if skipped else ""))
            res.extra.setdefault("complete_units", []).append(ds["unit_id"])  # type: ignore[attr-defined]
        if mode == "technical" and sets and unavailable == len(sets):
            try:
                res.extra["directory"] = verify_directory(self.client, sets, config["directory_ids"])
            except (SourceError, ValueError, KeyError, TypeError, AttributeError) as exc:
                res.errors.insert(0, f"政府目錄核對失敗 {exc}")
        res.requests = self.client.requests_made
        if res.errors:
            res.complete = False
            res.status = "partial" if res.records else "failed"
        return res
