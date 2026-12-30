"""Validity (效力) bookkeeping for interpretations — rule based, evidence first.
The system NEVER declares a letter "valid". Default status means only that no cessation
information has been found in the collected official material."""
from __future__ import annotations

import re

from .util import DOCNO_RE, docno_parts, find_docnos, nfkc, normalize_docno

STATUS_LABELS = {
    "no_known_cessation": "已確認存在，尚無已查得之停止適用資訊",
    "ceased": "官方明確停止適用",
    "revoked": "官方明確廢止或撤回",
    "amended_by_later": "後續函釋可能變更或補充，須核對指涉對象",
    "possibly_affected": "可能受法規修正影響",
    "needs_review": "效力待人工查核",
}

CEASE_RE = re.compile(r"(停止適用|不再適用|不再援用|停止援用|廢止|撤銷|撤回|不再引用|免再適用)")
_UNCERTAIN = re.compile(r"(?:是否|有無|可否|得否|能否|擬予?|建議|研議|考量|尚未|未曾|並非|無須|不予|不得|不宜|未|不)\s*(?:予以|應予|已|曾|經|再)?\s*$")
AMEND_RE = re.compile(r"(補充|修正|變更|更正)")


def cessation_signals(rec: dict) -> list[dict]:
    """Find other letters this letter says are ceased / amended. Sentence-level, conservative."""
    text = nfkc(rec.get("subject", "") + "。" + rec.get("content", ""))
    own = rec.get("docno")
    out = []
    if "course_summary" in rec.get("flags_in", []):
        return []
    for sent in re.split(r"[。;\n]", text):
        if CEASE_RE.search(sent):
            for clause in re.split(r",\s*(?=另依|另查|惟|但)", sent):
                out.extend(_cessation_clause(clause, own, rec.get("category")))
            continue
        nos = [d for d in find_docnos(sent) if d != own]
        if not nos:
            continue
        if re.search(r"(前開|上開|前揭).{0,30}(函|號).{0,20}(補充|修正|變更)", sent) or (AMEND_RE.search(sent) and "函釋" in sent and "說明" not in sent[:4]):
            out += [{"target": d, "kind": "amend", "phrase": sent[:200]} for d in nos]
    return out


# 文號前的機關與日期，例如「內政部105年4月27日」
_LEAD = r"[一-龥]{0,24}?(?:(?:\d{2,3}|同)年\d{1,2}月\d{1,2}日(?:[一-龥]{0,2}\(?\d{2,3}\)?)?)?"
# 停止清單預設延續。僅在出現轉折、理由，或逗號後另起新句時結束，避免因寫法不同漏掉停止對象。
_LIST_END = re.compile(r"[後改依請另應爰惟查並]|理由|以(?!及)|,(?!、|及|與|和|以及|暨|\d|同年)")
# 文號前沒有日期時，擷取的字頭可能連著動詞或機關自稱
_JOINED = re.compile(r"^.*(?:適用|援用|引用|本會|本部|本署|本局|該會|該部|該署|貴會|貴部|貴署)(?=[一-龥]{1,8}字第)")
_BY = re.compile(rf"以{_LEAD}$")                       # 「以某號函…」是停止或通知的依據
_DIRECT = re.compile(r"^(?:書函|函釋|函|令)?(?:\([^)]*\))?(?:業|已|並|同時|予以)*$")
_NOTICE = re.compile(r"^(?:書函|函|令)(?:釋)?(?:致|請|知|送|確定|核釋|頒)")
_LATER_LETTER = re.compile(r",[^,]*第\d{6,}號")
# 動詞前另有主詞時，先前的文號只是依據。並列的「以及與前開意旨未符之函釋」不算另一主詞。
_END = r"(?:均|皆|業|已|應|,|溯?自[^,]{0,14}起?)*$"
_OTHER_SUBJECT = re.compile(
    rf",旨揭各?函.*$|,與(?:前開|上開)意旨(?:未符|不符)之相關函釋{_END}"
    rf"|^(?:函|令)(?:釋)?示?[,:]?「[^」]*(?:注意事項|要點|須知)」{_END}")
_ONE_CASE = re.compile(r"(?:該筆|本案|旨案|個案)[^。;]{0,40}$")


