# 維護手冊（給非程式人員）

所有操作都在 GitHub 網頁完成：https://github.com/ottoted34/taiwan-agri-land-law

## 1. 如何確認資料有持續更新

- 打開網站首頁，看「最後成功同步」時間；正常情況應在 1 天內。
- 更新紀錄**不公開在網站**（2026-10-30 擁有者決定），只在 GitHub 查看：Actions 頁面列出每次執行結果；Repository 的 `data/updates/runs/` 有每次作業完整紀錄（各來源新增、異動、失敗數與錯誤訊息），`data/metadata/source-status.json` 有各來源最近成功時間。
- 若任一每日連線來源超過 50 小時未成功，或農村水保署函釋超過 8 天未取得完整列表，watchdog 會在 GitHub 開一個標題為「資料同步逾時警示」的 Issue，GitHub 會寄 Email 通知 Repository 擁有者。
- watchdog 也會查看 `afa-review`、`source-audit`、`release` 最近一次執行。失敗時開立「排程工作失敗警示」Issue，同一次執行只通知一次。處理完請自行關閉 Issue。
- Dependabot 每月檢查網站小版本與 Actions 並開 PR，測試通過後再合併。網站套件跨大版本不自動開 PR，由維護者另行評估。Python 套件由 CI 的 `pip-audit` 檢查弱點。

## 2. 如何查看更新失敗原因

1. GitHub → `data/updates/runs/` → 開啟該次日期的檔案，`errors` 為錯誤訊息。
2. 或 GitHub → Actions → 點選失敗（紅色 ✗）的執行 → 點 `sync` → 展開紅色步驟。
3. 常見原因：官方網站維護中、改版（解析不到資料）、連線逾時。前兩者會自動保留舊資料，等官方恢復即可；若連續多日失敗，可能是官方改版，需要修改 `scripts/agrilaw/collectors/` 對應程式。

### RMIS 只有部分來源失敗時

先看該次紀錄內的 `rmis-laws`（法規目錄）和 `rmis-interpretations`（函釋列表）。兩者共用同一主機的 robots.txt 檢查結果。每日、每週和每月作業會先保存紀錄，再以來源狀態、錯誤及拒收筆數判斷是否失敗。部分失敗不會推進該來源的成功時間。可核對各來源的 `status` 和 `errors`。

| 錯誤訊息 | 處理方式 |
|---|---|
| `robots.txt rule` | 目前路徑受規則限制。保留舊資料，等規則變更或洽詢官方開放資料管道。 |
| `robots.txt HTTP 401` 或 `403` | 執行環境無法取得規則。該次停止讀取該站資料。 |
| `robots.txt unreachable` | 檢查後方的 HTTP 狀態或連線錯誤。系統重試後仍無法確認規則，就暫停該站本輪同步。 |
| `法規目錄僅解析到` | 先人工查看官方目錄是否維護中，再核對頁面欄位及解析程式。 |

判斷是否恢復時，以後續排程中各來源的成功時間及比對結果為準。單次手動開啟網站只能確認當下的連線狀況。

## 3. 如何手動重跑

GitHub → Actions → 左側選 **update-laws** → 右側 **Run workflow** → mode 選 `daily`（快速）、`weekly`（完整列表比對）或 `full`（全部重抓，約 1 小時）→ Run。
技術資料選 **update-technical**；來源盤點選 **source-audit**；只想重新部署網站選 **deploy**；評估新來源（robots、頁面格式）選 **diagnose** 並在 `probe` 欄填網址。

## 4. 如何新增一個農業改良場來源

若該場在農業資料開放平臺有出版品資料集：
1. 在 https://data.moa.gov.tw 找到資料集，記下網址中的代碼（如 `open_detail.aspx?id=740` 的 `740`）。
2. 編輯 `config/sources/technical_datasets.yaml`，在 `datasets:` 下新增一行：
   `- {unit_id: "代碼", title: 資料集名稱, agency_id: 機關代碼, series: 刊物名稱}`（機關代碼見 `config/agencies/agencies.yaml`）。
