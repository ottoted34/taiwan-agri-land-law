"""Read-only checks of municipal gateways, national announcements and the XML backup."""
import json
import re
import zipfile
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import parse_qs, urljoin, urlsplit

from lxml import etree

from .articles import sort_key
from .collectors.moj_law import MojLawCollector, read_dataset, normalize_law
from .discovery import probe
from .html import soup
from .http import Client, SourceError
from .paths import CONFIG, LAWS
from .scope import has_fee
from .util import load_yaml, clean

DIRECTORY = "https://law.moj.gov.tw/RelatedWebsite.aspx"
NEWS = "https://law.moj.gov.tw/News/NewsList.aspx?type=q"
TOPIC = re.compile("農業用地|農地|農業設施|農舍|容許使用|農作產銷|農用證明|農業使用證明")


def notice(text):
    print("::notice::" + text.replace("%", "%25").replace("\n", "%0A").replace("\r", "%0D"), flush=True)


def county_links(html, names):
    result = {}
    for a in soup(html).select("a[href]"):
        name = clean(a.get_text()).replace("台", "臺").removesuffix("政府")
        url = a["href"]
        host = urlsplit(url).hostname or ""
        if name in names and url.startswith("https://") and (host.endswith(".gov.tw") or host == "laws.gov.taipei"):
            result[names[name]] = url
    return result


def news_page(html, portals):
    hosts = {urlsplit(url).hostname: code for code, url in portals.items()}
    links, pages = {}, []
    for a in soup(html).select("a[href]"):
        dest = urljoin(NEWS, a["href"])
        u = urlsplit(dest)
        args = parse_qs(u.query)
        if (u.scheme == "https" and u.netloc == "law.moj.gov.tw" and u.path == "/News/NewsList.aspx"
                and args.get("type") == ["q"] and args.get("page", [""])[0].isdigit()):
            pages.append(dest)
        text = clean(a.get_text())
        if u.hostname in hosts and u.scheme in ("http", "https") and TOPIC.search(text) and not has_fee(text):
            links[dest] = {"code": hosts[u.hostname], "name": text, "url": dest}
    return links, pages


def central(client, portals, max_pages=6):
    names = {c["name"]: c["code"] for c in load_yaml(CONFIG / "local/counties.yaml")["counties"]}
    result = {"routes": {}, "news": {}, "pages": 0, "errors": []}
    try:
        result["routes"] = county_links(client.get(DIRECTORY, expect_html=True).text, names)
    except SourceError as exc:
        result["errors"].append(str(exc))
    todo = [NEWS]
    for url in todo:
        if result["pages"] >= max_pages:
            break
        try:
            hits, pages = news_page(client.get(url, expect_html=True).text, portals)
            result["pages"] += 1
            result["news"].update(hits)
            todo.extend(p for p in pages if p not in todo)
        except SourceError as exc:
            result["errors"].append(str(exc))
            break
    return result


def check_xml(client, kind):
    targets = {t["name"] for t in MojLawCollector({}, client).targets()}
    raw = client.get("https://law.moj.gov.tw/api/ch/" + kind + "/xml", timeout=120)
    data = read_dataset(raw.content, "xml", targets)
    changes = {}
    for law in data["Laws"]:
        item = normalize_law(law, law["LawLevel"])
        path = LAWS / (item["id"] + ".json")
        stored = json.loads(path.read_text()) if path.exists() else {}
        item["articles"].sort(key=lambda a: sort_key(a["key"].lstrip("P")))
        diff = [key for key in item if stored.get(key) != item[key]]
        if diff:
            changes[item["id"]] = diff
    return {"targets": len(data["Laws"]), "differences": changes}


def main():
    portals = load_yaml(CONFIG / "local/portals.yaml")
    reachable = load_yaml(CONFIG / "local/inventory.yaml")["reachable"]
    client = Client(timeout=20, retries=0, robots_timeout=20)
    with ThreadPoolExecutor(max_workers=5) as pool:
        checks = pool.map(probe, [(c, u) for c, u in portals.items() if c not in reachable])
        report = central(client, portals)
        notice(f"法務部入口 {len(report['routes'])} 公告頁 {report['pages']} {report['errors']} {list(report['news'].values())[:8]}")
        report["checks"] = list(checks)
        notice(str([(r["code"], r.get("title") or r.get("error"), r.get("candidates")) for r in report["checks"]]))
    report["xml"] = {}
    for kind in ("order", "law"):
        try:
            result = check_xml(client, kind)
        except (SourceError, ValueError, zipfile.BadZipFile, etree.XMLSyntaxError) as err:
            result = {"error": str(err)}
        report["xml"][kind] = result
        notice(f"{kind} {result}")
    with open("inventory.json", "w") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    if not report["routes"] or not report["pages"] or any("error" in x for x in report["xml"].values()):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
