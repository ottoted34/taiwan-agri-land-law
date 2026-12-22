"""網站收錄範圍。一般法規保留完整條文，函釋連同關聯來源一起篩選。"""
import re

from .util import nfkc


def has_fee(text: str | None) -> bool:
    return bool(re.search(r"回[饋餽馈]金", re.sub(r"\s+", "", nfkc(text))))


def excluded(kind: str, record: dict) -> bool:
    if kind == "law":
        return has_fee(record.get("name"))
    if kind in ("interpretation", "relation"):
        return any(has_fee(record.get(k)) for k in ("subject", "title", "category", "content", "excerpt"))
    return False