3. 存檔（Commit changes）。下次 update-technical 執行即會收錄。

手動執行 full 同步時會重新搜尋平臺目錄，結果記在 `data/metadata/datamoa-catalog.json`；若誤收不相關資料集，把代碼加入同檔案的 `exclude:`。

其他型式（網站 HTML、RSS）需新增一個 collector 程式（參考 `collectors/datamoa.py`）並在 `sync.py` 的 `PLANS` 與 `run_source` 登錄，同時更新 `config/sources/registry.yaml`。

## 5. 地方規定（縣市）

地方規定依縣市分開收錄，設定檔為 `config/local/counties.yaml`。網站「法規」頁與「案件審查輔助」之縣市選單依此檔產生：`checked: false` 的縣市一律顯示「尚未查核」。

### 5-1. 地方規定審核流程（收錄前必經）

其他縣市同仁可在網站「資料來源」頁按「提供地方規定」，以 Google 表單提供（https://forms.gle/UiC2xsxrAwgb5pns5；設定建議見 `docs/google-form.md`，網址設於 `web/src/pages/Sources.tsx` 的 `GOOGLE_FORM_URL`）。回應只有表單擁有者看得到。**任何地方規定都必須經管理者審核才收錄**：

1. **確認無個資**：若回應含姓名、電話、身分證字號、地號或個案資料，處理完即刪除該筆回應（表單「回覆」頁與試算表都要刪）。
2. **核對官方網址**：網址須為政府機關網域（`gov.tw`），且頁面可看到法規全文或發布令。非官方來源（新聞、部落格、私人整理）一律不收。
3. **核對內容**：名稱、發布／修正日期、發文字號、施行日期與官方頁面一致；確認是否仍有效（未廢止、未停止適用）、是否有更新版本。
4. **判斷相關性**：限與農地農用、農業設施容許使用、農地變更使用、農舍、填土等本站主題直接相關者。
5. **決定收錄方式**：
   - 該縣市法規系統屬「主管法規共用系統」（網址含 `LawContent.aspx?id=GL…`），且 robots.txt 未限制：在 `counties.yaml` 該縣市下設 `law_system`、`source_id: local-縣市英文`、`auto_sync: true`、`checked: true`，並在 `laws:` 新增一筆（見下方範例）。不確定 robots 或頁面格式時，先執行 Actions → **diagnose**，在 `probe` 欄填入法規網址，結果在 `diagnostics` 分支的 `probe-report.json`。
   - 無法自動擷取者（robots 不允許、格式不同、只有 PDF）：設 `checked: true`、`auto_sync: false`，人工建立 `data/laws/<縣市代碼>-<編號>.json`（格式同 `data/laws/TXG-GL000357.json`，須含 `county`、`official_url`、`sources`），並在 `review` 欄註明人工輸入日期與核對人。
6. **留下審核紀錄**：在該筆設定填 `reviewed_by`（單位或職稱即可）、`reviewed_at`、`basis`（核對之官方頁面）、`issue`（選填：審核紀錄連結，或「Google 表單第 N 筆回應」）。網站法規頁會顯示審核紀錄。
7. **回寫試算表**：在回應試算表填審核狀態（收錄／不收錄）與理由；不收錄者可將法規代碼加入該縣市 `rejected:`，候選清單即不再列出。表單未收集聯絡方式，如需回覆提供者，請以機關內部管道聯繫。

```yaml
      - law_system_id: GL000357          # 官方網址 id= 後面的代碼
        name: 臺中市申請農業用地作農業設施容許使用審查要點
        topics: [material_room, greenhouse]   # config/topics/topics.yaml 之 legal_topics
        scenarios: [material, greenhouse, local] # 案件審查輔助情境 id（web/src/lib/scenarios.ts）
        reviewed_by: ○○縣政府農業處
        reviewed_at: 2026-11-01
        basis: 臺中市法規查詢系統法規內容頁（府授農地字第1130041756號令修正）
        issue: Google 表單第 12 筆回應
```

存檔後下次 update-laws（每日）即會擷取；要立即生效可手動執行 update-laws（mode `daily`）。

