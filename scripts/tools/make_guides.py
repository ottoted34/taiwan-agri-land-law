"""Optional PDF build. Requires qrcode, playwright, Chromium and Noto Sans CJK TC."""
import base64
from html import escape
from pathlib import Path
from shutil import which
import qrcode
from qrcode.image.svg import SvgPathImage
from playwright.sync_api import sync_playwright

SITE = "https://ottoted34.github.io/taiwan-agri-land-law/"
OUT = Path(__file__).resolve().parents[2] / "web/public/guides"
CSS = """
@page {size:A4;margin:0}
* {box-sizing:border-box}
body {margin:0;font:11.2pt/1.7 "Noto Sans CJK TC",sans-serif;color:#213b37}
section {width:210mm;height:296.8mm;break-after:page;padding:17mm 19mm;position:relative}
header,footer {display:flex;justify-content:space-between;font-size:10pt;font-weight:600;color:#29624c}
header {border-top:4px solid #286248;padding-top:3mm;letter-spacing:.07em}
h1 {font-size:26pt;letter-spacing:.03em;line-height:1.38;margin:10mm 0 4mm;color:#143d31}
.sub {color:#49645c;font-size:12pt;margin:0 0 8mm}
h2 {font-size:14pt;margin:0 0 1.5mm}
p {margin:0}
article {display:flex;gap:5mm;border-top:1px solid #b9cfc4;padding:4.4mm 0}
b {font-size:15pt;line-height:1.5;color:#9b5419}
aside {background:#edf4ef;display:flex;padding:4.2mm;align-items:center;gap:4mm;margin-top:4mm;font-size:10pt}
img {background:#fff;width:30mm;height:30mm}
a {color:#1c6348;text-decoration:underline;text-underline-offset:3px}
footer {border-top:1px solid #b9cfc4;padding-top:3mm;position:absolute;left:19mm;right:19mm;bottom:12mm;font-size:9pt}
"""
QUICK_CSS = """
section {padding:9mm 18mm;font-size:10.2pt;line-height:1.5} h1 {margin:4mm 0 1mm;font-size:23pt} .sub {margin-bottom:2mm} h2 {color:#143d31;margin-top:4mm;font-size:13.5pt}
ol {margin:0;padding:0;list-style:none} li {display:flex;align-items:baseline;gap:4mm;border-top:1px solid #b9cfc4;padding:1.5mm 0}
li b {flex:0 0 50mm;font-size:11.5pt;line-height:1.7;color:#1c6348}
.tag {display:inline-block;border-radius:1.5mm;padding:0 2.5mm;font-size:10.5pt;font-weight:700;background:#eef0ec;color:#3f4a44}
.warn {background:#fdebd8;color:#9a4a00} .danger {background:#f9e3e3;color:#a12d2d} aside {margin-top:4mm;padding:3mm} aside h2 {margin:0} img {width:28mm;height:28mm}
"""
QUICK = """<section><header>公所農業業務工具箱<span>一頁使用說明</span></header>
<h1>辦業務、查規定，從這裡開始</h1><p class="sub">免登入、免安裝，手機和電腦都能用。</p>
<h2>辦業務</h2><ol>
<li><b>從選單選業務</b><span>電腦在左側，手機按右上角「選單」。先按「載入虛構範例」看填好的樣子</span></li>
<li><b>離開前存成案件檔</b><span>內容只留在目前分頁，重新整理就會消失</span></li></ol>
<h2>三種查法</h2><ol>
<li><b>直接打問題</b><span>農舍可以賣嗎、容許過期怎麼辦、農地蓋圍牆</span></li>
<li><b>打設施名稱</b><span>資材室、雞舍、冷藏庫。結果最上方會列出附表的面積與條件</span></li>
<li><b>打文號或條號</b><span>1080232427、農業發展條例第18條</span></li></ol>
<h2>函釋標示怎麼看</h2><ol>
<li><b><span class="tag">未查得停止適用</span></b><span>本站還沒查到停止適用的資料，<strong>不代表現在仍有效</strong></span></li>
<li><b><span class="tag warn">可能受修法影響</span></b><span>引用的法規後來修正過，要比對新條文</span></li>
<li><b><span class="tag warn">效力待查核</span></b><span>後續公文提到這份函釋，要先查明再引用</span></li>
<li><b><span class="tag danger">官方停止適用</span></b><span>已有官方依據並經人工確認，不要再引用</span></li></ol>
<h2>使用時請記得</h2><ol>
<li><b>引用官方原文</b><span>常見問題的重點是白話整理，公文請引條文或函釋原文</span></li>
<li><b>一併查縣市規定</b><span>各縣市可能另有高度、面積或程序規定</span></li>
<li><b>不要輸入個資</b><span>姓名、地號、電話都不要打。共用電腦先開「共用電腦模式」</span></li>
<li><b>看到錯誤請回報</b><span>按「內容有誤？回報」，會自動帶入是哪一筆</span></li></ol>
<aside><img alt="QR Code" src="data:image/svg+xml;base64,{code}"><div><h2>掃碼開啟</h2><a href="{site}">{site}</a></div></aside>
<footer>非官方整理　｜　准駁以主管機關正式資料、縣市規定及個案審認為準。</footer></section>"""
manual = [
    ("先設定使用環境", "共用電腦請先開啟頁首的共用模式。縣市專區可設定常用縣市，案件審查及表件中心會沿用。避免輸入姓名、地號或未公開資訊。", "regions"),
    ("選擇檢索方式", "有字號就輸入完整字號。只有事實描述時，試搜「分管 違規」，或從農用認定的共有土地進入。結果太少時，移除一個條件再試。", "land/shared"),
    ("核對原始證據", "先看發文機關、日期、文號及官方原文，再對照附件和上下文。僅有文號、講義摘要或推估年份時，請洽權責機關查明。", "afa"),
    ("檢查時序", "展開公文與修法時間軸。逐一看後續公文有無變更本函適用範圍，對照案發時的法規版本。未發現停止適用資訊仍須查證。", "quality"),
]
draft = [
    ("組合參考資料", "在函釋或法條按「選取比較／匯出」。進入我的收藏的比較頁，逐一核對選取範圍，再下載 Word、ODT 或列印另存 PDF。", "library?view=selected"),
    ("建立審查清單", "從左側選單選承辦的業務，進入審查工作單。逐項按判定，補上證據、日期與當事人說明。沒有查明的項目標「待查」。", "work"),
    ("整理草稿", "工作單最下方有補正通知、現勘單、簽稿等草稿，下載 Word 後補齊期限、文號與程序。草稿不等於核定，不在本站簽發公文。", "worksheet/cert"),
    ("離席前處理", "檢查輸出是否含不應外流的資訊。關閉分頁，依機關規定管理下載檔、剪貼簿和瀏覽紀錄。清除本站紀錄會一併刪除原有收藏。", "about"),
]
lesson_a = [
    ("情境與任務 · 3 分鐘", "假設共有土地 1,200 平方公尺，申請人持分三分之一。現勘提到有一處鋪面，尚未確認位置與管理人。列出需要追查的事實。", "land/shared"),
    ("分組操作 · 6 分鐘", "試算持分，找分管契約、附圖及切結書。區分地方官方範本與本站工作紙，記錄要向哪個機關核對格式。", "forms?area=land"),
    ("追查依據 · 4 分鐘", "搜尋「共有 分管」，各選一筆函釋及一條法規，記錄日期、字號、適用事實、可能例外及後續修正。缺原文時列出取得方式。", "search?type=interp&q=分管"),
    ("講師核對 · 2 分鐘", "持分換算為 400 平方公尺。尚須核對分管書圖、實際界線、違規位置及例外要件。切結與持分換算不能單獨決定結果。", "land/shared"),
]
lesson_b = [
    ("情境與任務 · 3 分鐘", "假設基地 2,000 平方公尺，已計入設施 120 平方公尺，擬新增 80 平方公尺。計畫未說明尖峰需求及作物來源。", "permit/plan"),
    ("分組操作 · 6 分鐘", "進入占地比例試算，說明計算分母。查附表、大類與地方規定，整理尚缺的設備清冊、產量、存放天數及圖說資料。", "area-check"),
    ("產出練習 · 4 分鐘", "在設施容許工作單標出要補正的項目，匯出補正通知草稿。由同組同仁檢查版本、待核事項及理由，勿填真實姓名、地號或文號。", "permit-review"),
    ("講師核對 · 2 分鐘", "合計 200 平方公尺，占假設基地 10%。這是算術結果，仍須核實法定計算範圍與標準。未查明期限依據前應保留待填。", "permit/size"),
]
GUIDES = {
    "manual": ("承辦操作手冊", [("搜尋與查證", "第一次使用，先熟悉選擇來源和核對時點的順序。", manual),
                          ("比較與匯出", "先檢查引用依據，再整理可供同仁複核的案件資料。", draft)]),
    "training": ("新人實作教材", [("演練一　共有土地農用證明", "15 分鐘分組練習　｜　繳交持分計算、查核清單及引文紀錄。", lesson_a),
                            ("演練二　增設農業設施", "15 分鐘分組練習　｜　繳交試算式、待查事項及補正草稿。", lesson_b)]),
}


