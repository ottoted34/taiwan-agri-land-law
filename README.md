# 農地法規函釋資料庫

**Taiwan Agricultural Land Law and Interpretation Database** · [English](README.en.md)

查農地能不能蓋、能不能賣、能不能免稅，要翻法規、只有 PDF 的附表，和散在各機關網站的數千份函釋，還要自己確認函釋後來有沒有停止適用。這個專案把它們放在一起，用白話就能查，並標明每筆的來源。

🌐 網站：https://ottoted34.github.io/taiwan-agri-land-law/

> **非官方網站聲明**：本網站為非官方農業法規及技術資訊整理平台，並非農業部或其他政府機關官方網站。資料僅供檢索與研究參考，實際法律適用及行政處分仍應以主管機關現行正式資料與個案審認為準。

[![測試](https://github.com/ottoted34/taiwan-agri-land-law/actions/workflows/tests.yml/badge.svg)](https://github.com/ottoted34/taiwan-agri-land-law/actions/workflows/tests.yml)
[![部署](https://github.com/ottoted34/taiwan-agri-land-law/actions/workflows/deploy.yml/badge.svg)](https://github.com/ottoted34/taiwan-agri-land-law/actions/workflows/deploy.yml)
[![授權 MIT](https://img.shields.io/badge/code-MIT-245a3a)](LICENSE)

## 承辦同仁快速開始

[承辦專區](https://ottoted34.github.io/taiwan-agri-land-law/#/desk) · [表件中心](https://ottoted34.github.io/taiwan-agri-land-law/#/forms) · [查核清單](https://ottoted34.github.io/taiwan-agri-land-law/#/quality) · [縣市比較](https://ottoted34.github.io/taiwan-agri-land-law/#/regions)

| 要做的事 | 從這裡開始 |
|---|---|
| 依承辦業務找工具與法規 | [業務總覽](https://ottoted34.github.io/taiwan-agri-land-law/#/work)，涵蓋農用證明、容許、農舍、災害、違規查報等 18 項 |
| 查常被問的問題 | [常見問題](https://ottoted34.github.io/taiwan-agri-land-law/#/faq) 20 題，附條文與函釋原文 |
| 查設施面積、高度與條件 | [設施附表](https://ottoted34.github.io/taiwan-agri-land-law/#/annex) |
| 查後函是否只停止部分說明 | [函釋查核清單](https://ottoted34.github.io/taiwan-agri-land-law/#/quality) 選「部分停止」，核對原句、後函及官方來源 |
| 比對地方規定 | [縣市法規](https://ottoted34.github.io/taiwan-agri-land-law/#/regions) 展開「跨縣市查待核正文」，可查條文並下載核對工作單 |
| 查分管契約與違規切結 | [共有土地](https://ottoted34.github.io/taiwan-agri-land-law/#/land/shared) 的原函、官方下載頁及持分試算 |
| 核對設施規模 | [經營計畫](https://ottoted34.github.io/taiwan-agri-land-law/#/permit/plan) 的附件及事實清單 |
| 合計多筆土地與設施面積 | [設施占地比例試算](https://ottoted34.github.io/taiwan-agri-land-law/#/area-check)，核對跨地號分配、占比與上限差額，可列印及匯出 JSON |
| 用圖檔量面積與重疊範圍 | [地籍套繪量測](https://ottoted34.github.io/taiwan-agri-land-law/#/overlay)，以地段地號找到土地後，在航照上畫線量長度、畫圖形量面積，也可匯入 GeoJSON、KML |
| 審查設施容許案件 | [容許使用審查工作單](https://ottoted34.github.io/taiwan-agri-land-law/#/permit-review)，逐項記錄證據與判定，產生補正通知、現勘單及簽稿草稿 |
| 現勘拍照與製作附件 | [現勘照片紀錄](https://ottoted34.github.io/taiwan-agri-land-law/#/survey)，照片編號、位置、方向與 Word 附件 |
| 整理天然災害申報案件 | [災害勘查助手](https://ottoted34.github.io/taiwan-agri-land-law/#/disaster)，匯入 Excel、分組勘查、找出重複與異常 |
| 辦新人訓練 | [一頁使用說明](web/public/guides/overview.pdf)、[操作手冊](web/public/guides/manual.pdf)、[實作教材](web/public/guides/training.pdf) |
| 導入內網或下載資料 | [離線版與 JSON 資料包](https://github.com/ottoted34/taiwan-agri-land-law/releases/latest)、[內網部署及 JSON v1](docs/deployment.md) |
| 回報及維護 | [協作流程](CONTRIBUTING.md)、[資安通報](SECURITY.md)、[版本紀錄](CHANGELOG.md) |

免登入，無需 API 金鑰。使用共用設備請先開啟共用電腦模式。請勿輸入地號、姓名或未公開公文，案件工具試辦階段請用虛構案件。收錄範圍以公開來源為限，縣市目錄與申辦連結仍須查核適用性。

![首頁提供農用認定、設施容許及函釋檢索](docs/home.png)

## 搜尋範例

| 想查的資料 | 輸入範例 |
|---|---|
| 法規中的特定條文 | `農業發展條例第八條之一` |
| 白話問題 | `農舍可以賣嗎`、`農地蓋圍牆` |
| 設施規定 | `資材室面積上限`、`雞舍` |
| 特定日期的函釋 | `115/7/28` 或 `2026年7月28日` |
| 同時限定主題和日期 | `資材室 2026年7月28日` |

日期請加上年月日或分隔符號。單獨輸入 7 至 12 位數字時，系統會視為發文字號。範例只說明查詢方式，實際結果取決於已收錄資料。

## 功能

- [實務爭點庫](https://ottoted34.github.io/taiwan-agri-land-law/#/disputes) 分列農地認定與設施容許。可用白話提問、主旨、說明、文號或來源篩選函釋。
- 主旨與內文中的文號可雙向查找。相似爭點與較晚函文分開呈現，另可比對法規版本。
- [我的收藏](https://ottoted34.github.io/taiwan-agri-land-law/#/library) 支援分類、最近瀏覽、函釋與條文並列、Word、ODT 匯出及列印另存 PDF。紀錄保存在瀏覽器，無帳號同步。
- 農地農用認定與農業設施容許使用專區，依問題查核條文及函釋
- 法規、函釋交叉搜尋（關鍵字、發文字號、法規＋條號、民國／西元日期、同義詞）
- 最近更新：近一年修正的法規與發布的函釋，可比對修正前後條文
- 常見問題：20 題白話重點，附條文、附表與函釋原文
- 設施附表速查：容許辦法附表一至五的面積、高度、條件與可申請用地
- 法規全文、條文直接連結、附表官方連結、修正沿革、版本比較
- 函釋全文、官方原文連結、相關法條（官方列示／系統比對／人工確認分開標示）、效力查核資訊
- 改制前（112年8月1日前）機關對照
- 農地案件審查輔助：輸入案件事實即自動判斷相關主題，列出可能適用之法規條文（可選縣市納入地方規定）及協助判斷資料（待釐清事項、相關函釋、注意事項）
- 地方規定模組：依縣市分開收錄（目前臺中市、臺南市、高雄市），其他縣市顯示「尚未查核」；同仁可經 [Google 表單](https://forms.gle/UiC2xsxrAwgb5pns5) 提供，管理者審核後收錄
- 每日自動同步、每週完整比對、每月來源盤點、失敗隔離（更新紀錄保存於 `data/updates/`，不在網站公開）

## 資料來源

| 來源 | 內容 | 同步 |
|---|---|---|
| 法務部全國法規資料庫開放資料 | 法律、命令全文 | 每日 |
| 農業部農村發展及水土保持署 農地及農舍法規檢索系統 | 通案函釋、行政規則、歷史沿革、法規對應函釋 | 每日／每週 |
| 農業部 農業資料開放平臺 | 試驗研究機構出版品書目（頁尾備查） | 手動 |
| 臺中市、臺南市、高雄市政府主管法規共用系統 | 經審核列入之農地相關地方規定 | 每日 |
| 農業部林業及自然保育署 公文函釋 | 山坡地、林業用地、林業設施等農地相關函釋（排除各類回饋金） | 每日／每週 |
| 農業綠能發展資訊網 函釋查詢 | 農業綠能函釋（與 RMIS 重複者合併） | 每日／每週 |

完整盤點結果與限制：[docs/source-audit.md](docs/source-audit.md)、[docs/known-limitations.md](docs/known-limitations.md)

## 資料怎麼確保可信

- 每日同步、每週完整比對。來源斷線或格式異常時保留前一版。
- 一筆一檔存於 git，每次變動都能查回和還原。
- 官方列示、系統比對、人工確認分開標示。系統不認定函釋是否有效，人工查核須兩位不同的人並附政府來源。
- 常見問題與附表的引文逐字核對，來源變動時標示待更新。
- 含個人聯絡方式的資料不收錄。

## 使用資料

免帳號、免金鑰。可用 [JSON 介面](https://ottoted34.github.io/taiwan-agri-land-law/data/api/v1/index.json)，或下載 [JSON 資料包與離線版](https://github.com/ottoted34/taiwan-agri-land-law/releases/latest)。說明見[部署文件](docs/deployment.md)。

## 文件

- [架構](docs/architecture.md)｜[資料結構](docs/data-schema.md)｜[授權](docs/data-licenses.md)｜[更新政策](docs/update-policy.md)｜[部署](docs/deployment.md)｜[維護手冊](docs/maintenance.md)｜[Google 表單評估](docs/google-form.md)｜[已知未收錄函釋](docs/known-missing-interpretations.md)

## 開發

```bash
pip install -r requirements.txt
python -m pytest tests                       # 後端測試
cd scripts && python -m agrilaw.cli sync --mode daily   # 需可連線官方網站
python -m agrilaw.cli build                  # 產生 web/public/data
cd ../web && npm ci && npm test && npm run dev
```

## 授權

程式碼 MIT。資料授權處理見 [docs/data-licenses.md](docs/data-licenses.md)。
