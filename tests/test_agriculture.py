import io
import re
import zipfile

from agrilaw import agriculture as ag
from fakeclient import FakeClient


def test_county_attachments(monkeypatch):
    url = "https://agriculture.tycg.gov.tw/cp.aspx?n=1"
    file = "https://ws.tycg.gov.tw/Download.ashx?icon=.pdf"
    client = FakeClient({re.escape(url): f"""<html><body>
        <a href="{file}">pdf(21 KB)</a><a href="{file}">重複</a>
        <p>回饋金<a href="/fee.pdf">附件</a></p>
        <a href="https://elsewhere.gov.tw/a.pdf">其他機關</a>
        <a href="/missing.odt">表格</a></body></html>""", re.escape(file): b"%PDF-test"})
    monkeypatch.setattr(ag, "pdf_pages", lambda raw: [(2, "ocr", "農糧企字第○九三一○七二○四五號")])
    report = ag.scan(client, [{"url": url}], (set(), set(), {"農糧企字第0931072045號"}))
    assert len(client.calls) == 3
    assert report[1]["references"] == {"農糧企字第0931072045號": "引文"}
    assert report[1]["parent"] == url and report[1]["page"] == 2
    assert "error" in report[2]


def test_document_runs_and_serial_only():
    raw = io.BytesIO()
    with zipfile.ZipFile(raw, "w") as z:
        z.writestr("word/document.xml", "<doc><t>０９３１０</t><t>０６８４０</t></doc>")
    no = "農糧企字第0931006840號"
    index = (set(), {no}, set())
    page, kind, text = next(ag.file_pages(raw.getvalue(), "docx"))
    assert kind == "docx" and page is None
    assert ag.candidates(text, index) == {"references": {}, "serial_only": [no]}
    assert ag.candidates("0" + text, index)["serial_only"] == []
    assert ag.candidates("回 餽 金" + no, index) == {"excluded_fee": True}


def test_wrong_landing_page():
    url = "https://agriculture.tycg.gov.tw/cp.aspx?n=1"
    client = FakeClient({re.escape(url): "<html>網站維護中</html>"})
    report = ag.scan(client, [{"url": url, "marker": "資材室"}], (set(), set(), set()))
    assert "資材室" in report[0]["error"]


def test_follow_only_same_site_guidance_and_no_out_of_scope():
    from agrilaw.public_leads import follow, roots

    root = "https://www.example.gov.tw/"
    html = """<a href="/r">農業設施審查手冊</a><a href="https://elsewhere.gov.tw">農業局</a>
    <a href="/a.pdf">農業設施</a><a href="/b">農地回饋金</a>
    <a href="/c">鄉公所</a><a href="/d">訴願決定書</a>"""
    assert list(follow(html, root)) == [root + s for s in ("r", "c", "d")]
    assert len(set(roots())) >= 36


def test_land_numbers_review_only():
    text = "農企字第１０４０２１００２７號，農保規字第1132600504號，農糧企字第0931072045號，農企字第○○○0000號"
    refs = ag.candidates(text, ({"農企字第1040210027號"}, set(), {"農保規字第1132600504號"}))
    assert refs["references"] == {"農企字第1040210027號": "已收錄", "農保規字第1132600504號": "引文",
                                  "農糧企字第0931072045號": "新線索"}
    assert ag.candidates(text + "回饋金", (set(), set(), set())) == {"excluded_fee": True}


def test_rotate_links_and_include_official_county_directories():
    from agrilaw.public_leads import roots, weekly_links
    from agrilaw.paths import CONFIG
    from agrilaw.util import load_yaml
    portals = load_yaml(CONFIG / "local/portals.yaml")
    assert len(portals) == 22 and set(portals.items()) <= set(roots())
    links = [str(i) for i in range(9)]
    weeks = [weekly_links(links + links, n) for n in range(3)]
    assert all(len(chunk) == 4 for chunk in weeks)
    assert set().union(*weeks) == set(links)


def test_review_keeps_attachments_without_requesting_root_twice():
    from agrilaw.public_leads import check
    root = "https://law.tycg.gov.tw/"
    client = FakeClient({re.escape(root): '<html><a href="/case" aria-label="分管契約"></a></html>',
                         re.escape(root + "case"): '<html>農企字第1040210027號</html>'})
    report = check(("TAO", root), (set(), set(), set()), client, 1)
    assert client.calls == [root, root + "case"]
    assert report["rows"][1]["references"]["農企字第1040210027號"] == "新線索"


def test_office_review_only_follows_land_materials():
    from agrilaw.public_leads import offices, follow
    from agrilaw.html import soup
    from agrilaw.paths import ROOT
    from html import unescape

    sanxia = next(o for o in offices().values() if "三峽" in o["title"])
    component = ROOT / "web/src/components/SharedLand.tsx"
    assert sanxia["url"] in unescape(component.read_text())
    html = """<a href="/a.docx">共有人違規切結書</a><a href="/b.odt">分管契約範本</a>
        <a href="/z.pdf">一般表單</a><a href="/z2.pdf">回饋金切結書</a>
        <a href="/about">區公所介紹</a><a href="/rules">農業設施容許使用</a>"""
    files = list(ag.attachments(soup(html), sanxia["url"], sanxia["attachment_terms"]))
    assert [kind for _, kind in files] == ["docx", "odt"]
    assert list(follow(html, sanxia["url"], office=True)) == ["https://www.sanxia.ntpc.gov.tw/rules"]


def test_identify_promulgation_orders_without_hiding_other_letters(tmp_path):
    import json
    from agrilaw.agriculture import classify_notices
    order = "農企字第1110013671號"
    letter = "農企字第1040210027號"
    law = {"id": "M0020022", "histories": [{"text": letter + "函及農企字第 1110013671 號令修正發布"},
                                         {"text": letter + "函"}]}
    (tmp_path / "law.json").write_text(json.dumps(law))
    pages = [{"references": {order: "新線索", letter: "引文"}}, {"references": {order: "已收錄"}}]
    classify_notices(pages, tmp_path)
    assert pages[0] == {"references": {order: "法規沿革", letter: "引文"}, "law_ids": {order: ["M0020022"]}}
    assert pages[1] == {"references": {order: "已收錄"}}


def test_department_labels_amendment_orders_and_keeps_exact_prefix():
    from agrilaw.agriculture import classify_notices
    from agrilaw.paths import LAWS
    orders = {"農企字第1090012848A號": ["M0020017"], "農企字第1110013671號": ["M0020022"]}
    references = {no: "新線索" for no in [*orders, "農糧字第1090012848A號"]}
    page = {"references": references}
    classify_notices([page], LAWS)
    assert page["law_ids"] == orders
    assert references["農糧字第1090012848A號"] == "新線索"
    assert all(references[no] == "法規沿革" for no in orders)