### 5-2. 系統自動列出之候選

自動同步之縣市，每次同步會讀取 `candidate_categories` 分類頁，把名稱含 `candidate_keywords` 且尚未收錄、未拒絕之法規寫入 `data/metadata/local-candidates.json`，網站「資料來源」頁亦會列出。**候選不會自動上線**，須依 5-1 審核後加入 `laws:`。

### 5-3. 移除或更正

- 不再收錄：自 `laws:` 移除該筆、加入 `rejected:`，並刪除 `data/laws/<代碼>-<編號>.json` 及 `data/laws/versions/<代碼>-<編號>/`。
- 官方已廢止：系統會依官方頁面標示更新狀態；仍保留紀錄供查核舊案。
- 地方規定只適用於該縣市，網站與案件輔助均會標示縣市，不得視為全國適用。

## 6. 如何修正錯誤函釋資料

函釋內容來自官方系統，每次同步會以官方內容覆蓋。若官方內容本身有誤，請勿直接改資料檔，改用：
- 錯誤關聯：在 `config/relations/manual.yaml` 的 `relations:` 新增人工確認關聯並附依據。
- 解析錯誤（本站程式問題）：開 Issue 說明官方網址與錯誤之處。

## 7. 如何處理停止適用函釋

在 `config/relations/manual.yaml` 的 `validity:` 新增：
```yaml
  - {docno: 農企字第1000143240號, date: 2011-07-19, status: ceased, basis: 農業部XXX年X月X日農XX字第XXXX號函停止適用, evidence: https://官方網址, confirmed_by: 承辦人, confirmed_at: 2026-11-01}
```
`status` 可為 `ceased`（停止適用）、`revoked`（廢止／撤回）、`amended_by_later`、`possibly_affected`、`needs_review`、`no_known_cessation`。必須附官方依據網址。存檔後下次同步或手動執行 deploy 即生效。

- 官方頁面未載發文日期的函釋也可登錄。`date` 填查核者核對後的原函日期，並加填 `date_basis` 說明日期出處（例如「核對原函影本」）。年度須與文號推估年度一致，文號在站內須唯一。網站仍顯示官方頁面未載日期，另列查核日期與出處。
- 只停止部分說明時，`status` 用 `amended_by_later`，並在 `basis` 寫明停止哪一點、哪些仍可參考。

## 8. 如何回復上一個正確版本

所有資料都在 git 版本控制中：
1. GitHub → 檔案頁面 → History → 找到正確版本的 commit。
2. 對該資料更新 commit 使用 **Revert**（或請熟悉 git 的人執行 `git revert <commit>`），推送後執行 deploy。
3. 被隔離的批次資料在 `data/quarantine/`，確認無誤才需處理，平時可忽略。

## 9. 如何確認公開網站沒有使用過時資料

- 首頁「最後成功同步」時間；GitHub `data/updates/runs/` 最新一筆。
- 網站資料檔 `data/manifest.json` 的 `built_at` 為建置時間。
- 每筆法規頁顯示「本站最後查核」；每筆函釋頁顯示「最後確認」。

## 10. 仍需人工判斷的事項

- 函釋是否仍可援用（效力）、是否適用於個案。
- 系統比對之法規關聯是否正確。
- 地方規定之審核收錄（見第 5 節）與候選清單之審核。
- 無法自動擷取之機關資料（農糧署、試驗研究機構官網）。
- 修法後過渡條款、施行日期之判斷。
- 案件審查輔助產出之草稿內容。

## 排程被 GitHub 停用怎麼辦

公開 Repository 60 天無活動時，GitHub 可能停用排程。本專案每次同步都會提交更新紀錄，正常運作下不會停用；watchdog 亦會嘗試重新啟用。若仍被停用：Actions → 選該工作流程 → 按上方 **Enable workflow**。GitHub 不保證排程永久執行，請定期查看首頁同步時間。

## 自架 runner（選用）

