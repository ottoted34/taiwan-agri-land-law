"""Find public agricultural land guidance on county department websites."""
from concurrent.futures import ThreadPoolExecutor
import json
import re
from urllib.parse import urljoin, urlsplit

from .html import soup
from .afa_review import numbers
from .http import Client, SourceError
from .paths import CONFIG
from .scope import has_fee
from .util import clean, load_yaml

TOPIC = re.compile("函釋|解釋函|農業設施|農業用地|農地|農舍|農作產銷|容許使用|農用證明|農業使用|農業資材|農業發展條例")
MENU = re.compile("申辦|下載|表單|表格|便民服務|法規|教育訓練|講義|手冊|業務專區|農糧|網站導覽|常見問|農務|農政|農地管理|農業輔導|農業經營|農業行政|農業資源|農業工程|農業發展|農產|農作|農村|農業科|農牧|農田|農業類|農事|農業專區|農業建設|農業局|農業處|農業政策")


def links(html, base):
    doc = soup(html)
    results = {}
    for a in doc.select("a[href]"):
        url = urljoin(base, a["href"]).split("#")[0]
        dest = urlsplit(url)
        if dest.scheme not in ("http","https") or not ((dest.hostname or "").endswith(".gov.tw") or (dest.hostname or "").endswith(".gov.taipei")):
            continue
        label = clean(a.get_text(" ", strip=True) or a.get("title", ""))
        if label and not has_fee(label) and (TOPIC.search(label) or MENU.search(label)):
            results[url] = label[:80]
    return clean(doc.title.get_text()) if doc.title else "", results


def probe(item):
    code, urls = item
    client = Client(timeout=25, retries=0, robots_attempts=2, robots_timeout=19)
    routes = {}
    row = dict(code=code, routes=routes, notes=[])
    for url in urls:
        try:
            response = client.get(url, expect_html=True)
            doc = soup(response.text)
            title, items = links(response.text, response.url)
            routes.update(items)
            files = {}
            for a in doc.select("a[href]"):
                dest = urljoin(response.url,a["href"])
                if re.search("pdf|ppt|doc|odt|download|ashx|附件|.zip",a["href"],re.I) and dest.startswith("https://"):
                    label = clean(a.get_text(strip=True) or a.get("title","") or a.parent.get_text(strip=True))
                    if not has_fee(label):
                        files[dest] = label[:38]
            row["notes"].append((url.split("/")[-1],title[:31],numbers(doc.get_text()),[(urlsplit(k).hostname,t) for k,t in list(files.items())[:12]]))
            if code in ("LAW","TPE","TNN","RMIS"):
                for a in doc.select("a[href]"):
                    if re.search("函|農地|設施|農業用地|農舍|產銷|農業資材|農業使用|審查|講義|問答集|手冊",a.get_text()) and not has_fee(a.get_text()):
                        routes[urljoin(url,a["href"])]=a.get_text(strip=True)[:42]
        except SourceError as exc:
            row["notes"].append(str(exc))
    return row


def main():
    sites = load_yaml(CONFIG / "local/agriculture.yaml")
    with ThreadPoolExecutor(max_workers=6) as pool:
        rows = list(pool.map(probe, sites.items()))
    with open("departments.json", "w") as f:
        json.dump(rows, f, ensure_ascii=False, indent=2)
    for i in range(0, len(rows), 1):
        lines = []
        for row in rows[i:i + 1]:
            routes = sorted(row.get("routes", {}).items(), key=lambda kv: not TOPIC.search(kv[1]))
            lines.append(row["code"] + " " + str(row["notes"])[:2800] + " " +
                         " ".join(t[:28] + "=" + u[:102] for u, t in routes[:35] if TOPIC.search(t) or re.search("函|手冊|講義|農業發展條例|審查",t)))
        print("::notice::" + " | ".join(lines).replace("%", "%25").replace("\n", "%0A").replace("\r", "%0D"))


if __name__ == "__main__":
    main()
