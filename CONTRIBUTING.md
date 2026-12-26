# 一起維護農地法規函釋知識庫

## 承辦同仁提供資料

先到[查核清單](https://ottoted34.github.io/taiwan-agri-land-law/#/quality)，優先查農用認定與設施容許兩辦法。點入公文核對官方網址、文號、發文機關、日期、本文及後續文件，再由[補充與勘誤](https://ottoted34.github.io/taiwan-agri-land-law/#/contribute)產生文字摘要。對外收件沿用既有 Google 表單，僅限相符欄位，請勿勉強套用未開放的類別。網頁不會代為送出。

只接受可由第三人自行查證的官方公開資料。刪去姓名、地號、地址、電話、承辦人資訊及可反推當事人的細節。不得上傳機關內部函文、簽辦案或未經授權的附件。無公開來源者只保留在機關內依規處理。[公開議題表單](https://github.com/ottoted34/taiwan-agri-land-law/issues/new?template=usage.yml) 僅供功能問題與一般建議，請勿貼案件。

地方查核可至[縣市法規](https://ottoted34.github.io/taiwan-agri-land-law/#/regions)下載單一或全部縣市查核表，依官方入口逐項比對。網頁無法連線時仍須向原機關確認，請勿直接記為查無規定。

## 維護及複核

1. 收件人檢查可公開性、來源與重複資料。第三方轉述、課程摘錄和引述僅供追查。個資或權限問題依 [SECURITY.md](SECURITY.md) 處理。
2. 比對官方發布與轉載，確認相同文號、日期、本文，記錄適用地區、法規版本與異動原因。地方全文須按[維護手冊](docs/maintenance.md)建立來源和審核紀錄。不要把目錄或問答升為已審核法規。
3. 引文推得的日期不直接寫入原函。若原始資料漏載，應保留第二來源及交叉核對方法，調整匯入程式並加回歸測試。後續函提及前函仍須核對語境。
4. 人工效力查核填入 config/relations/manual.yaml 的 validity。必填 docno、date、status、basis、evidence、confirmed_by、confirmed_at、reviewed_by、reviewed_at。須兩位不同的查核者分別閱覽官方 HTTPS 原文，確認適用要件、例外與後續處理，再以同意公開的維護帳號和西元日期記錄。程式只能檢查欄位、帳號差異與日期，不能替代審核。意見不同時保留待核。更正需於 PR 說明原判定、理由及證據。
5. 資料變更經測試、複核、合併後確認線上狀態並記錄版本。每月抽查兩辦法缺日期與可能停止案件，依查核清單下載 JSON 交接。撤銷或清除既有人工判定時先重新計算衍生資料，再建置核對狀態。
6. 未公開授權或無法確認的內容不發布。資料與程式授權分見 [資料授權](docs/data-licenses.md) 及 [LICENSE](LICENSE)。

## 開發與交接

使用 Python 3.12 與 Node.js 22，從新分支提出小範圍修改。請附可重現的合成測試案例、影響頁面與測試結果。不要提交快取、執行憑證、診斷原始檔或表單回覆。資料同步由既有工作流程管理。

```bash
python -m pip install -r requirements.txt
python -m pytest -q tests
(cd scripts && python -m agrilaw.cli build)
(cd web && npm ci && npm test && npm run build)
python scripts/package_release.py /tmp/agri-release
```

另安裝 playwright 並備妥 Chromium，可用 scripts/tools/check_offline.py 測試解壓目錄。重新製作教材另需 qrcode 與 Noto Sans CJK TC，執行 scripts/tools/make_guides.py。測試新頁面時請同時操作手機寬度、鍵盤、深淺色、空資料、共用模式及列印。

建議試辦以一個公所、一個縣市主管單位為起點。以分管契約及增設資材室兩個虛構案例，記錄找原函所需時間、能否指出適用版本、查不到的表件及無障礙問題。只彙整匿名結果，不記錄真實案件或人員名單。
