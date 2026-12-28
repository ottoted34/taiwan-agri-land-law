import io
import json
import re
from collections import Counter
from zipfile import ZipFile

import pytest

from agrilaw import paths
from agrilaw.collectors.base import CollectResult
from agrilaw.collectors.moj_law import ENDPOINTS, MojLawCollector
from agrilaw.indexing import build
from agrilaw.relations import extract_refs, law_name_map
from agrilaw.sync import Run
from agrilaw.util import read_json, write_json
from fakeclient import FakeClient, moj_zip

POWER = "農業動力用電範圍標準"
OLD = "農業動力用電範圍及標準"
URBAN = "都市計畫法臺灣省施行細則"


@pytest.mark.parametrize("fmt", ["json", "xml"])
def test_pinned_orders_and_dated_name(fmt):
    rows = [(POWER, "M0000000"), (OLD, "M0030068"), (POWER, "M0030068"),
            (URBAN + "（89.12.29 訂定）", "D0000000"), (URBAN + "（89.12.29訂定）", "D0070012")]
    rows += [("其他", "X0000000")] * 100
    data = io.BytesIO()
    with ZipFile(data, "w") as z:
        base = "https://law.moj.gov.tw/LawClass/LawAll.aspx?PCode="
        if fmt == "json":
            z.writestr("ChOrder.json", json.dumps({"Laws": [dict(LawName=n, LawURL=base+p) for n,p in rows]}))
        else:
            entries = "".join(f"<Law><LawName>{n}</LawName><LawURL>{base+p}</LawURL>"
                              "<LawArticles><Article><ArticleNo>第 1 條</ArticleNo>"
                              "<ArticleConctent>測試</ArticleConctent></Article></LawArticles></Law>" for n,p in rows)
            z.writestr("ChOrder.xml", f'<Laws UpdateDate="2026/12/27">{entries}</Laws>')
    client = FakeClient({re.escape(ENDPOINTS["law"]): moj_zip("law"),
                         re.escape(ENDPOINTS["order"].replace("json", fmt)): data.getvalue()})
    result = MojLawCollector({}, client).collect("daily")
    orders = [r for r in result.records if r["level"] == "命令"]
    assert [r["id"] for r in orders] == ["M0030068", "D0070012"]
    assert any("RMIS-2004" in n for n in result.notes)
    assert all(POWER not in n and URBAN not in n for n in result.notes)
    assert extract_refs(URBAN + "第29條", law_name_map(orders))[0]["law_id"] == "D0070012"


def test_renamed_power_order_migrates_once(data_dir):
    run = Run("daily")
    old = dict(id="RMIS-2007", name=OLD, primary_source="rmis-laws", modified_date="2020-12-15",
               rmis={"rmis_law_id": 2007, "lawexp_url": "https://rmis.ardswc.gov.tw/Web/LawExp.aspx?id=2007"})
    run.laws.put(old)
    assert law_name_map([old])[POWER] == old["id"]
    write_json(paths.LAWS / "versions/RMIS-2007/v.json",
               dict(law_id=old["id"], version_id="v", kind="official_history", modified_date="2000-06-28"))
    write_json(paths.RELATIONS / "official.json", {"relations": [{"law_id": old["id"]}]})
    current = dict(id="M0030068", name=POWER, modified_date="2020-12-15", level="命令", status="current",
                   histories=[], attachments=[], articles=[dict(key="1", text="測試")],
                   source={"url": ENDPOINTS["order"], "source_id": "moj-law-api"})
    stale = CollectResult("moj-law-api", "law", records=[dict(current, modified_date="2020-08-19")])
    run.apply_laws_moj(stale, Counter())
    assert not stale.complete and run.laws.get(old["id"]) == old
    for _ in range(2):
        run.apply_laws_moj(CollectResult("moj-law-api", "law", records=[current.copy()]), Counter())
        legacy = dict(current, name=OLD, rmis_law_id=2007, lawexp_url=old["rmis"]["lawexp_url"],
                      source=dict(fetched_at="2026-12-27", url="https://rmis.ardswc.gov.tw/Web/LawDetail.aspx?id=2007"))
        run.apply_laws_rmis(CollectResult("rmis-laws", "law", records=[legacy]), Counter())
        assert run.laws.ids() == ["M0030068"]
        assert law_name_map(list(run.laws.all()))[OLD] == "M0030068"
        assert run.laws.get("M0030068")["cross_check"]["text_differs"] == []
    assert read_json(paths.RELATIONS / "official.json")["relations"][0]["law_id"] == "M0030068"
    build()
    assert read_json(paths.WEB_DATA / "manifest.json")["law_redirects"] == {"RMIS-2007": "M0030068"}
    assert read_json(paths.WEB_DATA / "versions/M0030068/v.json")["law_id"] == "M0030068"


@pytest.mark.parametrize("keys", [["1", "3"], ["1", "2"], ["1", "2", "3", "4"]])
def test_partial_law_cannot_replace_provisional_id(data_dir, keys):
    run = Run("daily")
    def articles(numbers):
        return [dict(key=k, text="（刪除）") for k in numbers]
    old = dict(id="RMIS-2007", name=OLD, primary_source="rmis-laws", modified_date="2020-12-15",
               articles=articles("12345"))
    run.laws.put(old)
    raw = dict(id="M0030068", name=POWER, modified_date=old["modified_date"], articles=articles(keys),
               source={"url": ENDPOINTS["order"]})
    res = CollectResult("moj-law-api", "law", records=[raw])
    run.apply_laws_moj(res, Counter())
    assert not res.complete and res.status == "partial" and res.errors
    assert run.laws.ids() == [old["id"]] and run.laws.get(old["id"]) == old


def test_article_gaps_and_blank_text():
    from agrilaw.validate import validate_law
    def check(keys):
        return validate_law(dict(name=POWER, source={"url": ENDPOINTS["order"]},
                                 articles=[dict(key=k, text=t) for k, t in keys]))
    assert not check([("1", "（刪除）"), ("1-2", "增訂"), ("2", "原文")])
    assert check([("P1", "原文"), ("P3", "原文")])
    assert check([("1", "  ")])
