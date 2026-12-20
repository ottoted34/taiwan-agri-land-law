# 工作日誌

## 2026-12-20 15:05　清除 Git 歷史中的人員名冊個資
- 目標：申請 Claude for OSS 前，徹底清除早期提交中資料集 107（高雄區農改場休耕地復耕生產技術服務團名冊，含姓名、電話、電子信箱）。
- 已完成：
  - 掃描全部歷史 blob，確認含個資欄位者僅 `data/technical/tech-e0ca19277616.json`、`data/technical/tech-58cb61b77a1e.json`（10/30 共 5 個提交）。
  - 以 git filter-repo 自所有分支移除上述路徑，並以 --force-with-lease 強制推送 main、claude/gracious-franklin-x58xhn、claude/worklog-rules（diagnostics 未受影響）。各分支最新樹狀內容與改寫前相同。
  - 更新 `docs/known-limitations.md`「Git 歷史」一段。
- 決策與理由：資料集 109、801 無個資欄位，不列入改寫；資料集 115 問答內容中出現之課長姓名與辦公室電話屬官方公開答覆，維持收錄。
- 待辦／下一步：
  1. 向 GitHub Support 申請清除 PR 引用之舊提交（14 個 refs/pull）與快取檢視。
  2. 擁有者本機舊 clone 須 `git fetch origin && git reset --hard origin/main`，不可以舊歷史推送。
- 注意事項：舊提交 SHA 已失效；任何人以舊 clone push 都可能讓名冊回到歷史中。

## 2026-12-20 15:09　GitHub Support 清除申請已送出
- 目標：清除 PR 引用（#1–#14）之舊提交與快取檢視中的人員名冊個資。
- 已完成：以 ottoted34 帳號向 GitHub Support 送出敏感資料清除工單（回覆寄至擁有者 Gmail）；工單未寫出實際個資內容。已確認 repo 無 fork，PR 描述與留言無引用名冊內容。
- 決策與理由：依 GitHub 支援頁面指引，改寫歷史後殘留之 PR refs 須由 Support 處理。
- 待辦／下一步：
  1. 等候 GitHub Support 回覆並依指示配合（可能刪除部分 PR）。
  2. 擁有者本機舊 clone 仍須 fetch + reset，處理前不可 push。
  3. 擁有者送出 Claude for OSS 申請。
- 注意事項：Support 完成前，舊 SHA 仍可能可直接開啟。

## 2026-12-20 15:36　修正法規日期解析
- 目標：避免將西元日期中的部分數字當成民國年份。
- 已完成：修正 scripts/agrilaw/util.py，補上 tests/test_parsers.py 回歸測試。修正前「2026年7月28日」被解析成 1937-07-28，修正後為 2026-07-28。後端 47 項測試通過。
- 決策與理由：先辨識完整西元日期，再處理民國日期，並檢查數字邊界，避免截取過長的年月日。
- 待辦／下一步：如需回溯修正，先比對官方原文與既有日期欄位。
- 注意事項：本次未回填歷史資料，也未更動來源存取規則。
