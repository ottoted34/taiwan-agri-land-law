"""Bounded, review-only follow-up of agricultural guidance, appeals and local notices."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
from urllib.parse import urljoin, urlsplit

from .agriculture import FORMAT, inventory, scan
from .discovery import OTHER
from .html import soup
from .http import Client, SourceError
from .paths import CONFIG
from .scope import has_fee
from .source_links import TOPIC
from .util import load_yaml

GUIDE = re.compile("公所|農業局|農業處|農業課|農政|訴願決定|行政法院|裁判書|函釋|審查手冊|教育訓練|會議紀錄|轉知|轉函")


def follow(html, url):
    for a in soup(html).select("a[href]"):
        text = a.get_text(strip=True) + a.get("title", "")
        dest = urljoin(url, a["href"]).split("#")[0]
        target = urlsplit(dest)
        if (target.scheme != "https" or target.netloc != urlsplit(url).netloc or dest == url
                or FORMAT.search(text + " " + dest) or has_fee(text + dest)):
            continue
        if TOPIC.search(text) or GUIDE.search(text):
            yield dest


def roots():
    yield from OTHER.items()
    for code, url in load_yaml(CONFIG / "local/governments.yaml").items():
        yield code, url
    for code, sites in load_yaml(CONFIG / "local/agriculture.yaml").items():
        for item in sites:
            yield code, item["url"]
    for code, items in load_yaml(CONFIG / "local/announcements.yaml").items():
        for item in items:
            if not has_fee(item["title"]):
                yield code, item["url"]


def check(pair, index):
    code, url = pair
    client = Client(timeout=12, retries=0, robots_attempts=1)
    # Existing department jobs already check attachments on seed pages.
    try:
        page = client.get(url, expect_html=True)
        urls = list(dict.fromkeys(follow(page.text, url)))[:4]
    except SourceError as exc:
        return dict(code=code, root=url, error=str(exc))
    if code in OTHER or "law" in urlsplit(url).netloc:
        urls.insert(0, url)
    rows = scan(client, [{"url": u} for u in urls], index, max_files=4)
    return dict(code=code, root=url, links=urls, rows=rows)


def main():
    index = inventory()
    with ThreadPoolExecutor(max_workers=5) as pool:
        reports = list(pool.map(lambda pair: check(pair, index), dict.fromkeys(roots())))
    Path("public-leads.json").write_text(json.dumps(reports, ensure_ascii=False, indent=2))
    pages = [r for report in reports for r in report.get("rows", [])]
    numbers = {no for r in pages for no, state in r.get("references", {}).items() if state != "已收錄"}
    failed = sum("error" in r for r in reports + pages)
    print(f"::notice::檢查 {len(reports)} 個入口，成功讀取 {sum('method' in p for p in pages)} 頁，"
          f"未能讀取 {failed} 項，待查字號 {len(numbers)} 件")
    if not any("links" in r for r in reports):
        raise SystemExit("全部入口無法讀取")


if __name__ == "__main__":
    main()
