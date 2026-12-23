"""Find public agricultural land guidance on county department websites."""
from concurrent.futures import ThreadPoolExecutor
import json
import re
from urllib.parse import urljoin, urlsplit

from .html import soup
from .http import Client, SourceError
from .paths import CONFIG
from .scope import has_fee
from .util import clean, load_yaml

TOPIC = re.compile("函釋|解釋函|農業設施|農業用地|農地|農舍|農作產銷|容許使用|農用證明|農業使用|農業資材|農業發展條例")
MENU = re.compile("申辦|下載|表單|表格|便民服務|法規|教育訓練|講義|手冊|業務專區|農糧|網站導覽|常見問|農務|農政|農業局|農業處|農業政策")


def links(html, base):
    doc = soup(html)
    results = {}
    for a in doc.select("a[href]"):
        url = urljoin(base, a["href"]).split("#")[0]
        dest = urlsplit(url)
        if dest.scheme != "https" or not ((dest.hostname or "").endswith(".gov.tw") or dest.hostname == "www.doed.gov.taipei"):
            continue
        label = clean(a.get_text(" ", strip=True) or a.get("title", ""))
        if label and not has_fee(label) and (TOPIC.search(label) or MENU.search(label)):
            results[url] = label[:80]
    return clean(doc.title.get_text()) if doc.title else "", results


def probe(item):
    code, url = item
    client = Client(timeout=15, retries=0, robots_attempts=1, robots_timeout=12)
    row = dict(code=code, root=url)
    try:
        response = client.get(url, expect_html=True)
        title, routes = links(response.text, response.url)
        row.update(title=title, routes=routes)
    except SourceError as exc:
        row["error"] = str(exc)
    return row


def main():
    sites = load_yaml(CONFIG / "local/agriculture.yaml")
    with ThreadPoolExecutor(max_workers=6) as pool:
        rows = list(pool.map(probe, sites.items()))
    with open("departments.json", "w") as f:
        json.dump(rows, f, ensure_ascii=False, indent=2)
    for i in range(0, len(rows), 2):
        lines = []
        for row in rows[i:i + 2]:
            routes = sorted(row.get("routes", {}).items(), key=lambda kv: not TOPIC.search(kv[1]))
            lines.append(row["code"] + " " + row.get("title", row.get("error", "")) + " " +
                         " ".join(t[:28] + "=" + u for u, t in routes[:16]))
        print("::notice::" + " | ".join(lines).replace("%", "%25").replace("\n", "%0A").replace("\r", "%0D"))


if __name__ == "__main__":
    main()
