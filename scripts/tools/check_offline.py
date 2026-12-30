"""Smoke-test an unpacked release with Playwright and an installed Chromium browser."""
from pathlib import Path
from shutil import which
import sys
from xml.etree import ElementTree
from zipfile import ZipFile

from playwright.sync_api import sync_playwright


def check(root, preview=False):
    base = ("http://127.0.0.1:4219/offline.html" if preview else (root.resolve() / "offline.html").as_uri()) + "#/"
    with sync_playwright() as engine:
        browser = engine.chromium.launch(executable_path=which("chromium") or which("google-chrome"))
        context = browser.new_context(offline=not preview)
        page = context.new_page()
        page.set_default_timeout(10000)
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("request", lambda req: errors.append(req.url) if req.url.startswith("http") and not req.url.startswith("http://127.0.0.1:4219/") else None)
        page.goto(base)
        page.get_by_text("離線快照", exact=False).first.wait_for()
        context.set_offline(True)
        page.get_by_placeholder("輸入問題、關鍵字或函釋文號").fill("分管契約")
        page.locator("#q").press("Enter")
        page.locator('main a[href^="#/interp/"]').first.click()
        page.get_by_text("公文與修法時間軸", exact=False).wait_for()
        page.goto(base + "forms")
        page.get_by_role("searchbox").fill("經營計畫")
        for fmt, file in [("Word", "word/document.xml"), ("ODT", "content.xml")]:
            with page.expect_download() as download:
                page.get_by_role("button", name=fmt, exact=True).click()
            with ZipFile(download.value.path()) as z:
                for name in z.namelist():
                    if name.endswith((".xml", ".rels")):
                        ElementTree.fromstring(z.read(name))
                text = z.read(file).decode()
                assert "農業經營計畫" in text and "查詢日" in text
        page.goto(base + "assist?issue=plan")
        page.get_by_label("案件事實").fill("栽植果樹，擬設置資材室")
        page.get_by_text("整理公文草稿").click()
        page.get_by_role("button", name="補正通知", exact=True).click()
        assert "補正通知" in page.get_by_label("公文草稿預覽").input_value()
        page.get_by_label("案件事實").fill("姓名：測試個資")
        page.get_by_text("已暫停產生草稿", exact=False).wait_for()
        assert not page.get_by_label("公文草稿預覽").count()
        page.goto(base + "regions")
        page.get_by_text("比較 22 縣市", exact=False).click()
        assert page.locator(".region-table tbody tr").count() == 22
        page.get_by_text("比較 22 縣市", exact=False).click()
        sheets = page.locator("details").filter(has=page.locator("summary", has_text="下載地方規定查核表"))
        sheets.locator("summary").click()
        with page.expect_download() as download:
            sheets.get_by_role("button", name="ODT", exact=True).last.click()
        with ZipFile(download.value.path()) as z:
            sheet = z.read("content.xml").decode()
            assert sheet.count("地方規定查核表") == 23  # cover and 22 county headings
            assert "連江縣地方規定查核表" in sheet and "臺中市地方規定查核表" in sheet
        # 待核正文收錄後會移出此區，清單可能為空。
        if page.get_by_text("跨縣市查待核正文", exact=False).count():
            page.get_by_text("跨縣市查待核正文", exact=False).first.click()
            page.locator('a[href*="&text="]').first.click()
            page.locator("details.local-record[open] section").first.wait_for()
        page.goto(base + "law/KHH-GL000416")
        page.get_by_text("只適用於高雄市轄區案件", exact=False).wait_for()
        text = page.locator("main").inner_text()
        assert "使用提醒" in text and "農業資材室：四點五公尺以下並以一層為限" in text
        page.goto(base + "quality")
        page.get_by_role("button", name="部分停止").click()
        # Withdrawn or changed sources must remain hidden in future snapshots.
        if page.locator("main article").count():
            page.locator("main article").first.locator("a").first.click()
            page.get_by_text("後續公文怎麼說", exact=True).wait_for()
        assert not errors, errors
        browser.close()
    print("離線檢索、原函、表件、Word、ODT、草稿、個資提示、地方查核表及函釋查核通過")


if __name__ == "__main__":
    check(Path(sys.argv[1]), "--loopback" in sys.argv)
