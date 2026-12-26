# 臺灣農地農用認定與農業設施容許使用法規函釋知識庫

**Taiwan Agricultural Land Law & Knowledge Hub**

🌐 網站：https://ottoted34.github.io/taiwan-agri-land-law/

> **非官方網站聲明**：本網站為非官方農業法規及技術資訊整理平台，並非農業部或其他政府機關官方網站。資料僅供檢索與研究參考，實際法律適用及行政處分仍應以主管機關現行正式資料與個案審認為準。

## 搜尋範例

| 想查的資料 | 輸入範例 |
|---|---|
| 法規中的特定條文 | `農業發展條例第八條之一` |
| 特定日期的函釋 | `115/7/28` 或 `2026年7月28日` |
| 同時限定主題和日期 | `資材室 2026年7月28日` |

日期請加上年月日或分隔符號。單獨輸入 7 至 12 位數字時，系統會視為發文字號。範例只說明查詢方式，實際結果取決於已收錄資料。

## English overview

This independent, unofficial project helps people research agricultural land use and facility permits in Taiwan. Search in Traditional Chinese across statutes, agency interpretations and agricultural publications. Compare amendments and follow links to official sources. The site labels official, automatically inferred and manually reviewed references separately.

Municipal coverage currently includes Taichung. Check the original government documents before relying on a result. The [maintenance guide](docs/maintenance.md) explains how to check when each source last synced successfully.

## 功能

- [實務爭點庫](https://ottoted34.github.io/taiwan-agri-land-law/#/disputes) 分列農地認定與設施容許。可用白話提問、主旨、說明、文號或來源篩選函釋。
- 主旨與內文中的文號可雙向查找。相似爭點與較晚函文分開呈現，另可比對法規版本。
- [我的收藏](https://ottoted34.github.io/taiwan-agri-land-law/#/library) 支援分類、最近瀏覽、函釋與條文並列及 Word 匯出。紀錄保存在瀏覽器，無帳號同步。

- 農地農用認定與農業設施容許使用專區，依問題查核條文及函釋
- 法規、函釋交叉搜尋（關鍵字、發文字號、法規＋條號、民國／西元日期、同義詞）
- 法規全文、條文直接連結、附表官方連結、修正沿革、版本比較
- 函釋全文、官方原文連結、相關法條（官方列示／系統比對／人工確認分開標示）、效力查核資訊
- 改制前（112年8月1日前）機關對照
- 農地案件審查輔助：輸入案件事實即自動判斷相關主題，列出可能適用之法規條文（可選縣市納入地方規定）及協助判斷資料（待釐清事項、相關函釋、注意事項）
- 地方規定模組：依縣市分開收錄（目前臺中市），其他縣市顯示「尚未查核」；同仁可經 [Google 表單](https://forms.gle/UiC2xsxrAwgb5pns5) 提供，管理者審核後收錄
- 每日自動同步、每週完整比對、每月來源盤點、失敗隔離（更新紀錄保存於 `data/updates/`，不在網站公開）

## 資料來源

| 來源 | 內容 | 同步 |
|---|---|---|
| 法務部全國法規資料庫開放資料 | 法律、命令全文 | 每日 |
| 農業部農村發展及水土保持署 農地及農舍法規檢索系統 | 通案函釋、行政規則、歷史沿革、法規對應函釋 | 每日／每週 |
| 農業部 農業資料開放平臺 | 試驗研究機構出版品書目（頁尾備查） | 手動 |
| 臺中市政府主管法規共用系統 | 經審核列入之臺中市農地相關地方規定 | 每日 |
| 農業部林業及自然保育署 公文函釋 | 山坡地、林業用地、林業設施等農地相關函釋（排除各類回饋金） | 每日／每週 |
| 農業綠能發展資訊網 函釋查詢 | 農業綠能函釋（與 RMIS 重複者合併） | 每日／每週 |

完整盤點結果與限制：[docs/source-audit.md](docs/source-audit.md)、[docs/known-limitations.md](docs/known-limitations.md)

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
