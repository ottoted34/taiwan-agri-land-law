"""Collect only candidate document numbers. Never publish unreviewed texts or OCR."""
import argparse
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from .html import soup
from .http import Client, SourceError
from .paths import CONFIG, INTERP
from .scope import has_fee
from .util import load_yaml

CN_SERIAL = str.maketrans("〇○零一二三四五六七八九", "000123456789")
SERIAL = "0-9〇○零一二三四五六七八九"
NUMBER = re.compile(rf"(農(?:授糧|糧[一-龥]{{0,3}}?)字)第?([{SERIAL}]{{7,12}}[A-Za-z]?)(?![{SERIAL}A-Za-z])")
TOPIC = re.compile(r"函釋|解釋函|農糧|農授糧|農業設施|農作產銷|容許使用|農舍|農業用地")


def numbers(text):
    text = re.sub(r"\s+", "", unicodedata.normalize("NFKC", text))
    return sorted({f"{prefix}第{digits.upper().translate(CN_SERIAL)}號" for prefix, digits in NUMBER.findall(text)
                   if not re.search(r"[○〇]{3,}", digits)})


def pdf_pages(raw):
    if not raw.startswith(b"%PDF-") or len(raw) > 20_000_000:
        raise ValueError("格式錯誤或 PDF 超過 20 MB")

    def run(*args, data=raw):
        return subprocess.run(args, input=data, capture_output=True, check=True, timeout=45).stdout

    text = run("pdftotext", "-enc", "UTF-8", "-l", "81", "-", "-").decode()
    pages = text.split("\f")
    if pages[-1] == "":
        pages.pop()
    if not pages or len(pages) > 80:
        raise ValueError("無法讀取或超過 80 頁，請分割後複核")
    for i, page in enumerate(pages, 1):
        yield i, "text", page
        if len(re.findall("[一-龥]", page)) < 12 and not numbers(page):
            png = run("pdftoppm", "-png", "-scale-to", "1900", "-singlefile", "-f", str(i), "-")
            yield i, "ocr", run("tesseract", "stdin", "stdout", "-l", "chi_tra+eng",
                                "--psm", "6", data=png).decode()


def links(html, url):
    doc = soup(html)
    for a in doc.select("a[href]"):
        dest = urljoin(url, a["href"]).split("#")[0]
        if urlsplit(dest).netloc != urlsplit(url).netloc or not dest.startswith("https://"):
            continue
        label = a.get_text(strip=True) + a.get("title", "")
        if has_fee(label):
            continue
        if urlsplit(url).hostname == "www.forest.gov.tw":
            if re.fullmatch(r"/ExplainFile/\d+", urlsplit(dest).path) and "pdf" in label.lower():
                yield dest, True
            continue
        pdf = ".pdf" in (label + urlsplit(dest).path).lower()
        # GLRS also lists DOC and ODT downloads alongside the relevant PDFs.
        if not pdf and (urlsplit(dest).path.lower().endswith("download.ashx")
                        or re.search(r"\.(?:docx?|odt|xlsx?|ods|zip)\b", label, re.I)):
            continue
        if TOPIC.search(label) or (pdf and a.find_parent(id=re.compile("ulAnnFiles"))):
            yield dest, pdf


def supplemental_pages():
    # 另查核目錄中的官方附件，只回報文號候選，不寫入地方規定。
    portals = load_yaml(CONFIG / "local/portals.yaml")
    for code, items in load_yaml(CONFIG / "local/review.yaml").items():
        for gid in items:
            yield urljoin(portals[code], "LawContent.aspx?id=" + gid)


def approved_pages():
    yield from supplemental_pages()
    for county in load_yaml(CONFIG / "local/counties.yaml")["counties"]:
        if county.get("auto_sync"):
            for law in county["laws"]:
                yield urljoin(county["law_system"], "LawContent.aspx?id=" + law["law_system_id"])


def forest_pages():
    # 從已收錄的相關公文回查 PDF，排除一般選單與回饋金。
    for path in sorted(INTERP.glob("*.json")):
        doc = json.loads(path.read_text())
        body = (doc.get("subject") or "") + (doc.get("content") or "")
        if has_fee(body) or not re.search("農糧|農授糧|農業設施|容許使用", body):
            continue
        for src in doc.get("sources", []):
            url = src.get("url") or ""
            if src["source_id"] == "forest-interpretations" and re.fullmatch(
                    r"https://www\.forest\.gov\.tw/0000062/\d+(?:\?p=\d+)?", url):
                yield url


def scan(client, roots, local_files, report):
    known, cited = set(), set()
    for path in INTERP.glob("*.json"):
        doc = json.loads(path.read_text())
        known.update(numbers(doc["docno"] or ""))
        cited.update(numbers((doc.get("subject") or "") + "。" + (doc.get("content") or "")))

    def record(source, page, method, text):
        excluded = has_fee(text)
        report.append(dict(source=source, page=page, method=method, excluded_fee=excluded, candidates=[] if excluded else [
            dict(docno=no, indexed=no in known, cited=no in cited) for no in numbers(text)]))

    # Only optional directory pages qualify for a late retry. Do not bypass robots,
    # retry access denials or downgrade failures on primary sources or local files.
    supplemental = set(supplemental_pages())
    seen = set()
    delayed = []
    primary_read = False
    queue = [(url, False, 0) for url in roots]
    queue.extend((str(path), True, -1) for path in local_files)

    def process(batch, client, retry):
        nonlocal primary_read
        for url, pdf, depth in batch:
            if url in seen:
                continue
            seen.add(url)
            try:
                if depth == -1:
                    raw = Path(url).read_bytes()
                else:
                    response = client.get(url, expect_html=not pdf)
                    if not pdf:
                        doc = soup(response.text)
                        record(url, None, "html", doc.get_text())
                        if depth == 0 and url not in supplemental:
                            primary_read = True
                        if depth == 0:
                            batch.extend((link, kind, 1) for link, kind in
                                         list(dict.fromkeys(links(response.text, url)))[:10])
                        continue
                    raw = response.content
                for page, method, text in pdf_pages(raw):
                    record(url, page, method, text)
            except (OSError, SourceError, subprocess.SubprocessError, ValueError) as exc:
                temporary = (depth == 0 and url in supplemental and isinstance(exc, SourceError)
                             and re.fullmatch(r"robots\.txt unreachable for https://[^/ ]+: "
                                              r"(ConnectionError|ConnectTimeout|ReadTimeout)", str(exc)))
                if temporary and not retry:
                    delayed.append((url, pdf, depth))
                    continue
                level = "warning" if temporary and primary_read else "error"
                report.append(dict(source=url, error=str(exc), level=level))

    process(queue, client, False)
    if delayed:
        seen.difference_update(url for url, _, _ in delayed)
        process(delayed, Client(robots_timeout=15, robots_attempts=1), True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--local", nargs="+", type=Path, help="只檢查本機 PDF")
    args = parser.parse_args()
    report = []
    scan(Client(), [] if args.local else [*approved_pages(), *forest_pages()], args.local or [], report)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return int(any("error" in row and row.get("level") != "warning" for row in report))


if __name__ == "__main__":
    sys.exit(main())
