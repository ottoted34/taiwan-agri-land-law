"""Read-only, rate-limited inventory of public official legal directories."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
import re
from urllib.parse import urljoin, urlsplit

from .html import soup
from .collectors.local_glrs import parse_glrs_category, parse_glrs_law
from .regional import catalog, saved, settled, snapshot
from .scope import has_fee
from .http import Client, SourceError
from .paths import CONFIG
from .util import load_yaml, clean, now_iso

OTHER = {
    "court": "https://judgment.judicial.gov.tw/FJUD/default.aspx",
    "appeal": "https://www.moa.gov.tw/ws.php?id=2514408",
    "su": "https://web.law.ntpc.gov.tw/Su_search01.aspx",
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


def check_listed(client, row, entries):
    verified = []
    snapshots = saved().get(row["code"], {})
    # Check the two priority topics first if the host becomes unavailable mid-run.
    def priority(item):
        return not re.search("農業使用證明|農業設施容許", item[1]["name"])

    for gid, previous in sorted(entries.items(), key=priority):
        url = previous["url"]
        try:
            page = client.get(url, expect_html=True)
            law = parse_glrs_law(page.text, url)
            if law and not has_fee(law["name"]):
                changed = law["name"] != previous["name"] or (
                    "docno" in previous and (law["modified_date"], law["docno_text"]) !=
                    (previous["date"], previous["docno"]))
                body_check = None
                try:
                    body = snapshot(page.text, page.url, previous)
                except ValueError:
                    body = None
                    row.setdefault("unparsed", []).append(gid)
                if gid in snapshots and body is not None:
                    body_check = "same" if body == snapshots[gid]["body"] else "changed"
                    changed |= body_check == "changed"
                # Capture infrequently reachable text for maintainers in the read-only
                # job. Keep it out of inventory.json and the publishing job.
                if body and body_check != "same":
                    row.setdefault("proposals", {})[gid] = {
                        "captured": now_iso()[:10], "run": os.getenv("GITHUB_RUN_ID"), "body": body}
                verified.append(dict(id=gid, name=law["name"], date=law["modified_date"],
                                     status=law["status"], docno=law["docno_text"], changed=changed, body_check=body_check))
            else:
                row.setdefault("missed", []).append(gid)
        except SourceError:
            row.setdefault("missed", []).append(gid)
    row["verified"] = verified


def probe(pair):
    code, root = pair
    entries = catalog().get(code, {})
    client = Client(timeout=12, retries=0, robots_timeout=12, robots_attempts=2 if entries else 1)
    row = dict(code=code, url=root, checked=now_iso(), pages=0)
    try:
        home = client.get(root, expect_html=True)
        title, links = menu(home.text, home.url)
        row.update(title=title[:80], pages=1, final=home.url)
        # A broken category page must not suppress checks of known official URLs.
        if entries:
            check_listed(client, row, entries)
        cats = [u for u, label in links.items() if "LawCategoryMain" in u or "法規類別" in label]
        if cats and code not in OTHER:
            cat = client.get(cats[0], expect_html=True)
            row["pages"] += 1
            children = menu(cat.text, cat.url)[1]
            links.update(children)
            parts = [u for u,v in children.items() if "LawCategoryMain.aspx" in u and "CategoryID" in u and re.search("法規|自治|規章|行政規則", v)]
            for part in parts[:3]:
                sub = client.get(part, expect_html=True)
                links.update(menu(sub.text, sub.url)[1])
                row["pages"] += 1
        row["routes"] = {u:v for u,v in links.items() if re.search("農業|農林|農政|農務|訴願|裁判書|農經|農漁|農發", v)}
        candidates = {}
        row["candidates"] = candidates
        todo = [u for u in row["routes"] if "LawCategory" in u]
        for u in todo:
            if row["pages"] >= 14:
                break
            response = client.get(u, expect_html=True)
            row["pages"] += 1
            for item in parse_glrs_category(response.text, u):
                name = item["name"]
                if "改制前" not in name and not has_fee(name) and re.search("農業用地|農地|農業設施|農舍|容許使用|農作產銷", name):
                    candidates[item["law_system_id"]] = name
            for dest, label in menu(response.text, u)[1].items():
                if ("LawCategoryContentList" in dest and "media=" not in dest and
                        (label in ("下一頁","自治條例","自治規則","行政規則") or "page=" in dest) and dest not in todo):
                    todo.append(dest)
        if code in ("appeal","su"):
            row["related"] = [(k,v) for k,v in links.items() if re.search("訴願|決定|查詢|行政救濟",v)][:18]
    except SourceError as exc:
        row["error"] = str(exc)
        if entries and "verified" not in row:
            row["missed"] = list(entries)
    return row


def main():
    portals = load_yaml(CONFIG / "local/portals.yaml")
    with ThreadPoolExecutor(max_workers=6) as pool:
        rows = list(pool.map(probe, {**portals, **OTHER}.items()))
    directories = load_yaml(CONFIG / "local/review.yaml")
    done = settled()
    abolished = load_yaml(CONFIG / "local/inventory.yaml")["abolished"]
    for i in range(0, len(rows), 3):
        lines = []
        for row in rows[i:i+3]:
            code = row["code"]
            changes = [v["id"] for v in row.get("verified", []) if v["changed"] or v["status"] != "current"]
            new = sorted(set(row.get("candidates", {})) - set(directories.get(code, {}))
                         - set(abolished.get(code, [])) - done.get(code, set()))
            lines.append(f"{code} {row.get('title', '')} pages={row['pages']} new={new} "
                         f"changed={changes} missed={row.get('missed', [])} unparsed={row.get('unparsed', [])} {row.get('error', '')}")
        print("::notice::" + " | ".join(lines).replace("%", "%25").replace("\n", "%0A").replace("\r", "%0D"))
    if not any(r["pages"] for r in rows if r["code"] in portals):
        raise RuntimeError("無法讀取任何地方目錄")
    proposals = {row["code"]: row.pop("proposals") for row in rows if row.get("proposals")}
    if proposals:
        print("::notice::待人工核對之地方正文 " + str({code: list(docs) for code, docs in proposals.items()}))
        with open("regional-proposals.json", "w") as f:
            json.dump(proposals, f, ensure_ascii=False, indent=2)
    with open("inventory.json", "w") as f:
        json.dump(rows, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
