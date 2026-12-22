"""Offline document triage. No HTTP, uploads, database writes or body output."""
import argparse
import json
import re
import subprocess
import zipfile
from pathlib import Path

from lxml import etree

from .afa_review import numbers, pdf_pages
from .paths import INTERP
from .scope import has_fee
from .util import date_in_text, find_docnos, nfkc, normalize_docno, roc_to_iso


def pages(path):
    if path.stat().st_size > 20_000_000:
        raise ValueError("文件超過 20 MB")
    ext = path.suffix.lower()
    if ext == ".pdf":
        yield from pdf_pages(path.read_bytes())
    elif ext == ".docx":
        with zipfile.ZipFile(path) as archive:
            info = archive.getinfo("word/document.xml")
            if info.file_size > 20_000_000:
                raise ValueError("解壓後文件過大")
            doc = etree.fromstring(archive.read(info), etree.XMLParser(resolve_entities=False, no_network=True))
        yield 1, "docx", "\n".join("".join(p.itertext()) for p in doc.findall(".//{*}p"))
    elif ext in (".jpg", ".jpeg", ".png"):
        result = subprocess.run(["tesseract", "stdin", "stdout", "-l", "chi_tra+eng"],
                                input=path.read_bytes(), capture_output=True, check=True, timeout=60)
        yield 1, "ocr", result.stdout.decode()
    elif ext == ".txt":
        yield 1, "text", path.read_text(encoding="utf-8-sig")
    else:
        raise ValueError("支援 PDF、DOCX、JPG、PNG、UTF-8 TXT")


def review(text, known):
    private = bool(re.search(r"[A-Z][12]\d{8}|09\d{2}[- ]?\d{3}[- ]?\d{3}|身分證|地號|住址|電話|受文者|申請人", text))
    candidates = [] if has_fee(text) else sorted(set(numbers(text) + find_docnos(text)))
    explicit = re.search(r"(?<!\d)\d{2,4}\s*[年/.\-]\s*\d{1,2}\s*[月/.\-]\s*\d{1,2}(?!\d)", nfkc(text))
    return {"privacy_warning": private, "excluded_fee": has_fee(text), "date_hint": roc_to_iso(explicit[0] if explicit else None) or date_in_text(text),
            "candidates": [{"docno": no, "indexed": no in known} for no in candidates]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", type=Path, nargs="+")
    args = parser.parse_args()
    known = {normalize_docno(json.loads(p.read_text())["docno"]) for p in INTERP.glob("*.json")}
    failed = False
    for i, path in enumerate(args.files, 1):
        try:
            for page, method, text in pages(path):
                print(json.dumps({"file": i, "page": page, "method": method, **review(text, known)}, ensure_ascii=False))
        except (OSError, ValueError, subprocess.SubprocessError, zipfile.BadZipFile, etree.XMLSyntaxError, KeyError) as exc:
            failed = True
            print(json.dumps({"file": i, "error": type(exc).__name__}))
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
