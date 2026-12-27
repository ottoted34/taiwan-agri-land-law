import pytest
from agrilaw.verification import annotate, reviews


def row(i, content="", kind="published"):
    return dict(id=str(i), no=f"農企字第110000000{i}號", d=None, yh=2021, s="", c=content,
                rel=[["M0020015", None, "official"]], fl=[], kind=kind)


def test_dating_never_overwrites_and_excludes_unreliable_matches():
    target = row(1)
    cite = "110年３月2日農企字第 1100000001號"
    annotate([target, row(2, cite), row(3, cite.replace("３", "2"), "excerpt"),
              row(4, cite.replace("３月2", "2月30"))])
    assert target["d"] is None and target["priority"]
    assert target["dating"] == {"conflict": False, "evidence": [{"date": "2021-03-02", "sources": ["2"]}]}
    annotate([target, row(2, cite), row(4, cite.replace("３", "2"))])
    assert target["dating"]["conflict"]
    duplicate = row(1)
    annotate([row(1), duplicate, row(2, cite)])
    assert "dating" not in duplicate


def test_review_requires_independent_evidence_and_distinct_accounts():
    v = dict(docno="農企字第1100000001號", date="2021-03-02", status="ceased", basis="測試",
             evidence="https://www.moa.gov.tw/", confirmed_at="2026-01-01", reviewed_at="2026-02-01",
             confirmed_by="a", reviewed_by="b")
    assert list(reviews([v]).values())[0]["confirmed"]
    for change in [dict(reviewed_by="A"), dict(evidence="https://gov.tw.example.com"), dict(date=None)]:
        with pytest.raises(ValueError):
            reviews([{**v, **change}])
    with pytest.raises(ValueError):
        reviews([v, v])


def test_passage_uses_exact_quote_and_avoids_ambiguous_numbers():
    from agrilaw.verification import passages_for
    no = "農企字第1100000001號"
    record = dict(docno=no, id="old", date="2021-03-02")
    phrase = "110年3月2日農企字第1100000001號函自即日停止適用"
    source = dict(id="new", docno="農企字第1120000001號", content=phrase,
                  sources=[dict(url="https://www.moa.gov.tw/law")])
    entry = dict(source="new", docno=source["docno"], targets=[no], scope="named", quote=phrase, note="測試")
    assert passages_for([source, record], [entry])["old"][0]["quote"] == phrase
    other = {**record, "id": "undated", "date": None}
    assert set(passages_for([source, record, other], [entry])) == {"old"}
    assert not passages_for([source, record, {**record, "id": "copy"}], [entry])
    for patch in (dict(content="原文已異動"), dict(flags=["course_summary"]), dict(source_missing_since="2026-02-01"),
                  dict(sources=[dict(url="https://www.moa.gov.tw.evil.org/")])):
        assert not passages_for([{**source, **patch}, record], [entry])


def test_pending_attachment_requires_matching_government_lead():
    from agrilaw.verification import passages_for
    no, other = "農企字第0970123121號", "農企字第1030207404號"
    url = "https://ws.hl.gov.tw/Download.ashx?file=3"
    source = dict(id="new", docno="農企字第1110013125號", content=f"{no}書函、{other}函，自即日停止適用",
                  sources=[dict(url="https://rmis.ardswc.gov.tw/")])
    entry = dict(source="new", docno=source["docno"], targets=[other], missing=[no], leads={no: url},
                 scope="named", quote=source["content"], note="測試")
    records = [source, dict(id="old", docno=other)]
    assert passages_for(records, [entry])["old"][0]["leads"] == {no: url}
    updated = passages_for(records + [dict(id="found", docno=no)], [entry])["old"][0]
    assert updated["missing"] == [] and not updated["leads"]
    for invalid in [{other: url}, {no: "https://ws.hl.gov.tw.example.org/"}]:
        with pytest.raises(ValueError):
            passages_for(records, [dict(entry, leads=invalid)])
