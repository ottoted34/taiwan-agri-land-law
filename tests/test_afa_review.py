import re

from agrilaw import afa_review as review
from fakeclient import FakeClient


def test_numbers():
    assert review.numbers("農糧 企字第０９３１０１８２７５號、農糧企字0931018275號") == ["農糧企字第0931018275號"]
    assert not review.numbers("府農字第0931018275號、農糧企字第1234567890123號")


def test_local_links(fixtures):
    url = "https://law.taichung.gov.tw/LawContent.aspx?id=GL000357"
    page = (fixtures / "local/taichung_lawcontent_GL000357.html").read_text()
    hits = list(review.links(page, url))
    assert any("FileID=133904" in link and pdf for link, pdf in hits)
    assert not list(review.links('<a href="Download.ashx?FileID=4187">農業設施高度審查標準.doc</a>', url))
    assert all("UseManual" not in link for link, _ in hits)
    assert not list(review.links('<a href="https://example.org/a.pdf">農糧署函釋</a>', url))


def test_review_queue(tmp_path, monkeypatch):
    monkeypatch.setattr(review, "INTERP", tmp_path)
    (tmp_path / "one.json").write_text('{"docno":"農糧企字第0931018275號"}')
    root = "https://law.taichung.gov.tw/index"
    client = FakeClient({re.escape(root): '<html>農糧企字第0931018275號<a href="a.pdf">農糧函釋</a></html>',
                         re.escape("https://law.taichung.gov.tw/a.pdf"): b"%PDF-test"})
    monkeypatch.setattr(review, "pdf_pages", lambda raw: [(2, "ocr", "農授糧字第1070225404號")])
    report = []
    review.scan(client, [root, root], [], report)
    assert len(report) == 2
    assert report[0]["candidates"][0]["indexed"]
    assert report[1]["page"] == 2 and not report[1]["candidates"][0]["indexed"]
    assert report[1]["method"] == "ocr"


def test_candidate_scope(tmp_path, monkeypatch):
    monkeypatch.setattr(review, "INTERP", tmp_path)
    assert review.numbers("農糧字第 1020348Ａ 號令") == ["農糧字第1020348A號"]
    root = "https://law.taichung.gov.tw/index"
    html = '<html>農糧字第1020348A號<a href="a.pdf">農糧回 饋 金函釋</a></html>'
    report = []
    review.scan(FakeClient({re.escape(root): html}), [root], [], report)
    assert len(report) == 1 and report[0]["excluded_fee"] and not report[0]["candidates"]


def test_forest_pdf_links():
    root = "https://www.forest.gov.tw/0000062/0000484?p=39"
    html = """
    <a href="/ExplainFile/830">格式：pdf</a>
    <a href="/ExplainFile/831">回饋金.pdf</a>
    <a href="/other">農業設施</a>
    <a href="https://example.org/ExplainFile/832">格式：pdf</a>"""
    assert list(review.links(html, root)) == [("https://www.forest.gov.tw/ExplainFile/830", True)]


def test_chinese_docno():
    assert review.numbers("農糧企字第○九三一○○六八四○號函") == ["農糧企字第0931006840號"]
    assert review.numbers("農糧企字第〇九三一零七二○四五號函") == ["農糧企字第0931072045號"]
    assert not review.numbers("農糧企字第○九三一○○○○○○號")


def test_only_temporary_directory_failure_warns_after_retry(tmp_path, monkeypatch):
    monkeypatch.setattr(review, "INTERP", tmp_path)
    local = next(review.supplemental_pages())
    primary = "https://law.taichung.gov.tw/index"

    def down(_):
        raise review.SourceError("robots.txt unreachable for https://example.gov.tw: ConnectionError")

    first = FakeClient({re.escape(local): down, re.escape(primary): "<html>available</html>"})
    second = FakeClient({re.escape(local): down})
    monkeypatch.setattr(review, "Client", lambda **kw: second)
    report = []
    review.scan(first, [local, primary], [], report)
    assert second.calls == [local] and report[-1]["level"] == "warning"
    report.clear()
    review.scan(first, [local], [], report)
    assert report[0]["level"] == "error"
    report.clear()
    second.routes = {re.escape(local): "<html>農授糧字第1070225404號</html>"}
    review.scan(first, [local, primary], [], report)
    assert len(report) == 2 and report[-1]["candidates"][0]["docno"] == "農授糧字第1070225404號"
    report.clear()
    second.calls.clear()
    first.routes[re.escape(local)] = lambda _: (_ for _ in ()).throw(review.SourceError("HTTP 403"))
    review.scan(first, [local, primary], [], report)
    assert report[0]["level"] == "error" and not second.calls
