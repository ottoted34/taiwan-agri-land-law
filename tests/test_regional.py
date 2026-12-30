import json

import pytest

from agrilaw import paths
from agrilaw.collectors.local_glrs import parse_glrs_law
from agrilaw.regional import catalog, publish_report, saved, snapshot
from agrilaw.scope import has_fee
from agrilaw.util import load_yaml

URL = "https://outlaw.kcg.gov.tw/LawContent.aspx?id=GL000416"


def html(body):
    return """<table><tr><th>法規名稱</th><td>測試自治條例</td></tr>
    <tr><th>公發布日</th><td>民國 110 年 01 月 01 日</td></tr>
    <tr><th>發文字號</th><td>測試字第111號令</td></tr></table>
    <div id="ctl00_cp_content_divLawContent08">""" + body + "</div><footer>聯絡資料</footer>"


def test_div_ordinance_keeps_subitems():
    body = html("<p>第　一　條　目的<br/>第 二 條　例外如下：<br>一、甲<br>二、乙</p>")
    parsed = snapshot(body, URL, {"url": URL, "name": "測試自治條例"})
    assert parsed["articles"] == [["第 1 條", "目的"], ["第 2 條", "例外如下：\n一、甲\n二、乙"]]
    with pytest.raises(ValueError):
        snapshot(body, URL, {"url": URL, "name": "另一條例"})


def test_div_points_and_reject_gaps():
    raw = html("<p>一、<span>說明</span></p><p>（一）甲</p><p>二、末點</p>")
    assert parse_glrs_law(raw, URL)["articles"][0]["text"] == "說明\n（一）甲"
    assert not parse_glrs_law(raw.replace("二、", "三、"), URL)["articles"]
    assert not parse_glrs_law(raw.replace("末點", "<table></table>"), URL)["articles"]


def test_snapshots_are_traceable_and_separate():
    entries = catalog()
    from agrilaw.regional import settled
    assert saved()
    assert all(not set(docs) & settled().get(code, set()) for code, docs in saved().items())
    assert "GL000416" not in entries.get("KHH", {}) and "GL000748" not in entries.get("TNN", {})
    for code, docs in saved().items():
        for key, doc in docs.items():
            record = doc["body"]
            target = entries[code][key]
            assert record["url"] == target["url"] and record["name"] == target["name"]
            assert record["articles"] and not has_fee(str(doc))
            assert str(doc["run"]).isdigit()
            for field in ("docno","date"):
                if field in target:
                    assert record[field] == target[field]


def test_status_publishes_only_safe_fields(data_dir):
    portals = load_yaml(paths.CONFIG / "local/portals.yaml")
    rows = [dict(code=code, checked="2026-12-26T12:00:00", pages=1, title="raw text") for code in portals]
    rows[0].update(pages=0, error="robots.txt rule: secret")
    with pytest.raises(ValueError):
        publish_report(rows[:-1], "111")
    publish_report(rows, "111")
    data = (paths.META / "local-check.json").read_text()
    assert "secret" not in data and "raw text" not in data
    assert len(json.loads(data)["counties"]) == 22


def test_discovery_compares_body_and_separates_proposals(tmp_path, monkeypatch):
    import re
    from agrilaw import discovery
    from fakeclient import FakeClient

    root = URL.split("LawContent")[0]
    raw = "<html>" + html("<p>一、甲</p>") + "</html>"
    target = {"url": URL, "name": "測試自治條例"}
    monkeypatch.setattr(discovery, "catalog", lambda: {"KHH": {"GL000416": target}})
    monkeypatch.setattr(discovery, "Client", lambda **kw: FakeClient({
        re.escape(root): "<html>目錄</html>", re.escape(URL): raw}))
    monkeypatch.setattr(discovery, "OTHER", {})
    monkeypatch.setattr(discovery, "saved", lambda: {})
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(discovery, "load_yaml", lambda p: {"portals.yaml": {"KHH": root},
                        "inventory.yaml": {"abolished": {}}, "review.yaml": {}}[p.name])
    discovery.main()
    saved = json.loads((tmp_path / "regional-proposals.json").read_text())
    assert saved["KHH"]["GL000416"]["body"]["articles"] == [["第 1 點", "甲"]]
    assert "甲" not in (tmp_path / "inventory.json").read_text()
    monkeypatch.setattr(discovery, "saved", lambda: saved)
    assert discovery.probe(("KHH", root))["verified"][0]["body_check"] == "same"
    saved["KHH"]["GL000416"]["body"]["articles"][0][1] = "乙"
    assert discovery.probe(("KHH", root))["verified"][0]["body_check"] == "changed"


def test_priority_pages_checked_before_broken_category(monkeypatch):
    import re
    from agrilaw import discovery
    from fakeclient import FakeClient

    root = "https://glrs.nantou.gov.tw/"
    entries = catalog()["NAN"]
    routes = {re.escape(root): '<html><a href="LawCategoryMain.aspx">法規類別</a></html>'}
    for gid in ("GL000127", "FL053974"):
        # Missing article bodies cannot establish a change or agreement.
        routes[re.escape(entries[gid]["url"])] = "<html>" + html("").replace("測試自治條例", entries[gid]["name"]) + "</html>"
    client = FakeClient(routes)
    monkeypatch.setattr(discovery, "Client", lambda **kw: client)
    monkeypatch.setattr(discovery, "saved", lambda: {"NAN": {"FL053974": {"body": {}}}})
    result = discovery.probe(("NAN", root))
    assert set(client.calls[1:3]) == {entries[key]["url"] for key in ("GL000127", "FL053974")}
    assert "LawCategoryMain" in result["error"]
    assert len(result["missed"]) == 6 and set(result["unparsed"]) == {"GL000127", "FL053974"}
    assert all(r["body_check"] is None for r in result["verified"])
    assert "proposals" not in result


def test_unavailable_portal_lists_all_missed_without_bypassing_rules(monkeypatch):
    from agrilaw import discovery
    from agrilaw.http import SourceUnavailable
    from fakeclient import FakeClient

    client = FakeClient({})
    def blocked(url, **kwargs):
        client.calls.append(url)
        raise SourceUnavailable("robots.txt unreachable")
    monkeypatch.setattr(client, "get", blocked)
    monkeypatch.setattr(discovery, "Client", lambda **kw: client)
    root = "https://glrs.nantou.gov.tw/"
    result = discovery.probe(("NAN", root))
    assert client.calls == [root]
    assert set(result["missed"]) == set(catalog()["NAN"])
    assert not result.get("verified") and "proposals" not in result
