"""JSON-file record store. One file per record so git diffs stay readable and a failed
run can never corrupt unrelated records. Writes are atomic (util.write_json)."""
from __future__ import annotations

from copy import deepcopy
from pathlib import Path
from typing import Iterator

from .transaction import delete_json
from .util import read_json, sha256, write_json


class Store:
    def __init__(self, folder: Path, cache: bool = True):
        self.folder = folder
        self._use_cache = cache
        self._cache: dict[str, dict] = {}
        self._loaded_all = False

    def path(self, rid: str) -> Path:
        return self.folder / f"{rid}.json"

    def clear_cache(self) -> None:
        self._cache.clear()
        self._loaded_all = False

    def get(self, rid: str) -> dict | None:
        if self._use_cache:
            if rid in self._cache:
                return deepcopy(self._cache[rid])
            if self._loaded_all:
                return None
        rec = read_json(self.path(rid))
        if self._use_cache and rec is not None:
            self._cache[rid] = deepcopy(rec)
        return rec

    def put(self, rec: dict) -> None:
        write_json(self.path(rec["id"]), rec)
        if self._use_cache:
            self._cache[rec["id"]] = deepcopy(rec)

    def delete(self, rid: str) -> None:
        delete_json(self.path(rid))
        if self._use_cache:
            self._cache.pop(rid, None)

    def ids(self) -> list[str]:
        if self._use_cache and self._loaded_all:
            return sorted(self._cache)
        if not self.folder.exists():
            return []
        return sorted(p.stem for p in self.folder.glob("*.json") if not p.name.startswith("."))

    def all(self) -> Iterator[dict]:
        for rid in self.ids():
            r = self.get(rid)
            if r:
                yield r
        if self._use_cache:
            self._loaded_all = True


CONTENT_FIELDS = {
    "interpretation": ["docno", "date", "agency_text", "category", "subject", "content"],
    "technical": ["title", "series", "issue", "authors", "date", "url"],
    "law": ["name", "level", "modified_date", "status", "articles", "attachments", "effective_note", "abandon_note"],
}


def content_hash(kind: str, rec: dict) -> str:
    return sha256({k: rec.get(k) for k in CONTENT_FIELDS[kind]})
