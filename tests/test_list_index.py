"""首頁與法規頁使用的輕量清單，須與完整索引同序且不含內文。"""
from agrilaw import indexing, paths
from agrilaw.util import read_json


def test_list_matches_full_index(tmp_path, monkeypatch):
    monkeypatch.setattr(paths, "WEB_DATA", tmp_path / "data")
    indexing.build()
    full = read_json(paths.WEB_DATA / "search-interps.json")
    brief = read_json(paths.WEB_DATA / "list-interps.json")
    assert full and "c" not in indexing.LIST_FIELDS
    assert brief == [{k: r[k] for k in indexing.LIST_FIELDS} for r in full]