試驗研究機構官網自海外主機無法連線。若日後要直接擷取，可在國內電腦安裝 GitHub self-hosted runner，並在工作流程 `runs-on` 改用該 runner。此項需要使用者提供主機，未預設啟用。

## 農糧署引文追查與地方附件試查

- 網站 `#/afa` 會從函釋索引找出主旨或內文提到農糧署的其他公文，並將農糧字頭與農授糧字的引文連回同文號紀錄。主旨或內文提及農糧署不代表農糧署發文。相同文號可能有多筆資料，請核對日期與主旨。
- RMIS 每日保留最新三頁，另按臺灣日期輪查最多十頁歷史列表。若總計 174 頁且每天成功執行，一輪需 18 天。每日輪查不判定舊資料消失。全列表遇空白、重複或中途短頁時，連續三頁異常即暫停該輪，依次等候 15、45、120 秒後續查缺頁。仍未完成時保留原清冊，在 12 小時後的下一次日查重跑完整列表。
- 查看 `data/metadata/source-status.json` 的 `last_full_listing` 判斷列表是否完整，`listing_retry_after` 是下次可補查時間。列表完整仍可能有單筆明細失效，須另核對錯誤及官方原文。
- GitHub Actions 的 `afa-review` 每週三臺灣時間 05:15 排程，亦可手動執行。從 `config/local/counties.yaml` 中已開啟自動同步的地方法規及 `config/local/review.yaml` 的官方目錄連結出發，每頁最多追查十個同站相關連結，深度一層。檢查結果存為 30 天的工作流程附件，不自動發布。工作失敗時也請檢查報告的 error 欄。
- 本機需有 Python 相依套件、Poppler、Tesseract 和 chi_tra、eng 語言資料。在 scripts 目錄執行 `python -m agrilaw.afa_review`，或以 `python -m agrilaw.afa_review --local /path/to/file.pdf` 離線查核公開附件。單檔上限 20 MB、80 頁，中文文字不足且未找到文號的頁面會嘗試 OCR。混合頁、手寫、中文數字或低解析度可能漏字，須人工複核。
- 報告的 indexed 只表示文號在既有索引中出現，可能僅有課程摘要。針對新線索，先核對原件、發文者、日期、文號及附件，再確認可公開範圍和個資遮蔽。報告不包含原文，不可直接匯入函釋庫。

## 縣市目錄與引文複核

- 每週 `afa-review` 先執行 `inventory`，依 `config/local/portals.yaml` 逐站檢查 22 縣市法規入口，並檢查司法院、農業部、新北市的裁判及訴願查詢入口。僅在支援的法規共用系統追查農業類別。連線失敗、robots.txt 不允許或頁數上限都可能造成缺漏。工作完成不代表每站都成功。
- 下載 `inventory` 附件查閱 `inventory.json`。檢查各站的 error、pages、candidates、verified 及 missed，逐一核對新增、改名、修正及停止適用。網站縣市政府入口來自 `governments.yaml`，法規查詢入口及查核日期參考 `inventory.yaml`。經查證後才更新目錄與排除清單。2026-12-22 實測可讀取 9 個法規入口，臺南、高雄、南投共列出 14 個待查連結。目錄不會自動變更 counties.yaml 的查核及同步設定，全文收錄另依地方規定審核流程。
- 接著 `candidates` 檢查設定的 HTML 及附件。報告 `afa-review.json` 記下來源、頁次、辨識方法與文號，含回饋金的頁面不列文號。兩份報告在工作流程保留 30 天，不會把 OCR 文字或未確認的函文發布到網站。
- 網站 `#/afa?group=pending` 可篩選、下載僅見引用與講義摘錄的文號和出處。法規沿革中的修正令及格式修正函分列。講義索引依文號及日期比對課程清單，同一文號可能見於多份講義。裁判與訴願專區依站內公文引文建立，須向原機關查證全文及確定情形。

## 本機文件初篩

在已安裝前述工具的電腦，將文件存放於專案以外的受控目錄。在 scripts 目錄執行下列指令，路徑改為本機檔案。

```sh
python -m agrilaw.private_review /path/to/letter.pdf /path/to/letter.docx
```

