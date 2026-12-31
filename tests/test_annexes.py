"""容許辦法附表：文字完整、俗稱對照有效、官方檔案更換時提醒。"""
import copy

from agrilaw import paths
from agrilaw.indexing import facility_annexes
from agrilaw.store import Store


def law():
    return Store(paths.LAWS, cache=False).get("M0020022")


def test_annex_text_matches_official_limits():
    data = facility_annexes([law()])
    rows = {(i["annex"], i["name"].split("\n")[0]): i for i in data["items"]}
    assert [sum(i["annex"] == n for i in data["items"]) for n in range(1, 6)] == [22, 10, 3, 7, 5]
    assert "每○．一公頃得興建樓地板二十平方公尺，樓地板最大興建面積以二百平方公尺為限" in rows[1, "農業資材室"]["rule"]
    assert rows[1, "曬場"]["rule"] == "最大興建面積三百三十平方公尺。但茶葉曬場最大興建面積得為六百六十平方公尺。"
    assert rows[1, "集貨運銷處理室"]["category"] == "農產運銷加工設施"
    assert rows[2, "林業資材室"]["category"] == "林業經營設施"
    assert all(i["rule"].endswith("。") and i["land"] and i["category"] and i["pages"] for i in data["items"])


def test_replaced_official_file_is_flagged():
    current = law()
    data = facility_annexes([current])
    assert not any(a["outdated"] for a in data["annexes"])
    changed = copy.deepcopy(current)
    for a in changed["attachments"]:
        a["url"] = a["url"].replace("0000410407", "0000999999")
    first, *rest = facility_annexes([changed])["annexes"]
    assert first["outdated"] and first["url"].endswith("0000999999")
    assert not any(a["outdated"] for a in rest)
    changed["attachments"] = []
    assert facility_annexes([changed])["annexes"][0]["url"] == ""
