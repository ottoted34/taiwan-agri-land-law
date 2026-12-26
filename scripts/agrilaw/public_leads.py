"""Bounded, review-only follow-up of agricultural guidance, appeals and local notices."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
import json
from pathlib import Path
import re
from urllib.parse import urljoin, urlsplit

from .agriculture import FORMAT, document_numbers, inventory, scan
from .discovery import OTHER
from .html import soup
from .http import Client, SourceError
from .paths import CONFIG, LAWS
from .scope import has_fee
from .source_links import TOPIC
from .util import TW, load_yaml

GUIDE = re.compile("分管契約|農用認定|違規切結|農證|農事課|公所|農業局|農業處|農業課|農政|訴願決定|行政法院|裁判書|函釋|審查手冊|教育訓練|會議紀錄|轉知|轉函")


OFFICE_TOPIC = re.compile("農業用地|農業使用|農用證明|農業設施|分管契約|違規切結|容許使用|農地認定|農糧署")


def follow(html, url, *, office=False):
    for a in soup(html).select("a[href]"):
        text = a.get_text(strip=True) + a.get("title", "") + a.get("aria-label", "")
        dest = urljoin(url, a["href"]).split("#")[0]
        target = urlsplit(dest)
        if (target.scheme != "https" or target.netloc != urlsplit(url).netloc or dest == url
                or FORMAT.search(text + " " + dest) or has_fee(text + dest)):
            continue
        matches = OFFICE_TOPIC.search(text) if office else TOPIC.search(text) or GUIDE.search(text)
        if matches:
            yield dest


def weekly_links(links, week, size=4):
    """Walk past permanent navigation links instead of reading only the first four."""
    links = list(dict.fromkeys(links))
    if len(links) <= size:
        return links
    start = week * size % len(links)
    return (links[start:] + links[:start])[:size]


def offices():
    return {(code, item["url"]): item for code, items in load_yaml(CONFIG / "local/offices.yaml").items()
            for item in items}


def roots():
    yield from offices()
    yield from OTHER.items()
    for group in ("governments", "portals"):
        yield from load_yaml(CONFIG / f"local/{group}.yaml").items()
    for code, sites in load_yaml(CONFIG / "local/agriculture.yaml").items():
        for item in sites:
            yield code, item["url"]
    for code, items in load_yaml(CONFIG / "local/announcements.yaml").items():
        for item in items:
            if not has_fee(item["title"]):
                yield code, item["url"]


def check(pair, index, client, week, office=None):
    code, url = pair
    # Existing department jobs already check attachments on seed pages.
    try:
        page = client.get(url, expect_html=True)
        urls = weekly_links(follow(page.text, url, office=bool(office)), week)
    except SourceError as exc:
        return dict(code=code, root=url, error=str(exc))
    sites = [{"url": u} for u in urls]
    if office:
        sites.insert(0, {**office, "response": page})
    elif code in OTHER or "law" in urlsplit(url).netloc:
        sites.insert(0, {"url": url, "response": page})
    rows = scan(client, sites, index, max_files=6 if office else 4)
    return dict(code=code, root=url, links=urls, rows=rows)


def classify_notices(pages, laws):
    """Separate promulgation orders from letter leads, keeping the evidence in the report."""
    orders = {}
    for path in laws.glob("*.json"):
        law = json.loads(path.read_text())
        for entry in law.get("histories") or []:
            text = entry.get("text", "")
            for order in re.finditer(r"[^號，。；\n]{1,70}號\s*(?:令|公告)", text):
                for no in document_numbers(order.group()):
                    orders.setdefault(no, set()).add(law["id"])
    for page in pages:
        for no, state in page.get("references", {}).items():
            if state != "已收錄" and no in orders:
                page["references"][no] = "法規沿革"
                page.setdefault("law_ids", {})[no] = sorted(orders[no])


def main():
    index = inventory()
    office_sites = offices()
    client = Client(timeout=12, retries=0, robots_timeout=20, robots_attempts=1)
    week = (datetime.now(TW).date().toordinal() - 1) // 7
    with ThreadPoolExecutor(max_workers=5) as pool:
        reports = list(pool.map(lambda pair: check(pair, index, client, week, office_sites.get(pair)), dict.fromkeys(roots())))
    for report in reports:
        office = office_sites.get((report["code"], report["root"]))
        if not office:
            continue
        rows = report.get("rows", [])
        files = {r["source"] for r in rows if "parent" in r and "method" in r}
        html = sum(r.get("method") == "html" for r in rows)
        missing = html < 1 or len(files) < office.get("expected_files", 0)
        level = "warning" if missing or "error" in report or any("error" in r for r in rows) else "notice"
        print(f"::{level}::{office['title']}，讀取 {html} 頁、{len(files)} 份附件")
    pages = [r for report in reports for r in report.get("rows", [])]
    classify_notices(pages, LAWS)
    Path("public-leads.json").write_text(json.dumps(reports, ensure_ascii=False, indent=2))
    numbers = {no for r in pages for no, state in r.get("references", {}).items()
               if state not in ("已收錄", "法規沿革")}
    failed = sum("error" in r for r in reports + pages)
    print(f"::notice::檢查 {len(reports)} 個入口，成功讀取 {sum('method' in p for p in pages)} 頁，"
          f"未能讀取 {failed} 項，待查字號 {len(numbers)} 件")
    if numbers:
        print("::notice::待核對公開原文 " + "、".join(sorted(numbers)[:30]))
    if not any("method" in page for page in pages):
        raise SystemExit("全部入口無法讀取")


if __name__ == "__main__":
    main()
