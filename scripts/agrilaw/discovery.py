"""Read-only, rate-limited inventory of public official legal directories."""
from concurrent.futures import ThreadPoolExecutor
import json
import re
from urllib.parse import urljoin, urlsplit

from .html import soup
from .http import Client, SourceError
from .paths import CONFIG
from .util import load_yaml, clean, now_iso

OTHER = {
    "court": "https://judgment.judicial.gov.tw/FJUD/default.aspx",
    "appeal": "https://appeal.moa.gov.tw/",
    "moa": "https://www.moa.gov.tw/",
    "open": "https://data.judicial.gov.tw/",
}


def menu(html, url):
    doc = soup(html)
    title = clean(doc.title.get_text()) if doc.title else ""
    links = {}
    for a in doc.select("a[href]"):
        label = clean(a.get_text()) or a.get("title", "")
        dest = urljoin(url, a["href"]).split("#")[0]
        if urlsplit(dest).scheme == "https" and urlsplit(dest).netloc == urlsplit(url).netloc and dest != url:
            links[dest] = label
    return title, links


def probe(pair):
    code, root = pair
    client = Client(timeout=15, retries=0)
    row = dict(code=code, url=root, checked=now_iso(), pages=0)
    try:
        home = client.get(root, expect_html=True)
        title, links = menu(home.text, home.url)
        row.update(title=title[:80], pages=1, final=home.url)
        cats = [u for u, label in links.items() if "LawCategoryMain" in u or "法規類別" in label]
        if cats:
            cat = client.get(cats[0], expect_html=True)
            row["pages"] += 1
            links.update(menu(cat.text, cat.url)[1])
        row["routes"] = {u:v for u,v in links.items() if re.search("農業|農林|農政|農務|訴願|裁判書|農經|農漁|農發", v)}
    except SourceError as exc:
        row["error"] = str(exc)
    return row


def main():
    portals = load_yaml(CONFIG / "local/portals.yaml")
    with ThreadPoolExecutor(max_workers=6) as pool:
        rows = list(pool.map(probe, {**portals, **OTHER}.items()))
    for r in rows:
        summary = f"{r['code']} {r.get('title','')} {r['pages']} {r.get('error','')} {str(r.get('routes',{}))[:200]}"
        print("::notice::" + summary.replace("%","%25").replace("\n","%0A").replace("\r","%0D"))
    with open("inventory.json", "w") as f:
        json.dump(rows, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
