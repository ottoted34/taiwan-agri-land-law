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
