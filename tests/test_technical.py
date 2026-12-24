import json
import re

import pytest

from agrilaw import paths
from agrilaw.collectors.datamoa import DIRECTORY, SVC
from agrilaw.store import Store
from agrilaw.sync import Run
from agrilaw.util import load_yaml, read_json, write_json
from fakeclient import FakeClient


@pytest.fixture
def seeded_books(data_dir):
    write_json(paths.META / "datamoa-catalog.json", {"datasets": []})
    cfg = load_yaml(paths.CONFIG / "sources/technical_datasets.yaml")
    primary, directory = {}, {}
    for ds in cfg["datasets"]:
        unit = ds["unit_id"]
        n = cfg["directory_ids"][unit]
        url = SVC.format(unit)
        primary[re.escape(url)] = json.dumps([{"題目": "出版品" + unit}])
        directory[re.escape(DIRECTORY.format(n))] = json.dumps({"result": {
            "datasetId": n, "title": ds["title"],
            "distribution": [{"resourceFormat": "JSON", "resourceDownloadUrl": url + "&IsTransData=1"}]}})
    assert Run("technical", FakeClient(primary)).execute()["result"] == "success_changed"
    return primary, directory


def test_directory_does_not_advance_freshness(seeded_books):
    primary, directory = seeded_books
    key = "datamoa-publications"
    old = read_json(paths.META / "source-status.json")
    old[key]["last_success"] = old[key]["last_full_compare"] = "2025-01-01T00:00:00+08:00"
    write_json(paths.META / "source-status.json", old)
    snapshot = list(Store(paths.TECH).all())
    job = Run("technical", FakeClient(directory, down=["data.moa.gov.tw"]))
    log = job.execute()
    assert log["result"] == "partial_failure"
    assert log["sources"][0]["status"] == "catalog_only"
    assert not log["sources"][0]["complete"]
    assert job.status[key]["last_success"] == job.status[key]["last_full_compare"] == old[key]["last_success"]
    assert snapshot == list(Store(paths.TECH).all())
    assert Run("technical", FakeClient(primary)).execute()["result"] == "success_no_change"


@pytest.mark.parametrize("case", ["wrong_link", "corrupt", "empty", "absent"])
def test_no_silent_success(seeded_books, case):
    primary, directory = seeded_books
    if case == "wrong_link":
        first = next(iter(directory))
        directory[first] = directory[first].replace("UnitId=", "Other=")
    if case == "corrupt":
        st = Store(paths.TECH)
        row = next(st.all())
        st.put({**row, "title": "已被更動"})
    if case == "absent":
        directory.clear()
    if case == "empty":
        directory.update({k: "[]" for k in primary})
    job = Run("technical", FakeClient(directory or {"unused": ""}))
    assert job.execute()["result"] == "failed"
    assert all(not t.get("source_missing_since") for t in job.tech.all())


def test_technical_publications_only_in_manual_sync():
    from agrilaw.sync import PLANS

    assert {mode for mode, ids in PLANS.items() if "datamoa-publications" in ids} == {"technical", "full"}
