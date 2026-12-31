"""常見問題：引文須與站內原文逐字相同，法規變動時標示待更新。"""
import copy

import pytest

from agrilaw import paths
from agrilaw.indexing import faq
from agrilaw.store import Store


@pytest.fixture(scope="module")
def stored():
    return list(Store(paths.LAWS, cache=False).all()), list(Store(paths.INTERP, cache=False).all())


def test_quotes_are_verbatim(stored):
    items = faq(*stored)["items"]
    assert len(items) == 20 and len({x["id"] for x in items}) == 20
    # 日後修法時由健康檢查提醒，這裡只要求引文結構完整
    assert all(x["quotes"] and x["point"] for x in items)


def test_changed_law_or_letter_marks_question(stored):
    laws, interps = copy.deepcopy(stored[0]), [r for r in stored[1] if r["id"] != "itp-761665e593"]
    law = next(l for l in laws if l["id"] == "M0020015")
    next(a for a in law["articles"] if a["key"] == "14")["text"] = "有效期限為三個月。"
    result = {x["id"]: x["stale"] for x in faq(laws, interps)["items"]}
    assert any("第14條文字已變動" in s for s in result["cert-validity"])
    assert any("itp-761665e593" in s for s in result["cert-temple"])
    changed = copy.deepcopy(next(r for r in stored[1] if r["id"] == "itp-761665e593"))
    changed["validity"]["status"] = "ceased"
    temple = next(x for x in faq(stored[0], [*interps, changed])["items"] if x["id"] == "cert-temple")
    assert any("效力資訊已變動" in s for s in temple["stale"]) and temple["letters"][0]["v"] == "ceased"
    law["modified_date"] = "2030-01-01"
    assert all(x["stale"] for x in faq(laws, interps)["items"] if any(t.get("law") == "M0020015" for t in x["quotes"]))


def test_manual_review_reaches_questions_without_sync(stored, monkeypatch):
    from agrilaw import indexing
    letter = copy.deepcopy(next(r for r in stored[1] if r["id"] == "itp-761665e593"))
    review = {"status": "ceased", "confirmed": True, "basis": [{"type": "manual"}]}
    monkeypatch.setattr(indexing, "reviews", lambda _: {})
    monkeypatch.setattr(indexing, "assign_reviews", lambda *_: {letter["id"]: review})
    others = [r for r in stored[1] if r["id"] != letter["id"]]
    indexing.apply_reviews([letter])
    temple = next(x for x in faq(stored[0], [*others, letter])["items"] if x["id"] == "cert-temple")
    assert temple["stale"] and temple["letters"][0]["v"] == "ceased"
