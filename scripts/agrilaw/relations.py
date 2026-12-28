"""Relations between interpretations, laws and articles.
kind:
  official   - listed by the competent authority's own system (RMIS 法規對應解釋函)
  extracted  - algorithmic suggestion from the letter's text (law name + article number)
  manual     - human-confirmed entry in config/relations/manual.yaml (must cite evidence)
None of these alone decides legal applicability."""
from __future__ import annotations

import re
from functools import lru_cache

from .collectors.moj_law import targets as moj_targets
from .paths import CONFIG
from .util import cn_to_int, load_yaml, nfkc

_NUM = r"[0-9一二三四五六七八九十百零〇]+"
_SEP = r"\s*[、,及與暨或]\s*"
_ITEM = rf"{_NUM}(?:\s*[-之]\s*{_NUM})?"
# 同一個「條」字可由多個條號共用，單一群組不得跨越另一部法規名稱。
_GROUP = rf"第\s*{_ITEM}(?:{_SEP}第?\s*{_ITEM})*\s*條(?:\s*之\s*{_NUM})?"
_ART_RE = re.compile(rf"({_NUM})(?:\s*[-之]\s*({_NUM}))?(?:\s*條\s*之\s*({_NUM}))?")


def _norm_tai(s: str) -> str:
    return nfkc(s).replace("台", "臺")


def law_name_map(laws: list[dict]) -> dict[str, str]:
    names = {l["name"]: l["id"] for l in laws}
    ids = {l["id"] for l in laws}
    for t in moj_targets():
        if "rmis" in t:
            # Allow the current name while only the old RMIS title is available.
            legacy = t["rmis"]
            lid = f"RMIS-{legacy['id']}"
            if names.get(legacy["name"]) == lid:
                names.setdefault(t["name"], lid)
        if t.get("pcode") in ids:
            names.setdefault(t["name"], t["pcode"])
    for alias, full in (load_yaml(CONFIG / "synonyms" / "law_aliases.yaml").get("aliases") or {}).items():
        if full in names:
            names.setdefault(alias, names[full])
    protected = {_norm_tai(name) for name in names}
    former: dict[str, set[str]] = {}
    for l in laws:  # historical names, e.g. 農業用地容許作農業設施使用審查辦法
        for h in l.get("former_names", []):
            if h and _norm_tai(h) not in protected:
                former.setdefault(_norm_tai(h), set()).add(l["id"])
    for name, candidates in former.items():
        if len(candidates) == 1:
            names[name] = next(iter(candidates))
    return names


@lru_cache(maxsize=16)
def _compile_law_pattern(names: tuple[tuple[str, str], ...]) -> tuple[dict[str, str], re.Pattern[str]]:
    normalized: dict[str, str] = {}
    for name, lid in names:
        normalized.setdefault(_norm_tai(name), lid)
    alts = "|".join(re.escape(n) for n in sorted(normalized, key=len, reverse=True))
    chain = rf"{_GROUP}(?:{_SEP}{_GROUP})*"
    # NFKC 會把全形括號轉成半形。只跨過簡稱註記，避免把另一部法規的條號接到前一部。
    alias = r"\((?:(?:以\s*)?下(?:簡|概)?稱|簡稱)[^()]{1,20}\)"
    return normalized, re.compile(rf"[「『]?({alts})[」』]?(?:\s*(?:{alias}\s*)?({chain}))?")


def _parse_article_match(m: re.Match[str]) -> str | None:
    main = cn_to_int(m.group(1))
    sub_raw = m.group(2) or m.group(3)
    sub = cn_to_int(sub_raw) if sub_raw else None
    if main is None:
        return None
    return f"{main}-{sub}" if sub else str(main)


def extract_refs(text: str, names: dict[str, str]) -> list[dict]:
    """Find '<law name>第X條(之Y)' (including chained articles like 第8條之1、第18條及第37條) and bare law-name mentions."""
    if not names or not text:
        return []
    t_orig = nfkc(text)
    t_match = t_orig.replace("台", "臺")
    norm_names, pattern = _compile_law_pattern(tuple(names.items()))
    out: dict[tuple, dict] = {}
    for m in pattern.finditer(t_match):
        law_id = norm_names[m.group(1)]
        art_block = m.group(2)
        arts: list[str | None] = []
        if art_block:
            for am in _ART_RE.finditer(art_block):
                parsed = _parse_article_match(am)
                if parsed:
                    arts.append(parsed)
        if not arts:
            arts = [None]
        s = max(0, m.start() - 30)
        snippet = t_orig[s:m.end() + 40]
        for art in arts:
            key = (law_id, art)
            if key not in out:
                out[key] = {"law_id": law_id, "article": art, "snippet": snippet}
    # drop law-level duplicates when article-level refs exist for same law
    with_art = {k[0] for k in out if k[1]}
    return [v for k, v in out.items() if k[1] or k[0] not in with_art]


def manual_entries() -> dict:
    return load_yaml(CONFIG / "relations" / "manual.yaml") or {}
