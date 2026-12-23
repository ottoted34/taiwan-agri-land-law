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
    roots = {"MOJ1":"https://law.moj.gov.tw/RelatedWebsite.aspx","MOJ2":"https://law.moj.gov.tw/RelatedLink.aspx",
             "MOJ3":"https://law.moj.gov.tw/News/NewsList.aspx?type=q"}
    docs = [json.loads(p.read_text()) for p in INTERP.glob("*.json")]
    known = {no for doc in docs for no in numbers(doc["docno"] or "")}
    for doc in docs:
        if set(numbers(doc["content"] or "")) - known:
            for src in doc["sources"]:
                if src.get("url") and "LawExp" not in src["url"]:
                    roots["ref" + doc["docno"]] = src["url"]
    client = Client(timeout=18, retries=0, robots_attempts=3, robots_timeout=30)
    for code, url in roots.items():
        if code.startswith("MOJ"):
            notice(inspect((code, url), client))
    for level in ["order","law"]:
        try:
            xml = client.get("https://law.moj.gov.tw/api/ch/" + level + "/xml", timeout=150)
            with zipfile.ZipFile(io.BytesIO(xml.content)) as z:
                with z.open(z.namelist()[0]) as f:
                    sample = f.read().decode("utf-8-sig")
                    m = re.search("<LawAttachements>.*?</LawAttachements>", sample, re.S)
                    notice(level + " " + str(len(sample)) + " " + (m[0][:800] if m else "none") + str(set(re.findall(r"<([A-Za-z]+)", sample))))
        except (SourceError, zipfile.BadZipFile) as err:
            notice(str(err))


if __name__ == "__main__":
    main()
