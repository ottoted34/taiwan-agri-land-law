from copy import deepcopy

from agrilaw import paths
from agrilaw.postprocess import postprocess
from agrilaw.quality import inspect_records
from agrilaw.util import read_json, write_json
from agrilaw.validate import validate_interpretation, validate_technical


def test_shared_number_is_not_automatically_duplicate():
    doc = dict(id="a", docno="農企字第 1234567號", date="2024-02-29", date_text="113年2月29日",
               subject="農地", sources=[{"url": "https://www.moa.gov.tw/"}])
    rows = [doc, dict(doc, id="b", subject="不同主旨"), dict(doc, id="c", date=None),
            dict(doc, id="d", date="2024-03-01"), dict(doc, id="e", docno="農企字第1234567號")]
    before = deepcopy(rows)
    result = inspect_records(rows, {})["issues"]
    assert rows == before
    assert result["shared_docno"][0]["ids"] == list("abcde")
    assert result["duplicate_identity"][0]["ids"] == ["a", "e"]
    assert result["conflicting_dates"][0]["dates"] == ["2024-02-29", "2024-03-01"]
    assert [r["id"] for r in result["date_text_mismatch"]] == ["d"]


def test_source_health_preserves_unknowns(data_dir):
    rows = [dict(id="a", sources=[{"url": "https://invalid.example/"}], source_missing_since="2025-01-01"),
            dict(id="b", flags_in=["course_summary"])]
    issues = inspect_records(rows, {})["issues"]
    assert issues["invalid_source_url"] == issues["missing_from_listing"] == ["a"]
    write_json(paths.META / "source-audit-latest.json", {"checked_at": "2025-01-01", "results": [
        dict(source_id="blocked", robots_allowed=False, reachable=None),
        dict(source_id="missing", reachable=False, http_status=404),
        dict(source_id="ok", reachable=True, http_status=200)]})
    counts = postprocess()["quality"]
    report = read_json(paths.META / "quality-latest.json")
    assert report["audit_at"] == "2025-01-01"
    assert report["counts"] == counts
    assert counts["unverified_probes"] == counts["unreachable_probes"] == 1
    assert report["issues"]["unreachable_probes"][0]["source_id"] == "missing"


def test_calendar_validation_preserves_month_precision():
    rec = dict(subject="測試", date="2025-02-29", source={"url": "https://www.moa.gov.tw/"})
    assert validate_interpretation(rec)
    assert not validate_interpretation(dict(rec, date="2024-02-29"))
    assert validate_technical(dict(title="測試", date="2024-13"))
    assert not validate_technical(dict(title="測試", date="2024-12"))