支援 PDF、DOCX、JPG、PNG 及 UTF-8 TXT。工具只在本機讀取與比對文號，不會上傳、寫入資料庫或自動發布。依輸入次序輸出檔案編號、頁次、辨識方式、日期線索、個資警示與候選文號。PDF 可能有文字及 OCR 兩筆。DOCX 只讀文件本文，不解析內嵌掃描圖，頁次以 1 顯示。日期與文號可能來自引文，個資提示也可能漏判。請勿將文件或輸出提交至公開儲存庫，採用前須逐筆查驗來源與公開範圍。

## 法務部備援、地方公告與引用文件

- 每日更新先取法務部法律、命令的 JSON 壓縮檔。下載或格式異常時，該類別會改讀官方 XML，遵守相同的存取規則。XML 的條文欄名為 `ArticleConctent`。若修正日期比站內版本舊或缺少原有日期，保留站內版本。兩種檔案都未能取得時，缺漏名稱僅標為待核對。查看 `#/sources` 可區分最近檢查、部分完成與最近完整比對。
- 2026-12-23 已用法務部「相關網站」核對 22 個縣市入口，更新 6 個路徑。臺北市可讀取後合計 10 個目錄曾讀取成功。能讀取入口不代表已查核法規，也不代表其餘 12 站不能用一般瀏覽器開啟。
- `afa-review` 每週另取法務部「地方法規」最新 10 頁公告，按縣市法規網域與農地、農業設施相關詞篩選，排除回饋金。下載 inventory 附件中的 `central.json` 查閱 routes、pages、last_page、news 和 errors。公告僅供查找，應另核對實際生效日期、修正內容及是否廢止。
- 手動執行時勾選 `links_only`，可回溯最多 80 頁公告、重查未確認的地方入口，並比較官方 XML 與站內版本，結果在 `central.json` 的 checks、xml。此模式不執行 PDF 試查及正式同步。
- 每週 PDF 試查增加與農糧、農業設施或容許使用相關的林保署引用公文。報告中的 cited 表示站內已出現該字號。初查後，已核實附件連結可依引用來源鍵、文號及官方網址登記於 `config/relations/citation_pdfs.yaml`。待查清單只採用緊鄰文號、年月日完整的引文日期，請仍以原函核對。
- 從公告報告挑選與本站相關的項目，將縣市代碼、公告日期、標題、異動摘要及官方網址填入 `config/local/announcements.yaml`。網站會在所屬縣市分列公告和查核過的全文，不會將公告自動帶入審查依據。

### 縣市農業局處及引文追查

- 每週三臺灣時間 05:15 的 `afa-review` 會一併執行 `departments`。手動執行可勾選 `departments` 單查這組來源。歸檔 `departments.json` 保留 30 日，與每日正式資料同步分開。
- 在 `config/local/agriculture.yaml` 依縣市新增已核對的申辦頁，填寫顯示標題、官方網址與預期出現的關鍵字 `marker`。來源頁出現改版或連線失敗會列入報告。下載限同站或列在 `agriculture.py` 的指定附件主機，每頁最多 30 個連結，附件 20 MB 以內。PDF 最多 80 頁，文字稀少時另做中文 OCR。DOC、DOCX、ODT、PPTX 只查文字，內嵌圖片需另核。相同網址在同縣市只讀一次。
- 報告分別列出已收錄、講義、引文、法規沿革及新線索。已比對發布令或公告的項目另外註記法規代碼，保留原文號。僅流水號相符的項目另列 `serial_only`，須核對字頭、發文機關及日期。查無符合項目不代表未發函。回饋金排除，附件與 OCR 結果不會直接寫入網站。
- `web/src/lib/afaTrace.ts` 的追查方向以來源文號、被引文號及原文片段共同核對。請保留轉函、詢問、回覆、附件與副本等差別，縣市名稱只作查找線索。相同文號、主旨和內容且日期無衝突的來源頁合併展示，下載清單仍保留各頁連結。中文數字僅在文號比對時換算，保留摘錄字形。引文日期較來源頁晚時請查明是否併刊。

