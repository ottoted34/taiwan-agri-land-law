from collections import Counter

import pytest

from agrilaw import paths, sync
from agrilaw.collectors.base import CollectResult
from agrilaw.sync import Run
from agrilaw.util import read_json, write_json
from fakeclient import FakeClient


def test_source_rollback_preserves_earlier_source_and_migration(data_dir, monkeypatch):
    job = Run("daily", client=FakeClient(), only=["first", "bad", "last"])
    job.laws.put({"id": "old", "name": "舊法"})
    version = paths.LAWS / "versions/old/v.json"
    write_json(version, {"law_id": "old"})
    before = version.read_bytes()
    monkeypatch.setattr(sync, "postprocess", lambda: {})

    def source(sid, pre):
        if sid == "first":
            job.interps.put({"id": "keep", "name": "original"})
            job.index["first"] = {"id": "keep"}
        if sid == "bad":
            job.migrate_law_id("old", "new")
            job.interps.put({"id": "keep", "name": "changed"})
            job.interps.put({"id": "new"})
            job.index["bad"] = {"id": "new"}
            raise RuntimeError("write failed")
        if sid == "last":
            assert job.interps.get("keep")["name"] == "original"
            assert job.interps.get("new") is None and job.laws.get("old")
        job.record_source(sid, CollectResult(sid, "law"), Counter())

    monkeypatch.setattr(job, "run_source", source)
    log = job.execute()
    assert log["result"] == "partial_failure"
    assert [s["status"] for s in log["sources"]] == ["ok", "failed", "ok"]
    assert log["events"] == []
    assert version.read_bytes() == before and not (paths.LAWS / "versions/new/v.json").exists()
    assert read_json(paths.META / "source-index.json") == {"first": {"id": "keep"}}


@pytest.mark.parametrize("failure", ["postprocess", "reference", "status"])
def test_finalization_failure_restores_entire_run(data_dir, monkeypatch, failure):
    original = {"a": {"last_success": "2025-01-01"}}
    write_json(paths.META / "source-status.json", original)
    job = Run("daily", client=FakeClient(), only=["a"])
    report = paths.META / "quality-latest.json"
    write_json(report, {"old": True})

    def source(sid, pre):
        job.interps.put({"id": "one"})
        job.index["key"] = {"id": "one"}
        job.record_source(sid, CollectResult(sid, "interpretation"), Counter(added=1))

    def post():
        write_json(report, {"new": True})
        if failure == "postprocess":
            raise RuntimeError("failure after writing")
        if failure == "reference":
            job.interps.delete("one")
        if failure == "status":
            job.status["unserializable"] = object()
        return {}

    monkeypatch.setattr(job, "run_source", source)
    monkeypatch.setattr(sync, "postprocess", post)
    log = job.execute()
    assert log["result"] == "failed" and log["postprocess"]["rolled_back"]
    assert log["sources"][0]["status"] == "rolled_back" and not log["sources"][0]["added"]
    assert not job.interps.ids() and not job.index and job.status == original
    assert read_json(report) == {"old": True}
    assert not (paths.META / "source-index.json").exists()
    assert read_json(paths.META / "source-status.json") == original
    assert not list(data_dir.rglob(".tmp-*"))
