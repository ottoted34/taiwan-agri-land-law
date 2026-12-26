# 部署

## 一次性設定（Repository 擁有者在 GitHub 網頁操作）

1. Settings → General → Danger Zone → Change visibility → **Public**（公開 Repository 才能免費使用 Actions 與 Pages）。
2. Settings → Pages → Build and deployment → Source 選 **GitHub Actions**。
3. Settings → Actions → General → Workflow permissions 維持預設即可（各工作流程已自行宣告最小權限）。

## 部署流程

- 程式或設定變更推送到 `main` 時，`deploy` 工作流程自動建置部署。
- 資料更新流程（update-laws、update-technical、source-audit）在提交資料後，以 `workflow_call` **直接呼叫** `deploy`，不依賴 `GITHUB_TOKEN` 推送事件觸發（該類推送不會觸發其他工作流程）。
- 部署後自動讀取線上 `data/manifest.json` 驗證新版本已上線。
- 建置失敗時不部署，網站維持上一版。

網址：`https://ottoted34.github.io/taiwan-agri-land-law/`

# 離線、內網與資料交換

## 個人離線查詢

由 [發行頁](https://github.com/ottoted34/taiwan-agri-land-law/releases/latest) 下載 agri-offline.zip 和 SHA256SUMS。以 PowerShell 的 `Get-FileHash .\agri-offline.zip -Algorithm SHA256` 或 Linux 的 `sha256sum agri-offline.zip` 核對對應值。雜湊可檢查傳輸完整性，請同時確認發行來源。完整解壓縮並開啟 **offline.html**。不需要伺服器、Python、外部字型或 API 金鑰。若機關政策禁止本機指令碼，交由資訊單位部署內網版。

查詢、工作紙、本站表件和教材可離線使用。外站原文、官方附件、Google 表單及版本下載需連網。本機檔案的儲存行為依瀏覽器而異。匯出會列出公開站網址，不含本機檔案路徑。請用共用電腦模式，避免輸入個案資訊。

## 內網靜態站

1. 資訊單位確認授權、資安政策與來源。把解壓後的 index.html、assets、data、guides、forms 與授權文件放在同一個獨立的 HTTPS 網站目錄。內網版不需要 snapshot.js 和 offline.html。請勿發布 git 目錄、設定、診斷檔或回報資料。
2. Nginx 或 IIS 可直接供應靜態內容。預設文件選 index.html，停用目錄瀏覽，設定 JSON、JavaScript、CSS、PDF、DOCX 的 MIME 類型。網址以斜線結尾。雜湊路由無需重寫，支援子目錄。
3. 建議 index.html 與 data 設定 Cache-Control 為 no-cache，並設定 Referrer-Policy 為 no-referrer。限制存取紀錄權限及保存期間。若共用同一來源，其他應用程式也可能讀取瀏覽器儲存資料，建議獨立網域。
4. 試開 #/desk、#/forms，搜尋「分管契約」，點入原函、匯出 ODT 並核對日期。每月臺北時間 2 日 05 時 50 分排程建置新版，亦可手動啟動 release。先在測試目錄驗證，再整批切換，保留上一版供回復。內網與離線版本均不會自行連外更新。

## 唯讀 JSON v1

入口為 [data/api/v1/index.json](https://ottoted34.github.io/taiwan-agri-land-law/data/api/v1/index.json)。JSON 資料包內路徑相同。目錄列出版本、建置時間、提交、數量、結構檔及相對於目錄的資源路徑。無帳號、查詢參數、寫入及即時效力認定。建議一次下載，於本機查詢。批次使用請下載 agri-json.zip，無須逐篇請求網站。

```js
const base = new URL("https://ottoted34.github.io/taiwan-agri-land-law/data/api/v1/index.json")
const {resources} = await (await fetch(base)).json()
const rows = await (await fetch(new URL(resources.letters, base))).json()
const item = rows.find(r => r.s.includes("分管"))
if (item) {
  const path = resources.letter.replace("{id}", encodeURIComponent(item.id))
  console.log(await (await fetch(new URL(path, base))).json())
}
```

索引 id 對應全文。no 為文號，s 為主旨，c 為收錄內文，d 為西元日期或 null，yh 為推估年。ag 可能含推定說明。kind 表示來源層級，fl 為警示，rel 依序列法規、條次與關聯方式。v 的代碼由 manifest.validity_labels 解釋。verified 只表示有效力複核紀錄。priority 表示與兩辦法有關的非課程資料。dating 只列引文日期與來源 ID，conflict 為衝突提示，不能用於填補 d。law 的 versions 若有全文可依 revision 取歷史版本。v1 可增欄位，破壞相容性時另開目錄。適用範圍及權利請見 data-licenses.md。