### 技術書目來源暫時中斷

技術書目只保留頁尾入口，停止每週及每月書目同步。手動執行 update-technical 時先查農業資料開放平臺。所有資料集都連線失敗時，才按 technical_datasets.yaml 的 directory_ids 向 data.gov.tw 核對各資料集名稱、代碼及 JSON 下載連結，並校驗已保存的書目內容與各資料集是否有可用紀錄。目錄只能驗證資料集，不能確認各篇出版品的異動。

全部核對通過會在 Actions 發出警告，執行紀錄標示 partial_failure，來源標示 catalog_only。上次成功日期及完整比對日期不會前移。若目錄失聯、項目不符、全部回傳空清單或快取損壞，保留失敗紀錄並讓工作失敗。可手動重跑 update-technical，確認來源狀態恢復 ok 後再視為完整同步。

### 函釋搜尋、引用與延伸追查

- 白話拆詞在 web/src/lib/research.ts，雙向延伸詞在 config/synonyms/search_synonyms.yaml。爭點在 web/src/lib/disputes.json，依 review.ts 的情境代碼分組。每項的檢索詞在所屬法規脈絡內採任一符合，請用真實文件核對命中品質。
- 每次建置由 citation_index.py 重建雙向追查所需的文號連結，保留同文號的多筆資料。效力查核沿用原有獨立程序。歷史版本有缺時不能直接推定發文日的適用條文。
- afa-review 每週增加 public-leads 工作。手動勾選 leads_only 可單獨執行。比對 22 縣市政府及法規入口、農業局處、地方公告、裁判及訴願公開入口。除農糧署外亦查農企、農保規、水保農等字號。每個入口按週輪查至多四個同站相關連結，每頁最多四份附件。讀取限制、錯誤、純數字線索及候選字號保存在 public-leads.json 三十天，不能當成原函。工作成功不表示所有入口均可讀取。
- 使用者的收藏、勾選及最近瀏覽僅存在本站網域的瀏覽器儲存空間。Word 檔由瀏覽器產生，不會把使用者勾選內容交給外部轉檔服務。

### 區公所表單與問答

- `config/local/offices.yaml` 列出經公開頁面核對的區公所入口。三峽區公所申請頁只追分管契約及共有人違規切結，預期六份附件。淡水區公所經建課輪查農用證明與容許使用等問答。
- 在 `afa-review` 工作的 `public-leads` 摘要查看公所讀取頁數及附件數。附件數不足、網頁失聯或無法解析時會提出警告，請核對公所原始下載頁。公所表單僅供地方申辦參考。

## 公開專案的儲存庫設定

使用有管理權限的 GitHub CLI 執行 `python scripts/tools/setup_public_repo.py` 預覽，確認後以 `python scripts/tools/setup_public_repo.py --apply` 套用。只填空白的簡介與首頁，合併主題標籤，開啟 Discussions、私人弱點通報及 main 禁止刪除和強制推送。保留資料同步流程的正常推送。私人通報啟用前請遵循 SECURITY.md 的替代方式。整合用權杖即使能推送程式，也可能沒有儲存庫設定權限。

每月發行前檢查來源同步狀態、部署與離線驗證。失敗可重跑 release。已完成發行後要修正檔案，請由修正後的 main 另開一次工作流程，保留可稽核版本。若涉及個資，請先依 SECURITY.md 限制散布。

Google 表單目前沿用地方規定欄位。若表單擁有者要擴大受理，建議先加資料類型、文號或標題、公開網址、日期、頁碼及差異說明、無個資確認。縣市僅於地方資料必填，不要開啟檔案上傳。測試後再公告各類別已開放。

## 每週地方正文比對與後函查核

