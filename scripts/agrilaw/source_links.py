"""人工盤點用，從政府首頁找出可能已搬遷的法規、農業局處入口。"""
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin, urlsplit
import io
import re
import zipfile

from .html import soup
from .http import Client, SourceError
from .paths import CONFIG, INTERP
from .afa_review import numbers
import json
from .util import load_yaml, clean

TOPICS = re.compile("法規|農業|農政|法制|農糧|法令|法務|農地|自治條例|相關網站|法源|相關連結")


def related(html, base):
    found = {}
    for a in soup(html).select("a[href]"):
        url = urljoin(base, a["href"]).split("#")[0]
        dest = urlsplit(url)
        if dest.scheme not in ("https", "http") or not (dest.hostname or "").endswith(".gov.tw"):
            continue
        title = clean(a.get_text() or a.get("title", ""))
        if TOPICS.search(title) or re.search("law|glrs|agri", dest.hostname):
            found[url] = title[:36]
    return found


def inspect(pair, client):
    code, root = pair
    try:
        page = client.get(root, expect_html=True)
        links = related(page.text, page.url)
        if code.startswith("ref"):
            links = {urljoin(root, a['href']): clean(a.get_text())[:30] for a in soup(page.text).select("a[href]")
                     if re.search("pdf|download|file|附件|下載", a["href"]+a.get_text(), re.I)}
        if code.startswith("MOJ"):
            links = {urljoin(root, a['href']): clean(a.get_text())[:30] for a in soup(page.text).select("a[href]")
                     if re.search("地方|縣|市政府|自治|各級|直轄|函釋", a.get_text())}
        listing = sorted(links.items(), key=lambda kv: (urlsplit(kv[0]).hostname == urlsplit(root).hostname,
                                                         not TOPICS.search(kv[1])))
        return f"{code} {page.url} " + " ".join(f"{t}={u}" for u, t in listing[:32])
    except SourceError as err:
        return f"{code} {err}"


def notice(text):
    print("::notice::" + text.replace("%", "%25").replace("\n", "%0A").replace("\r", "%0D"))


def main():
    client = Client(timeout=28, retries=1, robots_timeout=25)
    root = "https://law.moj.gov.tw/News/NewsList.aspx?type=q"
    from .collectors.moj_law import MojLawCollector, read_dataset, normalize_law
    from .paths import LAWS
    from .articles import sort_key
    targets = {t["name"] for t in MojLawCollector({},client).targets()}
    for kind in ["law", "order"]:
        try:
            raw = client.get("https://law.moj.gov.tw/api/ch/" + kind + "/xml", timeout=170)
            data = read_dataset(raw.content, "xml", targets)
            issues = []
            for law in data["Laws"]:
                item = normalize_law(law, law["LawLevel"])
                stored = json.loads((LAWS / (item["id"] + ".json")).read_text())
                item["articles"].sort(key=lambda a: sort_key(a["key"].lstrip("P")))
                for key in item:
                    if stored.get(key) != item[key]:
                        issues.append((item["id"],key,str(stored.get(key))[:40],str(item[key])[:40]))
            notice(kind + " targets=" + str(len(data["Laws"])) + " differences=" + str(len(issues)) + " " + str(issues[:6]))
        except Exception as exc:
            notice(kind + str(exc)[:200])
    try:
        page = client.get(root, expect_html=True)
    except SourceError as exc:
        notice(str(exc))
        return
    doc = soup(page.text)
    notice(str([(a.get_text(strip=True),a["href"]) for a in doc.select("a[href]") if re.search("page=|下一頁|次頁|最後一頁", a["href"]+a.get_text(), re.I)])[:1100])
    notice(str(doc.select_one('a[href*="LawContent.aspx"]').find_parent('tr'))[:1300])
    links = [urljoin(root, a["href"]) for a in doc.select("a[href]") if re.search("page=", a["href"], re.I) and "type=q" in a["href"]]
    for url in list(dict.fromkeys(links))[:6]:
        if urlsplit(url).netloc == "law.moj.gov.tw":
            notice(str([(a.get_text(strip=True),a["href"]) for a in soup(client.get(url,expect_html=True).text).select("a[href]") if re.search("農地|農業用地|農業設施|農舍|容許使用|農作產銷", a.get_text())]))


if __name__ == "__main__":
    main()
