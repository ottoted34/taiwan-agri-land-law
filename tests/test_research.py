from zipfile import ZipFile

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
        expected = listings.get(c["code"], {})
        assert {x["url"].split("id=")[-1] for x in row["directory"]} == set(expected)
        assert not set(expected).intersection(inventory["abolished"].get(c["code"], []))
        assert not any(has_fee(x["name"]) for x in row["directory"])


def test_docno_is_not_date():
    assert review("農糧字第1020304號", set())["date_hint"] is None