- 可手動執行 `afa-review` 並勾選 `inventory_only`，限盤點 22 個入口、列管頁面及法務部公告。每週例行流程另讀局處、延伸線索及附件。讀取入口與核對個別法規分開記錄，沒有比對結果的正文不能推定仍與官方相同。
- `config/local/review.yaml` 與 `announcements.yaml` 內可識別的主管法規系統頁面會比對名稱、日期、文號、全部條次及附件連結。系統不會據此判定附件內容及現行效力。只要讀到不同的正文或首次取得正文，解析通過的內容會另存為 `regional-proposals` 附件，保留 30 天。請對照同一連結的官方頁面，檢查條項、表格、例外、附檔、異動紀錄和生效日，按縣市及法規編號合併至 `config/local/texts.json`，保留來源日期與執行編號，提交前執行 `python -m pytest tests/test_regional.py`。此步僅更新待核正文，正式全文仍須走地方收錄審核。
- 寫入作業只從 `inventory.json` 取出日期、狀態代碼、編號與比對結果，在 main 更新 `data/metadata/local-check.json`，隨即建置並驗證公開版本。無法連線、官方異動或需要人工判讀時保留既有正文。附件候選掃描遇到補充目錄的 robots.txt 暫時斷線，會在主要佇列後再試。主要來源可讀時，這類重試仍失敗的頁面會逐筆列為警告並保留報告。主要來源錯誤、存取遭拒與解析失敗仍會讓該工作失敗。
- 後續公文原句維護在 `config/relations/passages.yaml`。必須符合來源識別碼、文號、政府網址及收錄原句。引用的原函有同號多筆時，須有緊鄰文號的完整日期且唯一對應。原句失配時停止顯示。請在「函釋查核清單」下載工作單，初核及複核人分別核對適用範圍、修法、後續函及查核時點。工作單和引文分類均不會寫回效力。
- 管理設定可使用 `python scripts/tools/setup_public_repo.py --verify` 唯讀回查。核對的是實際套用於 main 的規則，只有同名規則仍會提示。若寫入回覆 403，請由擁有管理權的帳號在已登入 GitHub CLI 的電腦套用。勿將存取權杖加入工作流程或貼入公開議題。

### 法務部暫時連線異常

每日與每週法規同步若只有 `moj-law-api` 失敗，且因 robots.txt 連線或逾時問題完全沒讀到資料，會先提交原始紀錄，再由另一個 GitHub Actions 工作環境重查這個來源一次。補查紀錄檔名另加 `-moj-retry-次數`。重查仍失敗、存取被拒、憑證錯誤、資料拒收或其他來源也失敗時，保留錯誤狀態。地方公告盤點若遇到相同暫時斷線且沒有取得目錄和公告，則等待 20 秒後重新檢查擷取規則及頁面一次，初次錯誤另留在 `central.json` 的 `first_errors`。

桃園農業局問答的文章編號可能更換。遇到 404，從農業局常見問答目錄依標題尋找，核對文章標題、正文與附件，再更新 `config/local/agriculture.yaml`。請勿只按編號推算網址。

### 南投與地方目錄的漏查判讀

盤點會先檢查列管站的存取規則，短暫失聯時最多再試一次。首頁可讀後先查已知正文，優先處理農用證明與設施容許，再查分類目錄。若連首頁都無法讀取，`inventory.json` 的 `missed` 會列出該站全部列管編號。若能辨識法規資訊但無法完整解析正文，請查 `unparsed`。此時不會把解析落差標為正文異動。

南投優先對照下列官方頁面。目錄日期只供辨識，仍須檢查修正沿革、附表及現行效力。

