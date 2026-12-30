import pytest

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


def _targets(content, docno="農企字第1150000001號"):
    return [s["target"] for s in cessation_signals(dict(docno=docno, category="解釋函", subject="", content=content))
            if s["kind"] == "cease"]


@pytest.mark.parametrize("text, expected", [
    # 宣告停止的公文不是停止對象
    ("本部以105年4月27日台內營字第1050804906號令停止適用旨揭103年4月29日台內營字第1030804511號函", ["台內營字第1030804511號"]),
    ("是以97年8月4日農授水保字第0971843810號函頒行並同時停止適用93年6月21日農授水保字第0931811448號函時", ["農授水保字第0931811448號"]),
    ("爰本會於100年6月16日以農授水保字第1001866169號函停止適用", []),
    ("本會爰於100年6月16日農授水保字第1001866169號函停止適用得依政府公權力作為前之面積申請之相關函釋", []),
    ("關於旨揭號令停止適用103年4月29日台內營字第1030804511號函理由，本部105年4月27日台內營字第10508049062號函（如附件一）另有明文", ["台內營字第1030804511號"]),
    ("本會104年5月13日農水保字第1030244431號函釋，均應適用第18條第4項之規定，並停止適用本會90年1月29日農企字第0900100446號函之解釋，爰本會93年10月27日上揭函尚無相違", ["農企字第0900100446號"]),
    ("該見解本會前以104年5月13日農水保字第1030244431號函致內政部有案，並提及本會90年1月29日農企字第900100446號函不再適用", ["農企字第900100446號"]),
    # 停止的是其他規定或未列文號的函釋
    ("查內政部92年10月17日台內營字第0920089474號函示，「臺灣省申請自用農舍補充注意事項」溯自88年7月1日起停止適用", []),
    ("農委會於103年2月14日農水保字第1031865030號令核釋有案，與前開意旨未符之相關函釋已停止適用", []),
    ("本會前以96年3月14日農授水保字第0961848173號函確定處理原則，旨揭各函敘及由共有人合意為之等節，與現行規定不符，應停止適用", []),
    # 個案不適用與通案停止不易由句型區分，保留供人工查核
    ("該筆土地既是同一所有權人之農業用地，自不再適用本會96年3月14日農授水保字第0961848173號函之處理原則", ["農授水保字第0961848173號"]),
    # 真正的停止對象必須保留
    ("本會91年4月17日農企字第0910010047號函、96年5月9日農企字第0960124685號函，以及與前開意旨未符之相關函釋，自即日停止適用", ["農企字第0910010047號", "農企字第0960124685號"]),
    ("至於本會94年8月9日農授水保字第0941817553號函復貴部，得依重測後面積申請乙節，查與規定不符，不再適用", ["農授水保字第0941817553號"]),
    ("本會前以90年1月2日農企字第0900100001號函示得免申請乙節，不再適用", ["農企字第0900100001號"]),
    ("事涉內政部103年4月29日台內營字第1030804511號函，查內政部業以105年4月27日台內營字第1050804906號令停止適用該函", ["台內營字第1030804511號"]),
    ("內政部97年7月31日內授中辦地字第09707238781號函說明四部分，經查內政部業以100年8月23日內授中辦地字第1000725328號令(說明二)停止適用", ["內授中辦地字第09707238781號"]),
    ("所提102年11月8日農企字第1020732757號函，亦由該會以108年函停止適用", ["農企字第1020732757號"]),
    # 排除條件不可漏掉真正的停止對象
    ("農企字第1100000001號函停止適用後改依本會111年1月1日農企字第1110000001號函辦理", ["農企字第1100000001號"]),
    ("本會前以110年1月1日農企字第1100000001號函致貴府之解釋，自即日起停止適用", ["農企字第1100000001號"]),
    ("本會前以110年1月1日農企字第1100000001號函致甲府、110年2月1日農企字第1100000002號函致乙府之解釋，均停止適用", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("本會91年4月17日農企字第0910010047號函、96年5月9日農企字第0960124685號函，以及其他與前開意旨未符之相關函釋，自即日停止適用", ["農企字第0910010047號", "農企字第0960124685號"]),
    ("本會110年1月1日農企字第1100000001號函有關作業要點之解釋，自即日停止適用", ["農企字第1100000001號"]),
    ("本會110年1月1日農企字第1100000001號函及舊審查要點，自即日停止適用", ["農企字第1100000001號"]),
    ("且以96年3月14日農授水保字第0961848173號函請縣市政府依原則辦理，本會95年11月17日農授水保第0950164806號函等有關計算方式不再適用", []),
    ("停止適用本會110年1月1日農企字第1100000001號函（如附件一）、110年2月1日農企字第1100000002號函", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("停止適用本會110年1月1日農企字第1100000001號函釋，以及110年2月1日農企字第1100000002號書函", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("停止適用本會110年1月1日農企字第1100000001號函暨其附件及110年2月1日農企字第1100000002號令", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("停止適用行政院農業委員會水土保持局110年1月1日農企字第1100000001號函", ["農企字第1100000001號"]),
    ("停止適用下列函釋：本會110年1月1日農企字第1100000001號函、110年2月1日農企字第1100000002號函", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("本會農企字第1100000001號函，自即日停止適用", ["農企字第1100000001號"]),
    # 清單寫法預設保留，遇明確轉折才停止
    ("停止適用本會110年1月1日農企字第1100000001號函及同年2月1日農企字第1100000002號函", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("停止適用本會同年2月1日農企字第1100000001號函", ["農企字第1100000001號"]),
    ("停止適用本會農企字第1100000001號（諒達）及第二點所列110年2月1日農企字第1100000002號函", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("停止適用本會110年1月1日農企字第1100000001號函，110年2月1日農企字第1100000002號函", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("停止適用本會110年1月1日農企字第1100000001號函說明二至說明四，及前行政院農業委員會中部辦公室110年2月1日農企字第1100000002號函", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("停止適用本會110年1月1日農企字第1100000001號函，並請依110年2月1日農企字第1100000002號函辦理", ["農企字第1100000001號"]),
    ("停止適用本會110年1月1日農企字第1100000001號函，本會110年2月1日農企字第1100000002號函另有說明", ["農企字第1100000001號"]),
    # 連續子句
    ("本會110年1月1日農企字第1100000001號函停止適用，110年2月1日農企字第1100000002號函亦停止適用", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("本會110年1月1日農企字第1100000001號函停止適用，本會110年2月1日農企字第1100000002號函不再適用", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("本會110年1月1日農企字第1100000001號函停止適用，並停止適用110年2月1日農企字第1100000002號函", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("本會110年1月1日農企字第1100000001號函與現行規定不符，內政部110年2月1日農企字第1100000002號函亦同，均停止適用", ["農企字第1100000001號", "農企字第1100000002號"]),
    # 排除字詞出現在停止對象的描述中，仍須保留
    ("停止適用本會依農業發展條例第8條所為110年1月1日農企字第1100000001號函", ["農企字第1100000001號"]),
    ("停止適用修法後作成之110年1月1日農企字第1100000001號函", ["農企字第1100000001號"]),
    ("本會110年1月1日農企字第1100000001號函停止適用依110年2月1日農企字第1100000002號函辦理", ["農企字第1100000001號"]),
    ("本會110年1月1日農企字第1100000001號函與現行規定不符，並停止適用110年2月1日農企字第1100000002號函", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("本會前以110年1月1日農企字第1100000001號函知縣府辦理，與110年2月1日農企字第1100000002號函意旨不符，停止適用", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("本會110年1月1日農企字第1100000001號函（即旨揭函），旨揭函自即日停止適用", ["農企字第1100000001號"]),
    ("因本案發現原函解釋有誤，嗣後所有案件一律不再適用本會110年1月1日農企字第1100000001號函", ["農企字第1100000001號"]),
    ("停止適用下列函釋，本會110年1月1日農企字第1100000001號函、本會110年2月1日農企字第1100000002號函", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("本會110年1月1日農企字第1100000001號函已無必要，並停止適用110年2月1日農企字第1100000002號函", ["農企字第1100000001號", "農企字第1100000002號"]),
    ("本會110年1月1日農企字第1100000001號函，與前開意旨未符之相關函釋，停止適用", ["農企字第1100000001號"]),
])
def test_cessation_separates_issuing_letter_from_target(text, expected):
    assert _targets(text + "。") == expected


def test_cessation_target_with_variant_prefix():
    from agrilaw.validity import match_cited
    a, b = {"id": "a", "docno": "農授水保字第0971843810號"}, {"id": "b", "docno": "農企字第0971843810號"}
    assert match_cited("農水保字第0971843810號", [a]) == [a]
    assert match_cited("農授水保字第0971843810號", [a]) == [a]
    assert not match_cited("農水保字第0971843810號", [b])                         # 不同單位
    assert not match_cited("農水保字第0971843810號", [a, dict(a, id="c", docno="水保字第0971843810號")])  # 無法唯一對應
    assert match_cited("農水保字第0971843810號", [a, dict(a, id="d", docno="農水保字第0971843810號")])[0]["id"] == "d"
    assert not match_cited("農字第9012345號", [dict(a, docno="農企字第9012345號")])  # 舊式短號不推定


@pytest.mark.parametrize("verb", ["廢止", "撤回", "撤銷", "停止適用", "不再援用"])
def test_cessation_verb_directly_before_number(verb):
    rec = dict(docno="農企字第1150000001號", category="停止適用", subject="", content=verb + "農企字第1100000001號函。")
    assert [s["target"] for s in cessation_signals(rec)] == ["農企字第1100000001號"]


def test_cessation_never_raises_on_arbitrary_wording():
    """單筆公文的特殊寫法不可中斷整批重算。"""
    import random
    rng = random.Random(7)
    parts = ["停止適用", "廢止", "撤回", "不再適用", "農企字第1100000001號", "農水保字第1100000002號函", "本會", "110年1月1日",
             "以", "，", "、", "並", "旨揭函", "該函", "得依", "後改依", "「", "」", "（", "）", "與前開意旨未符之相關函釋", "尚未", "字", "第", "號"]
    for _ in range(20000):
        text = "".join(rng.choices(parts, k=rng.randint(1, 9)))
        cessation_signals(dict(docno="農企字第1150000001號", category="停止適用", subject="", content=text))
