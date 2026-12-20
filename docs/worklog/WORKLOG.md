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
