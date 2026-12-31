"""最近更新：只列近一年、以官方日期排序，不列課程摘錄與無日期函釋。"""
from agrilaw.indexing import amendment_pair, updates


def letter(i, day, **kw):
    return {"id": i, "date": day, "docno": i, "subject": i, "flags": [], "validity": {"status": "ceased"}, "first_seen": "2026-12-01T08:00:00+08:00", **kw}


def test_window_order_and_exclusions():
    laws = [
        {"id": "L1", "name": "甲法", "modified_date": "2026-11-20", "histories": [{"date": "1990-01-01", "text": "舊"}, {"date": "2026-02-01", "text": "一修"}, {"date": "2026-11-20", "text": "二修"}]},
        {"id": "L2", "name": "乙要點", "modified_date": "2026-03-01", "histories": [], "county": "臺南市"},
        {"id": "L3", "name": "丙法", "modified_date": "2020-01-01", "histories": [{"date": "2020-01-01", "text": "舊"}]},
    ]
    interps = [letter("a", "2026-11-20"), letter("b", "2025-12-30"), letter("c", None), letter("d", "2026-05-01", flags=["course_summary"]), letter("e", "2027-01-05")]
    data = updates(laws, interps, {"L1": {"a": "x"}}, "2026-12-31")
    assert [(r["id"], r["d"]) for r in data["rows"]] == [("L1", "2026-11-20"), ("a", "2026-11-20"), ("L2", "2026-03-01"), ("L1", "2026-02-01")]
    # 只有最新一次修正可直接比對
    assert [r["cmp"] for r in data["rows"] if r["id"] == "L1"] == [{"a": "x"}, None]
    assert data["rows"][1]["v"] == "ceased" and data["rows"][2]["cty"] == "臺南市"
    # 二月二十九日往前一年仍可比較
    assert updates([], [letter("x", "2027-03-01")], today="2028-02-29")["rows"]


def test_pair_skips_recaptures_and_reports_gap():
    def v(i, day, full=True):
        return {"id": i, "date": day, "full": full}
    law = {"modified_date": "2025-12-31", "histories": [
        {"date": "2017-06-28", "text": "修正發布第 1 條"}, {"date": "2023-02-20", "text": "修正發布第 2 條"}, {"date": "2025-12-31", "text": "修正發布第 3 條"}]}
    versions = [v("old", "2017-06-28"), v("note", "2023-02-20", False), v("c1", "2025-12-31"), v("c2", "2025-12-31")]
    assert amendment_pair(law, versions) == {"a": "old", "b": "c2", "d": "2017-06-28", "gap": True}
    law["histories"][1]["text"] = "行政院公告管轄機關變更"
    assert amendment_pair(law, versions)["gap"] is False
    assert amendment_pair(law, versions[2:]) is None
