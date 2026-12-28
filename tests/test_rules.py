from agrilaw.agencies import resolve
from agrilaw.relations import extract_refs
from agrilaw.validity import cessation_signals, history_articles


def test_history_articles():
    assert history_articles("修正發布第 6、23、27～30、32、33 條條文") == {"6", "23", "27", "28", "29", "30", "32", "33"}
    assert history_articles("修正發布全文 37 條；並自發布日施行") == "ALL"
    assert history_articles("增訂第 29-1 條條文") == {"29-1"}
    assert history_articles("公告第 9 條所列屬「行政院農業委員會」之權責事項，自一百十二年八月一日起改由「農業部」管轄") == set()


def test_extract_refs():
    names = {"申請農業用地作農業設施容許使用審查辦法": "M0020022", "農業發展條例": "M0020001"}
    refs = extract_refs("依「申請農業用地作農業設施容許使用審查辦法」第26條規定…復依農業發展條例第八條之一", names)
    got = {(r["law_id"], r["article"]) for r in refs}
    assert got == {("M0020022", "26"), ("M0020001", "8-1")}


def test_cessation_signal_requires_explicit_wording():
    rec = {"docno": "農保規字第1150000001號", "subject": "停止適用",
           "content": "本部前於110年1月1日農企字第1100000001號函，自即日起停止適用。另依農企字第1090000001號函說明辦理。",
           "category": "解釋函"}
    sig = cessation_signals(rec)
    assert {s["target"] for s in sig if s["kind"] == "cease"} == {"農企字第1100000001號"}


def test_historical_agency():
    r = resolve("行政院農業委員會", "2015-01-01")
    assert r["is_historical"] and r["agency_id"] == "moa"
    r = resolve("行政院農業委員會水土保持局", "2015-01-01")
    assert r["historical_name"] == "行政院農業委員會水土保持局" and r["agency_id"] == "ardswc"
    r = resolve("農業部農村發展及水土保持署", "2026-01-01")
    assert not r["is_historical"] and r["agency_id"] == "ardswc"


def test_afa_doc_prefix_inferred_when_issuer_missing():
    from agrilaw.agencies import resolve
    r = resolve("", "2025-07-23", "農糧資字第1141149457號")
    assert r["agency_id"] == "afa" and not r["is_historical"] and r["agency_inferred"]
    r = resolve("", "2015-01-01", "農糧企字第1040000001號")
    assert r["agency_id"] == "afa" and r["is_historical"] and "農糧署" in r["historical_name"]
    assert resolve("", "2016-11-14", "農授糧字第1051061342號")["agency_id"] != "afa"  # 授權函仍屬農委會／農業部名義


def test_fee_scope():
    from agrilaw.scope import excluded

    assert excluded("law", {"name": "農業用地變更回饋金撥繳及分配利用辦法"})
    assert not excluded("law", {"name": "農業發展條例", "articles": [{"text": "回饋金"}]})
    assert excluded("interpretation", {"subject": "變更使用", "content": "免繳回 饋\n金"})
    assert excluded("relation", {"title": "農地變更回饋金"})
    assert excluded("interpretation", {"excerpt": "回餽金疑義"})
    assert not excluded("interpretation", {"subject": "農地變更使用"})


def test_extract_refs_chained_and_tai():
    names = {"申請農業用地作農業設施容許使用審查辦法": "M0020022", "農業發展條例": "M0020001", "臺中市申請農業用地整地審查作業要點": "TC-01"}
    refs = extract_refs("依農業發展條例第8條之1、第18條及第37條，並參照台中市申請農業用地整地審查作業要點第3條、第5-1條", names)
    got = {(r["law_id"], r["article"]) for r in refs}
    assert got == {("M0020001", "8-1"), ("M0020001", "18"), ("M0020001", "37"), ("TC-01", "3"), ("TC-01", "5-1")}


def test_http_retry_after_and_store_cache(tmp_path):
    from agrilaw.http import _parse_retry_after
    from agrilaw.store import Store

    assert _parse_retry_after("12") == 12.0
    assert _parse_retry_after("999") == 60.0
    assert _parse_retry_after(None) is None

    st = Store(tmp_path, cache=True)
    st.put({"id": "a", "v": 1})
    assert st.get("a")["v"] == 1
    assert [r["id"] for r in st.all()] == ["a"]
    st.delete("a")
    assert st.get("a") is None
    assert list(st.all()) == []


def test_article_chain_after_short_name():
    names = {"農業發展條例": "ag", "土地稅法": "tax"}
    for note in ("（以下簡稱本條例）", "(下稱農發條例)"):
        refs = extract_refs(f"農業發展條例{note}第八條之一、第十八條及土地稅法第29-1條", names)
        assert [(r["law_id"], r["article"]) for r in refs] == [("ag", "8-1"), ("ag", "18"), ("tax", "29-1")]
    assert extract_refs("農業發展條例（另查土地稅法）第5條", names)[0]["article"] is None


def test_cached_records_isolate_unsaved_edits(tmp_path):
    from agrilaw.store import Store
    st = Store(tmp_path, cache=True)
    item = {"id": "a", "sources": [{"url": "saved"}]}
    st.put(item)
    item["sources"][0]["url"] = "draft"
    list(st.all())[0]["sources"].clear()
    assert st.get("a") == Store(tmp_path, cache=False).get("a")
    st.put({"id": "b"})
    st.delete("a")
    assert st.ids() == ["b"]


def test_shared_article_suffix_and_cross_law_boundaries():
    names = {"農業發展條例": "ag", "土地稅法": "tax"}
    refs = extract_refs("農業發展條例第八、十八及三十七條之一、土地稅法第２９之１、３０條第2項", names)
    assert [(r["law_id"], r["article"]) for r in refs] == [
        ("ag", "8"), ("ag", "18"), ("ag", "37-1"), ("tax", "29-1"), ("tax", "30")]


def test_ambiguous_old_names_do_not_override_current_laws():
    from agrilaw.relations import law_name_map
    laws = [dict(name="農業發展條例", id="ag", former_names=["台灣舊法", "農發條例", "原法"]),
            dict(name="農發條例", id="other", former_names=["臺灣舊法"])]
    for order in (laws, laws[::-1]):
        names = law_name_map(order)
        assert not extract_refs("臺灣舊法第5條", names)
        assert names["農發條例"] == "other" and names["原法"] == "ag"


def test_cessation_ignores_negative_question_and_unrelated_letter():
    rec = dict(docno="農保規字第1150000001號", category="解釋函", subject="")
    for phrase in ("尚未停止適用", "是否已停止適用？", "不宜停止適用", "擬予停止適用", "並非不再適用"):
        assert not cessation_signals(dict(rec, content="農企字第1100000001號函" + phrase))
    rec["content"] = "農企字第1100000001號函停止適用，另依農企字第1090000001號函辦理。"
    assert [s["target"] for s in cessation_signals(rec)] == ["農企字第1100000001號"]
    assert not cessation_signals(dict(rec, flags_in=["course_summary"]))
