"""人工盤點用，從政府首頁找出可能已搬遷的法規、農業局處入口。"""
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin, urlsplit
import io
import re
import zipfile

from .html import soup
from .http import Client, SourceError
from .paths import CONFIG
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


def inspect(pair):
    code, root = pair
    client = Client(timeout=15, retries=0, robots_attempts=1, robots_timeout=12)
    try:
        page = client.get(root, expect_html=True)
        links = related(page.text, page.url)
        listing = sorted(links.items(), key=lambda kv: (urlsplit(kv[0]).hostname == urlsplit(root).hostname,
                                                         not TOPICS.search(kv[1])))
        return f"{code} {page.url} " + " ".join(f"{t}={u}" for u, t in listing[:20])
    except SourceError as err:
        return f"{code} {err}"


def notice(text):
    print("::notice::" + text.replace("%", "%25").replace("\n", "%0A").replace("\r", "%0D"))


def main():
    roots = load_yaml(CONFIG / "local/governments.yaml")
    roots.update({"MOJ": "https://law.moj.gov.tw/", "MOA": "https://law.moa.gov.tw/index.aspx",
                  "RMIS": "https://rmis.ardswc.gov.tw/Web/Directory.aspx"})
    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(inspect, roots.items()))
    for i in range(0, len(results), 3):
        notice(" | ".join(results[i:i + 3]))
    try:
        xml = Client(retries=0, robots_attempts=1).get("https://law.moj.gov.tw/api/ch/order/xml", timeout=150)
        with zipfile.ZipFile(io.BytesIO(xml.content)) as z:
            with z.open(z.namelist()[0]) as f:
                notice(str(z.namelist()[:2]) + f.read(2600).decode("utf-8", "replace"))
    except (SourceError, zipfile.BadZipFile) as err:
        notice(str(err))


if __name__ == "__main__":
    main()
