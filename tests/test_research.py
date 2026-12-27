from zipfile import ZipFile
from urllib.parse import urlsplit

from agrilaw import paths
from agrilaw.discovery import menu
from agrilaw.private_review import pages, review
from agrilaw.util import load_yaml


def test_inventory_does_not_change_approval():
    counties = load_yaml(paths.CONFIG / "local/counties.yaml")["counties"]
    codes = {c["code"] for c in counties}
    assert len(codes) == 22
    for file in ("portals", "governments"):
        mapping = load_yaml(paths.CONFIG / f"local/{file}.yaml")
        assert set(mapping) == codes
        assert all(link.startswith("https://") for link in mapping.values())


def test_directory_links():
    title, links = menu('<title>縣政府</title><a href="/farm">農業</a>'
                        '<a href="https://other.gov.tw/">連結</a><a href="javascript:void(0)">連結</a>',
                        'https://law.taichung.gov.tw/')
    assert title == "縣政府" and links == {"https://law.taichung.gov.tw/farm": "農業"}


def test_private_docx(tmp_path):
    path = tmp_path / "sample.docx"
    with ZipFile(path, "w") as f:
        f.writestr("word/document.xml", '<w:document xmlns:w="urn:example"><w:p><w:t>申請人：測試</w:t></w:p>'
                   '<w:p><w:t>民國115年7月28日農糧</w:t><w:t>企字第1150000001號</w:t></w:p></w:document>')
    page, method, body = next(pages(path))
    result = review(body, {"農糧企字第1150000001號"})
    assert page == 1 and method == "docx"
    assert result["date_hint"] == "2026-07-28"
    assert result["privacy_warning"] and "測試" not in str(result)
    assert result["candidates"][0]["indexed"]
    assert review("回饋金" + body, set())["candidates"] == []


def test_county_directory():
    from agrilaw.indexing import county_summary
    from agrilaw.scope import has_fee

    cfg = paths.CONFIG / "local"
    rows = {c["name"]: c for c in county_summary([])}
    listings = load_yaml(cfg / "review.yaml")
    inventory = load_yaml(cfg / "inventory.yaml")
    for c in load_yaml(cfg / "counties.yaml")["counties"]:
        row = rows[c["name"]]
        assert row["checked"] == bool(c.get("checked"))
        assert row["laws"] == 0
        assert row["law_system"].startswith("https://")
        assert row["portal_read"] == (c["code"] in inventory["reachable"])
        for item in row["announcements"]:
            assert urlsplit(item["url"]).hostname == urlsplit(row["law_system"]).hostname
            assert not has_fee(item["title"] + item["change"])
        expected = listings.get(c["code"], {})
        assert {x["url"].split("id=")[-1] for x in row["directory"]} == set(expected)
        assert not set(expected).intersection(inventory["abolished"].get(c["code"], []))
        assert not any(has_fee(x["name"]) for x in row["directory"])


def test_docno_is_not_date():
    assert review("農糧字第1020304號", set())["date_hint"] is None


def test_national_county_directory_and_news():
    from agrilaw.source_links import county_links, central, DIRECTORY, NEWS
    from fakeclient import FakeClient
    import re
    directory = '<a href="https://laws.gov.taipei/Law/">台北市政府</a><a href="https://other.example/">臺北市政府</a>'
    assert county_links(directory, {"臺北市": "TPE"}) == {"TPE": "https://laws.gov.taipei/Law/"}
    page = """<a href="/News/NewsList.aspx?type=q&amp;page=2&amp;psize=20">下一頁</a>
    <a href="/News/NewsList.aspx?type=q&amp;page=73&amp;psize=20">最後一頁</a>
    <a href="https://example.org/a">農業設施</a>
    <a href="https://laws.gov.taipei/b">農業用地回饋金</a>"""
    more = """<table><tr><td>1.</td><td>115-12-22</td><td>行政規則</td>
    <td><a href="https://laws.gov.taipei/c">臺北市農業設施規定</a></td></tr></table>"""
    client = FakeClient({re.escape(DIRECTORY): f"<html>{directory}</html>", re.escape(NEWS): f"<html>{page}</html>",
                         re.escape(NEWS + "&page=2&psize=20"): f"<html>{more}</html>"})
    report = central(client, {"TPE": "https://laws.gov.taipei/Law/"})
    assert report["pages"] == 2 and not report["errors"]
    assert list(report["news"]) == ["https://laws.gov.taipei/c"]
    assert report["news"]["https://laws.gov.taipei/c"]["date"] == "115-12-22"


def test_only_retry_isolated_moj_transport_failure(data_dir, monkeypatch):
    from agrilaw.cli import retry_moj_only
    from agrilaw.sync import Run
    source = dict(source_id="moj-law-api", status="failed", requests=0, rejected=0, failed=2, errors=[
        "、".join(f"https://law.moj.gov.tw/api/ch/{level}/{fmt}: robots.txt unreachable for "
                 "https://law.moj.gov.tw: ConnectionError" for fmt in ("json","xml"))
        for level in ("law","order")])
    assert retry_moj_only({"sources":[source]})
    assert not retry_moj_only({"sources":[source], "postprocess":{"error":"index"}})
    assert not retry_moj_only({"sources":[source,dict(source,source_id="rmis-laws")]})
    for patch in (dict(rejected=1),dict(errors=["robots.txt rule"]),dict(errors=["HTTP 403"]),
                  dict(errors=["SSLError"]),dict(requests=1),dict(status="partial")):
        assert not retry_moj_only({"sources":[{**source,**patch}]})
    monkeypatch.setenv("GITHUB_RUN_ID", "1234")
    monkeypatch.setenv("GITHUB_RUN_ATTEMPT", "1")
    monkeypatch.setenv("GITHUB_JOB", "retry-moj")
    assert Run("daily",only=["moj-law-api"]).run_id == "1234-moj-retry-1"
    assert Run("daily").run_id == "1234"


def test_central_rechecks_robots_only_for_network_outage(monkeypatch):
    from agrilaw import source_links
    calls = []
    error = "robots.txt unreachable for https://law.moj.gov.tw: ConnectionError"
    initial = dict(routes={}, pages=0, errors=[error, error])
    def check(client, portals, limit):
        calls.append(client)
        return initial if len(calls)==1 else dict(routes={}, pages=10, errors=[])
    monkeypatch.setattr(source_links, "central", check)
    monkeypatch.setattr(source_links.time, "sleep", lambda _: None)
    client, result = source_links.check_central({}, 10)
    assert calls[0] is not client and len(calls)==2 and result["pages"]==10
    assert result["first_errors"] == initial["errors"]
    calls.clear()
    initial["errors"] = ["robots.txt rule: https://law.moj.gov.tw/"]
    _, result = source_links.check_central({}, 10)
    assert len(calls)==1 and result["errors"]
