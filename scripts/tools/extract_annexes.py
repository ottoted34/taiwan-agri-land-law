"""自官方 PDF 擷取容許使用審查辦法附表一至五，並以第二套引擎逐字核對。

用法：python scripts/tools/extract_annexes.py <存放 1.pdf 至 5.pdf 的目錄>
需要 pdfplumber 與 poppler（pdftotext）。法規修正後須重新執行，並人工對照官方附表。
"""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
LAW = "M0020022"
OUT = ROOT / "config/facilities/annexes.json"
# 跨頁合併儲存格沒有完整框線，表格擷取讀不到。依官方 PDF 原圖補上類別。
SPANNED = {1: ("農產運銷加工設施", ("集貨運銷處理室", "農產品批發市場", "農糧產品加工室")),
           2: ("林業經營設施", ("竹木育苗室", "林業資材室", "林業管理室", "流籠纜線設施", "木竹材乾燥室", "林業機具室", "炭窯", "蒸餾爐", "林業剩餘資源循環設施"))}
# 表格外的標題與頁碼
OUTSIDE = {1: "第十三條附表一農作產銷設施分類別規定修正規定", 2: "第十六條附表二林業設施分類別規定修正規定", 3: "附表三自然保育設施分類別規定12",
           4: "第二十一條附表四水產養殖設施分類別規定修正規定",
           5: "申請農業用地作農業設施容許使用審查辧法第二十三條附表五畜牧設施分類別規定修正規定"}
MARK = re.compile(r"^(?:[一二三四五六七八九十]{1,3}、|[(（][一二三四五六七八九十]{1,3}[)）]|\d{1,2}\.(?!\d))")


def join(cell, previous=""):
    """去除排版換行與字距，只在項次處換行。"""
    out = previous
    for line in cell.split("\n"):
        line = re.sub(r"\s+", "", line)
        if line:
            out += ("\n" if out and MARK.match(line) else "") + line
    return out


def tables(path):
    import pdfplumber
    with pdfplumber.open(path) as pdf:
        for number, page in enumerate(pdf.pages, 1):
            for table in page.find_tables():
                for i, row in enumerate(table.extract()):
                    yield number, i == 0, [None] * (5 - len(row)) + row


def items(number, path):
    rows, category, land = [], [""], [""]
    for page, first, (_, cat, name, rule, use) in tables(path):
        if rule and join(rule) == "申請基準或條件":
            continue
        last = rows[-1] if rows else None
        # 跨頁續列：每頁第一列，且前一項條文尚未結束或本列沒有完整名稱
        if last and first and page > 1 and not (name and cat and last["rule"].endswith("。")):
            for key, cell in (("name", name), ("rule", rule)):
                if cell:
                    last[key] = join(cell, last[key])
            if cat:
                category[0] = join(cat, category[0])
            if use:
                land[0] = join(use, land[0])
            last["pages"].append(page)
            continue
        if cat:
            category = [join(cat)]
        if use:
            land = [join(use)]
        rows.append({"category": category, "name": join(name or ""), "rule": join(rule or ""), "land": land, "pages": [page]})
    label, names = SPANNED.get(number, ("", ()))
    shared = [label]
    for r in rows:
        if r["name"].startswith(names) and names:
            r["category"] = shared
    return [{**r, "category": r["category"][0], "land": r["land"][0], "pages": sorted(set(r["pages"])),
             "_category": id(r["category"]), "_land": id(r["land"])} for r in rows]


def verify(number, path, rows):
    """逐字比對三方：表格擷取、pdftotext 全文、整理後的欄位。多一字或少一字都視為失敗。"""
    def count(text):
        return Counter(re.sub(r"\s+", "", text))
    text = subprocess.run(["pdftotext", "-layout", str(path), "-"], check=True, capture_output=True, text=True).stdout
    raw, header = Counter(), Counter()
    for _, _, cells in tables(path):
        is_header = join(cells[3] or "") == "申請基準或條件"
        for i, cell in enumerate(cells):
            raw.update(count(cell or ""))
            if is_header or i == 0:
                header.update(count(cell or ""))
    outside = count(OUTSIDE[number] + (SPANNED[number][0] if number in SPANNED else ""))
    if count(text) != raw + outside:
        raise SystemExit(f"附表{number} 兩套引擎讀出的文字不同 {count(text) - raw - outside} {raw + outside - count(text)}")
    kept, seen = Counter(), []
    for r in rows:
        kept.update(count(r["name"] + r["rule"]))
        for key in ("category", "land"):
            if r[f"_{key}"] not in seen:       # 合併儲存格只算一次
                seen.append(r[f"_{key}"])
                kept.update(count(r[key]))
    spanned = count(SPANNED[number][0]) if number in SPANNED else Counter()
    if kept != raw - header + spanned:
        raise SystemExit(f"附表{number} 整理後的欄位有缺漏 {raw - header + spanned - kept} {kept - raw + header}")


def main(folder):
    law = json.loads((ROOT / f"data/laws/{LAW}.json").read_text())
    pdfs = [a for a in law["attachments"] if a["name"].upper().endswith(".PDF")]
    out = []
    for number, attachment in enumerate(pdfs, 1):
        path = Path(folder) / f"{number}.pdf"
        rows = items(number, path)
        verify(number, path, rows)
        rows = [{k: v for k, v in r.items() if not k.startswith("_")} for r in rows]
        print(number, attachment["name"], len(rows), "逐字核對相符")
        out.append({"annex": number, "title": re.sub(r"\.PDF$", "", attachment["name"], flags=re.I), "url": attachment["url"],
                    "sha256": sha256(path.read_bytes()).hexdigest(), "items": rows})
    OUT.write_text(json.dumps({"law": LAW, "modified_date": law["modified_date"], "annexes": out}, ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    main(sys.argv[1])