def build():
    OUT.mkdir(exist_ok=True)
    def qr(url):
        return base64.b64encode(qrcode.make(url, image_factory=SvgPathImage).to_string()).decode()
    code = qr(SITE)
    with sync_playwright() as engine:
        browser = engine.chromium.launch(executable_path=which("chromium"))
        page = browser.new_page()
        for slug, (label, items) in GUIDES.items():
            html = f'<html lang="zh-Hant-TW"><title>公所農業業務工具箱｜{label}</title><style>{CSS}</style>'
            for i, (title, sub, fields) in enumerate(items, 1):
                html += f'<section><header>公所農業業務工具箱<span>{label}</span></header><h1>{title}</h1><p class="sub">{sub}</p>'
                for j, (heading, text, path) in enumerate(fields, 1):
                    html += f'<article><b>0{j}</b><div><h2><a href="{SITE}#/{escape(path)}">{heading}</a></h2><p>{text}</p></div></article>'
                html += f'''<aside><img alt="QR Code" src="data:image/svg+xml;base64,{code}"><div>
                    <h2>掃碼開啟網站</h2>免登入，免安裝。請勿輸入個資或非公開公文。<br>
                    <a href="{SITE}">{SITE}</a></div></aside>
                    <footer>非官方整理　｜　引用前請核對主管機關正式資料與適用時點。<span>{i} / {len(items)}</span></footer></section>'''
            page.set_content(html + "</html>")
            page.emulate_media(media="print")
            assert page.evaluate("""[...document.querySelectorAll("aside")].every(a=>
                a.querySelector("img").naturalWidth && a.getBoundingClientRect().bottom < a.nextElementSibling.getBoundingClientRect().top)"""), slug
            page.pdf(path=OUT / (slug + ".pdf"), prefer_css_page_size=True, print_background=True)
        page = browser.new_page(viewport={"width": 794, "height": 1122}, device_scale_factor=2)
        page.set_content(f'<html lang="zh-Hant-TW"><title>公所農業業務工具箱｜一頁使用說明</title><style>{CSS}{QUICK_CSS}</style>'
                         + QUICK.format(code=qr(SITE), site=SITE) + "</html>")
        assert page.evaluate("""document.querySelector("aside").getBoundingClientRect().bottom
            < document.querySelector("footer").getBoundingClientRect().top""")
        page.screenshot(path=OUT / "overview.png")
        page.emulate_media(media="print")
        page.pdf(path=OUT / "overview.pdf", prefer_css_page_size=True, print_background=True)
        browser.close()


if __name__ == "__main__":
    build()
