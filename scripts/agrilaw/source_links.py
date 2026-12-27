"""Read-only checks of municipal gateways, national announcements and the XML backup."""
import argparse
import json
import re
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import parse_qs, urljoin, urlsplit

from lxml import etree

from .articles import sort_key
from .collectors.moj_law import MojLawCollector, read_dataset, normalize_law
from .html import soup
from .http import Client, SourceError
from .paths import CONFIG, LAWS
from .scope import has_fee
from .util import load_yaml, clean

DIRECTORY = "https://law.moj.gov.tw/RelatedWebsite.aspx"
NEWS = "https://law.moj.gov.tw/News/NewsList.aspx?type=q"
TOPIC = re.compile("農業用地|農地|農業設施|農舍|容許使用|農作產銷|農用證明|農業使用證明|農業經營|農業資材|農業發展條例|農業區|非都市土地|農路|農糧|農牧用地")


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
    links, pages = {}, {}
    for a in soup(html).select("a[href]"):
        dest = urljoin(NEWS, a["href"])
        u = urlsplit(dest)
        args = parse_qs(u.query)
        if (u.scheme == "https" and u.netloc == "law.moj.gov.tw" and u.path == "/News/NewsList.aspx"
                and args.get("type") == ["q"] and args.get("page", [""])[0].isdigit()):
            pages[int(args["page"][0])] = dest
        text = clean(a.get_text())
        if u.hostname in hosts and u.scheme in ("http", "https") and TOPIC.search(text) and not has_fee(text):
            row = a.find_parent("tr")
            fields = row.find_all("td") if row else []
            date = clean(fields[1].get_text()) if len(fields) >= 4 else ""
            links[dest] = {"code": hosts[u.hostname], "name": text, "url": dest, "date": date}
    return links, pages


def central(client, portals, max_pages=6):
    names = {c["name"]: c["code"] for c in load_yaml(CONFIG / "local/counties.yaml")["counties"]}
    result = {"routes": {}, "news": {}, "pages": 0, "errors": []}
    try:
        result["routes"] = county_links(client.get(DIRECTORY, expect_html=True).text, names)
    except SourceError as exc:
        result["errors"].append(str(exc))
    todo = {1: NEWS}
    for number in range(1, max_pages + 1):
        if number not in todo:
            break
        try:
            hits, pages = news_page(client.get(todo[number], expect_html=True).text, portals)
            result["pages"] += 1
            result["news"].update(hits)
            todo.update(pages)
        except SourceError as exc:
            result["errors"].append(str(exc))
            break
    result["last_page"] = max(todo)
    return result


def check_central(portals, max_pages):
    client = Client(timeout=25, retries=1, robots_timeout=25)
    report = central(client, portals, max_pages)
    if (not report["pages"] and not report["routes"] and report["errors"]
            and all(re.fullmatch(r"robots\.txt unreachable for https://law\.moj\.gov\.tw: "
                                r"(ConnectionError|ConnectTimeout|ReadTimeout)", e) for e in report["errors"])):
        # The old client caches a failed robots lookup. Verify the rules again before any request.
        notice("法務部入口及公告暫時無法連線，稍後再查一次")
        time.sleep(20)
        client = Client(timeout=25, retries=1, robots_timeout=25, robots_attempts=1)
        retry = central(client, portals, max_pages)
        retry["first_errors"] = report["errors"]
        report = retry
    return client, report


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
    parser = argparse.ArgumentParser()
    parser.add_argument("--latest", action="store_true", help="每週僅讀取最新十頁地方公告")
    args = parser.parse_args()
    portals = load_yaml(CONFIG / "local/portals.yaml")
    client, report = check_central(portals, 10 if args.latest else 80)
    notice(f"法務部入口 {len(report['routes'])} 公告頁 {report['pages']}/{report['last_page']} {report['errors']}")
    rows = list(report["news"].values())
    for start in range(0, min(40, len(rows)), 6):
        notice(str(rows[start:start+6]))
    if not args.latest:
        from .discovery import probe
        reachable = load_yaml(CONFIG / "local/inventory.yaml")["reachable"]
        with ThreadPoolExecutor(max_workers=5) as pool:
            report["checks"] = list(pool.map(probe, [(c, u) for c, u in portals.items() if c not in reachable]))
        notice(str([(r["code"], r.get("title") or r.get("error"), r.get("candidates")) for r in report["checks"]]))
        report["xml"] = {}
        for kind in ("order", "law"):
            try:
                result = check_xml(client, kind)
            except (SourceError, ValueError, zipfile.BadZipFile, etree.XMLSyntaxError) as err:
                result = {"error": str(err)}
            report["xml"][kind] = result
        notice(str(report["xml"]))
    with open("central.json", "w") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    if report["errors"] or any("error" in x for x in report.get("xml", {}).values()):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
