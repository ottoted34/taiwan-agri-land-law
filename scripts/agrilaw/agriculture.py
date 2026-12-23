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
MENU = re.compile("申辦|下載|表單|表格|便民服務|法規|教育訓練|講義|手冊|業務專區|農糧|網站導覽|常見問|農務|農政|農地管理|農業輔導|農業經營|農業行政|農業資源|農業工程|農業發展|農產|農作|農村|農業科|農牧|農田|農業類|農事|農業專區|農業建設|農業局|農業處|農業政策")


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
    client = Client(timeout=20, retries=0, robots_attempts=1, robots_timeout=23)
    row = dict(code=code, root=url)
    try:
        response = client.get(url, expect_html=True)
        title, routes = links(response.text, response.url)
        row.update(title=title, routes=routes, count=1)
        initial = dict(routes)
        children = {u:t for u,t in routes.items() if re.search("下載|申辦|網站導覽|常見問答|文件|法規資訊|農業用地|農地|農舍", t)}
        if code == "TPE":
            row["tags"] = [(a.get_text(strip=True),a["href"]) for a in soup(response.text).select("a[href]")][:7]
        for u, t in list(children.items())[:10]:
            if urlsplit(u).netloc != urlsplit(response.url).netloc or "redirect" in u:
                continue
            try:
                pg = client.get(u, expect_html=True)
                row["count"] += 1
                routes.update(links(pg.text, pg.url)[1])
                if re.search("下載|申辦|文件",t):
                    for a in soup(pg.text).select("select option"):
                        if re.search("農|牧|土地|設施",a.get_text()):
                            row.setdefault("filters",{})[clean(a.get_text())] = a.get("value")
            except SourceError as exc:
                row.setdefault("missed",[]).append(str(exc))
        row["routes"] = {u:t for u,t in routes.items() if u not in initial or TOPIC.search(t)}

    except SourceError as exc:
        row["error"] = str(exc)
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
            lines.append(row["code"] + " " + row.get("title", row.get("error", "")) + " " + str(row.get("filters",row.get("tags",row.get("count")))) + " " +
                         " ".join(t[:28] + "=" + u for u, t in routes[:30]))
        print("::notice::" + " | ".join(lines).replace("%", "%25").replace("\n", "%0A").replace("\r", "%0D"))


if __name__ == "__main__":
    main()