| 南投縣列管項目 | 目錄所載日期與字號 | 另查事項 |
|---|---|---|
| [農業用地作農業使用證明申請作業要點](https://glrs.nantou.gov.tw/LawContent.aspx?id=FL053974) | 2000-08-21 投府農務字第89129177號 | 對照現行認定辦法，查核申請程序及表件 |
| [辦理申請農業用地作農業設施容許使用審查作業要點](https://glrs.nantou.gov.tw/LawContent.aspx?id=GL000127) | 2020-04-22 府農務字第1090086352號函 | [PDF 線索](https://glrs.nantou.gov.tw/Download.ashx?FileID=1724&id=GL000127&type=LAW)須核對版次。勿把 107 年修正附件當作 109 年全文 |

### 法務部三個未命中名稱的核對依據（2026-12-27）

- [農業動力用電範圍標準 M0030068](https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=M0030068)於 2020-08-19 由《農業動力用電範圍及標準》更名，法規頁列 2020-12-15 修正。第 2 條列出直接供農業所需的用電範圍。用電資格與設施容許須分別審查。[RMIS 2007](https://rmis.ardswc.gov.tw/Web/LawDetail.aspx?id=2007) 仍使用舊標題。法務部首次取得合格版本時，確認版本快照、官方關聯與舊網址均轉到 M0030068，後續 RMIS 比對不應另增一部。
- [都市計畫法臺灣省施行細則（89.12.29 訂定）D0070012](https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=D0070012) 法規頁列 2026-08-12 修正。括號內是訂定日期。查農業區請先確認案址的都市計畫、適用的地方施行細則與行為時版本，再查第 29 條及其例外。不可一律套用於全臺或非都市土地。
- [農業技術密集或資本密集類目標準 FL030080](https://law.moa.gov.tw/LawContentSource.aspx?id=FL030080)與 [RMIS 2004](https://rmis.ardswc.gov.tw/Web/LawDetail.aspx?id=2004) 均列 2015-02-12 農企字第1040012062A號公告，2015-02-14 生效，原名《農業技術密集與資本密集類目及標準》。依[承受耕地移轉許可準則第 3 條](https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=M0020014)，供農民團體、農業企業機構及農業試驗研究機構申請承受耕地時核對產業類目。保留 RMIS 收錄，持續監看法務部有無同名資料。

`config/sources/laws.yaml` 指定 `pcode` 的項目須同時符合名稱與代碼。比對會統一全半形及訂定日期後的空格，保留原始法規標題。若資料集不完整，仍列為待核對。請從同步紀錄查驗實際取得結果，勿以名稱缺漏判定廢止。

### 後函另列的原函

在「函釋查核清單」選「另有原函待查」，再輸入流水號。筆數按已收錄的相關公文計算，同一筆待查原函可能出現在多張工作單。政府網站附件線索只在後函原句仍相符且原函文號尚未收錄時附列。

- 農企字第0970123121號書函的日期線索為 2008-05-02。[111 年後函](https://rmis.ardswc.gov.tw/Web/NewsDetail.aspx?id=5938)所列的農路、交通用地及移轉稅賦情形須一併核對。請以花蓮縣政府附件 3 核對書函日期、文號及每頁內容。保留連結即可，勿另行轉載聯絡資料。
- 農企字第0960124685號函的日期線索為 2007-05-09。[112 年後函](https://rmis.ardswc.gov.tw/Web/NewsDetail.aspx?id=5939)說明五列名，說明一另載桃園市政府府農管字第1120080663號來函。可循公開附件追查。兩件公文及後函轉載內容均須分辨，不能代替 96 年原函。

請依 CONTRIBUTING.md 保留兩位不同查核者的紀錄。待查附件、後函引文及講義均不會自動變更效力。

## 容許辦法附表更新

健康檢查顯示「附表的官方檔案已更換」時：

1. 從 `data/laws/M0020022.json` 的附件網址下載附表一至五，存成 `1.pdf` 至 `5.pdf`。
2. 執行 `python scripts/tools/extract_annexes.py <資料夾>`（需 `pdfplumber` 與 `pdftotext`）。工具比對兩套程式讀出的每個字，不符即停止且不寫檔。
3. 對照官方 PDF 檢查類別與跨頁項目，再跑測試。

俗稱放在 `config/facilities/aliases.yaml`（附表）與 `config/synonyms/search_synonyms.yaml` 的 `related`（全站搜尋），只影響搜尋。

## 常見問題更新

內容在 `config/faq.yaml`。`point` 為白話重點，不得超出所引原文；引文由系統逐字比對。

健康檢查顯示「常見問題引用的規定已變動」時，逐題對照現行條文，修改 `point` 與引文，再更新 `checked` 的法規修正日期。不要只改日期。引用的函釋若有新解釋，一併更換。
