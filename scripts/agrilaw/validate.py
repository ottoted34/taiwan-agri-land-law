"""Record validation. Invalid records are rejected and logged, never published."""
from __future__ import annotations

import re
from datetime import date

ISO = re.compile(r"^\d{4}-\d{2}(-\d{2})?$")


def _calendar_date(value: str) -> bool:
    if not ISO.fullmatch(value):
        return False
    try:
        date.fromisoformat(value if len(value) == 10 else value + "-01")
    except ValueError:
        return False
    return True


def validate_interpretation(r: dict) -> list[str]:
    errs = []
    if not (r.get("docno") or "").strip() and not r.get("subject"):
        errs.append("發文字號與主旨皆缺漏")
    date_optional = (r.get("source") or {}).get("source_id") == "rmis-lawexp"
    if not r.get("date"):
        if not date_optional:
            errs.append(f"發文日期無法辨識：{r.get('date_text')}")
    elif not _calendar_date(r["date"]):
        errs.append(f"發文日期格式錯誤：{r.get('date')}")
    elif not ("1945-01-01" <= r["date"] <= "2100-01-01"):
        errs.append("發文日期超出合理範圍")
    if not r.get("subject") and not r.get("content"):
        errs.append("主旨與內容皆為空")
    if not (r.get("source") or {}).get("url"):
        errs.append("缺少官方來源網址")
    if re.search(r"<\s*(html|script|body)", (r.get("content") or "")[:2000], re.I):
        errs.append("內容含 HTML 原始碼，疑似錯誤頁")
    return errs


def validate_law(r: dict) -> list[str]:
    errs = []
    if not r.get("name"):
        errs.append("法規名稱缺漏")
    if not r.get("articles"):
        errs.append("無任何條文")
    if r.get("modified_date") and not _calendar_date(r["modified_date"]):
        errs.append("修正日期格式錯誤")
    articles = r.get("articles") or []
    keys = [a.get("key") or "" for a in articles]
    if any(not key.strip() for key in keys):
        errs.append("缺少條號")
    if any(not (a.get("text") or "").strip() for a in articles):
        errs.append("條文內容空白")
    # 主條號與要點分開檢查。增訂的之條不影響主條號連續性。
    for prefix in ("", "P"):
        numbers = sorted(int(key[len(prefix):]) for key in keys if re.fullmatch(prefix + "[0-9]+", key))
        for expected, number in enumerate(numbers, 1):
            if expected != number:
                errs.append(f"條號不連續，請核對 {prefix}{expected}")
                break
    if len(keys) != len(set(keys)):
        errs.append("條號重複")
    if not (r.get("source") or {}).get("url"):
        errs.append("缺少官方來源網址")
    return errs


def validate_technical(r: dict) -> list[str]:
    errs = []
    if not r.get("title"):
        errs.append("標題缺漏")
    if r.get("date") and not _calendar_date(r["date"]):
        errs.append("日期格式錯誤")
    if r.get("url") and not str(r["url"]).startswith(("http://", "https://")):
        errs.append("連結不是網址")
    return errs


VALIDATORS = {"interpretation": validate_interpretation, "law": validate_law, "technical": validate_technical}
