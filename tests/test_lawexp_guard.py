from collections import Counter

from agrilaw import paths
from agrilaw.collectors.base import CollectResult
from agrilaw.collectors.rmis import RmisLawExp
from agrilaw.sync import Run
from agrilaw.util import read_json, write_json
from fakeclient import FakeClient


def test_unrecognized_page_is_incomplete():
    url = "https://example.org/law"
    client = FakeClient({url: "<html>網站維護中</html>"})
    res = RmisLawExp({"_laws": [{"law_id": "A", "lawexp_url": url}]}, client).collect("weekly")
    assert res.status == "failed" and not res.complete and "A" in res.errors[0]


def test_partial_replacement_and_repeat(data_dir):
    job = Run("weekly")
    target = paths.RELATIONS / "official.json"
    def old(law, n):
        return dict(law_id=law, interp_id=str(n), article=None, kind="official", evidence="old")
    retained = [old("A", 1)] + [old("B", i) for i in range(10)]
    write_json(target, {"relations": retained + [old("C", 0)]})
    rows = []
    for i in range(12):
        no = f"農企字第11000000{i:02d}號"
        job.interps.put(dict(id=str(i), docno=no, subject="測試"))
        rows.append(dict(docno=no, title="測試", law_id="C", evidence_url="new"))
    rows += [dict(r, law_id="B") for r in rows[:5]]
    def apply():
        res = CollectResult("rmis-lawexp", "relation", records=rows)
        stats = Counter()
        job.apply_lawexp(res, stats)
        assert res.status == "partial" and not res.complete
        return stats
    assert apply()["status_changed"] > 0
    result = read_json(target)
    assert [r for r in result["relations"] if r["law_id"] != "C"] == retained
    assert len(result["relations"]) == len(retained) + 12
    assert apply()["status_changed"] == 0
    assert read_json(target) == result


def test_fields_are_matched_by_index():
    from agrilaw.collectors.rmis import parse_law_exp
    html = """<span id="ucLawExpOut1_lblLawName">測試</span>
    <span id="dl4_lbl_exp_wprd_1">甲</span><span id="dl4_lbl_exp_wprd_10">乙</span>
    <span id="dl4_lbl_exp_title_10">乙案</span><span id="dl4_lbl_exp_title_1">甲案</span>"""
    assert [item["title"] for item in parse_law_exp(html)["items"]] == ["甲案", "乙案"]
    assert parse_law_exp(html.replace("wprd_1", "unknown_1")) is None