def _cessation_clause(sent: str, own: str | None, category: str | None) -> list[dict]:
    """逐一判斷文號在句中的角色。宣告停止的公文、只被引述的公文都不是停止對象。"""
    if re.search(r"是否|有無|可否|得否|能否|疑義|[?]", sent):
        return []
    text = re.sub(r"\s+", "", sent)
    nos = [(m.start(), m.end(), _JOINED.sub("", normalize_docno(m[0]))) for m in DOCNO_RE.finditer(text)]
    # DOCNO_RE 會把日期尾字併入字頭，起點改取實際字頭
    nos = [(end - len(raw) if (raw := _raw_docno(text[start:end], no)) else start, end, no) for start, end, no in nos]
    found, previous = [], 0
    for verb in CEASE_RE.finditer(text):
        if _UNCERTAIN.search(text[:verb.start()]):
            continue
        if not (verb[0] == "停止適用" or verb[0].startswith("不再") or category == "停止適用"):
            continue
        found += _targets(text, verb, nos, previous)
        previous = verb.end()
    return [{"target": d, "kind": "cease", "phrase": sent[:200]} for d in dict.fromkeys(found) if d != own]


def _raw_docno(raw: str, no: str) -> str:
    prefix = no.split("第")[0]
    return raw[raw.rindex(prefix):] if prefix in raw else ""


def _targets(text: str, verb: re.Match, nos: list[tuple], previous: int) -> list[str]:
    # 「停止適用某號函、某號函」：受詞在動詞之後
    out, at = [], verb.end()
    for start, end, no in nos:
        if start < at:
            continue
        gap = text[at:start]
        if _LIST_END.search(gap):
            break
        out.append(no)
        at = end
    if out:
        return [] if verb[0].startswith("不再") and _ONE_CASE.search(text[:verb.start()]) else out
    if re.match(r"得|依", text[verb.end():]):         # 停止的是某類函釋，未列文號
        return []
    # 「某號函停止適用」：對象在動詞之前
    for start, end, no in nos:
        if start < previous or end > verb.start():
            continue
        between = text[end:verb.start()]
        issued_by = _BY.search(text[:start])
        if issued_by and (_DIRECT.match(between) or (
                _NOTICE.match(between) and _LATER_LETTER.search(between) and not re.search("均|皆", between))):
            continue
        if _OTHER_SUBJECT.search(between):
            continue
        out.append(no)
    return out


def match_cited(target: str, letters: list[dict]) -> list[dict]:
    """引文字頭少字或多字時（農水保字／農授水保字），僅在完整流水號唯一對應時採用。"""
    exact = [r for r in letters if r["docno"] == target]
    if exact:
        return exact
    cited = docno_parts(target)
    if not cited or not re.fullmatch(r"\d{10,}", cited[1]):
        return []
    same = [r for r in letters if (docno_parts(r["docno"]) or ("", ""))[1] == cited[1]]
    if len({r["docno"] for r in same}) != 1:
        return []
    prefix = docno_parts(same[0]["docno"])[0]
    short, long = sorted((cited[0], prefix), key=len)
    rest = iter(long)
    return same if len(short) >= 3 and all(ch in rest for ch in short) else []


def history_articles(entry_text: str) -> set[str] | str:
    """'修正發布第6、23、27～30條' -> {'6','23','27','28','29','30'}; '修正發布全文' -> 'ALL'."""
    from .util import cn_to_int
    t = nfkc(entry_text)
    if re.search(r"權責事項|改由.{0,10}管轄", t):  # jurisdiction transfer notice, no text amendment
        return set()
    if re.search(r"全文|名稱及全文", t):
        return "ALL"
    out: set[str] = set()
    for seg in re.findall(r"第\s*([0-9０-９一二三四五六七八九十百、，,～~\-至及之\s]+)\s*條", t):
        for part in re.split(r"[、，,及]", seg):
            part = part.strip()
            rng = re.split(r"[～~至]", part)
            if len(rng) == 2:
                a, b = cn_to_int(rng[0].replace("-", "")), cn_to_int(rng[1].replace("-", ""))
                if a and b and b >= a and b - a < 200:
                    out.update(str(x) for x in range(a, b + 1))
                continue
            m = re.match(r"([0-9一二三四五六七八九十百]+)(?:\s*[-之]\s*([0-9一二三四五六七八九十]+))?", part)
            if m and cn_to_int(m.group(1)):
                k = str(cn_to_int(m.group(1)))
                if m.group(2) and cn_to_int(m.group(2)):
                    k += f"-{cn_to_int(m.group(2))}"
                out.add(k)
    return out
