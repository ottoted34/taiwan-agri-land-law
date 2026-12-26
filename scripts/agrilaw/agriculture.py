"""Review public county guidance and its attachments. No content is auto-published."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
import unicodedata
from urllib.parse import unquote, urljoin, urlsplit
from zipfile import BadZipFile, ZipFile

from lxml import etree

from .afa_review import CN_SERIAL, SERIAL, numbers, pdf_pages
from .html import soup
from .http import Client, SourceError
from .paths import CONFIG, INTERP, LAWS
from .scope import has_fee
from .util import load_yaml

DOWNLOADS = {"agriculture.tycg.gov.tw": "ws.tycg.gov.tw",
             "agron.tainan.gov.tw": "w3fs.tainan.gov.tw",
             "www.doed.gov.taipei": "www-ws.gov.taipei"}
FORMAT = re.compile(r"\b(pdf|odt|docx?|pptx)\b", re.I)
TOKEN = re.compile(rf"[{SERIAL}]{{7,}}[A-Za-z]?")


def attachments(doc, base, terms=()):
    host = urlsplit(base).netloc
    for a in doc.select("a[href]"):
        url = urljoin(base, a["href"]).split("#")[0]
        dest = urlsplit(url)
        if dest.scheme != "https" or dest.netloc not in (host, DOWNLOADS.get(host)):
            continue
        label = a.get_text(strip=True) + " " + a.get("title", "")
        if terms and not any(term in label + unquote(url) for term in terms):
            continue
        match = FORMAT.search(unquote(url) + " " + label)
        container = a.find_parent(["p", "li", "tr"])
        context = container.get_text(strip=True) if container else ""
        if match and not has_fee(label + unquote(url) + context):
            yield url, match[1].lower()


def file_pages(raw, kind):
    if len(raw) > 20_000_000:
        raise ValueError("附件超過 20 MB")
    if raw.startswith(b"%PDF-"):
        yield from pdf_pages(raw)
    elif kind == "doc":
        result = subprocess.run(["antiword", "-"], input=raw, capture_output=True, check=True, timeout=30)
        yield None, kind, result.stdout.decode()
    else:
        with ZipFile(BytesIO(raw)) as archive:
            files = [f for f in archive.infolist() if re.fullmatch(
                r"content\.xml|word/document\.xml|ppt/slides/slide\d+\.xml", f.filename)]
            if not files or sum(f.file_size for f in files) > 20_000_000 or len(files) > 100:
                raise ValueError("文件格式不符或超過解壓限制")
            for f in files:
                parser = etree.XMLParser(resolve_entities=False, no_network=True)
                tree = etree.fromstring(archive.read(f), parser)
                text = "".join(tree.itertext())
                slide = re.search(r"slide(\d+)", f.filename)
                yield int(slide[1]) if slide else None, kind, text


# Keep the dedicated AFA report limited to AFA. County leads also cite land rulings.
LAND_NUMBER = re.compile(
    rf"((?:農企|農保規|農授農保|農授水保|農水保|水保農|農輔)字)第?([{SERIAL}]{{7,12}}[A-Za-z]?)(?![{SERIAL}A-Za-z])")


def document_numbers(text):
    text = re.sub(r"\s+", "", unicodedata.normalize("NFKC", text))
    extra = {f"{prefix}第{digits.upper().translate(CN_SERIAL)}號"
             for prefix, digits in LAND_NUMBER.findall(text) if not re.search("[○〇]{3,}", digits)}
    return sorted(extra.union(numbers(text)))


def classify_notices(pages, laws):
    """Separate promulgation orders from letter leads, keeping the evidence in the report."""
    orders = {}
    for path in laws.glob("*.json"):
        law = json.loads(path.read_text())
        for entry in law.get("histories") or []:
            text = entry.get("text", "")
            for order in re.finditer(r"[^號，。；\n]{1,70}號\s*(?:令|公告)", text):
                for no in document_numbers(order.group()):
                    orders.setdefault(no, set()).add(law["id"])
    for page in pages:
        for no, state in page.get("references", {}).items():
            if state != "已收錄" and no in orders:
                page["references"][no] = "法規沿革"
                page.setdefault("law_ids", {})[no] = sorted(orders[no])


def inventory():
    known, cited, courses = set(), set(), set()
    for path in INTERP.glob("*.json"):
        doc = json.loads(path.read_text())
        target = courses if "course_summary" in doc.get("flags", []) else known
        target.update(document_numbers(doc.get("docno") or ""))
        cited.update(document_numbers((doc.get("subject") or "") + "。" + (doc.get("content") or "")))
    return known, courses, cited


def candidates(text, index):
    known, courses, cited = index
    if has_fee(text):
        return {"excluded_fee": True}
    found = document_numbers(text)
    tokens = {t.upper().translate(CN_SERIAL) for t in TOKEN.findall(
        re.sub(r"\s+", "", unicodedata.normalize("NFKC", text))) if not re.search("[〇○]{3,}", t)}
    return {"references": {no: "已收錄" if no in known else "講義" if no in courses else
                           "引文" if no in cited else "新線索" for no in found},
            "serial_only": sorted(no for no in (cited | courses) - known - set(found)
                                  if no.split("第")[-1][:-1] in tokens)}


def scan(client, sites, index, max_files=30):
    rows, seen = [], set()
    for item in sites:
        root = item["url"]
        try:
            response = item.get("response") or client.get(root, expect_html=True)
            doc = soup(response.text)
            body = doc.get_text()
            marker = item.get("marker")
            if marker and marker not in re.sub(r"\s+", "", body):
                rows.append(dict(source=root, error=f"請重新確認頁面是否仍含「{marker}」"))
                continue
            rows.append(dict(source=root, method="html", **candidates(body, index)))
            links = dict(attachments(doc, root, item.get("attachment_terms", ())))
        except SourceError as exc:
            rows.append(dict(source=root, error=str(exc)))
            continue
        if len(links) > max_files:
            rows.append(dict(source=root, error=f"另有 {len(links) - max_files} 份附件超過查核上限"))
        for url, kind in list(links.items())[:max_files]:
            if url in seen:
                continue
            seen.add(url)
            try:
                raw = client.get(url).content
                for page, method, text in file_pages(raw, kind):
                    rows.append(dict(source=url, parent=root, page=page, method=method,
                                     **candidates(text, index)))
            except (SourceError, OSError, ValueError, BadZipFile, RuntimeError,
                    etree.XMLSyntaxError, subprocess.SubprocessError) as exc:
                rows.append(dict(source=url, parent=root, error=str(exc)))
    return rows


def main():
    sites = load_yaml(CONFIG / "local/agriculture.yaml")
    index = inventory()

    def check(code):
        return scan(Client(timeout=25, retries=0, robots_attempts=2), sites[code], index)

    with ThreadPoolExecutor(max_workers=4) as pool:
        reports = dict(zip(sites, pool.map(check, sites)))
    classify_notices([row for pages in reports.values() for row in pages], LAWS)
    Path("departments.json").write_text(json.dumps(reports, ensure_ascii=False, indent=2))
    for code, rows in reports.items():
        counts = Counter(r["method"] for r in rows if "method" in r)
        files = {r["source"] for r in rows if "parent" in r and "method" in r}
        errors = Counter(r["error"].split("http")[0][:38] for r in rows if "error" in r)
        excluded = sum(bool(r.get("excluded_fee")) for r in rows)
        hits = {no: status for r in rows for no, status in r.get("references", {}).items()}
        serials = sorted({no for r in rows for no in r.get("serial_only", [])})
        msg = f"{code} {len(files)} 份附件 {dict(counts)} 範圍外 {excluded} 未讀取 {dict(errors)} 文號 {hits} 僅數字相符 {serials}"
        print("::notice::" + msg.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A"))
    if not any("method" in r for rows in reports.values() for r in rows):
        raise SystemExit("未能讀取任何農業局處頁面")


if __name__ == "__main__":
    main()
