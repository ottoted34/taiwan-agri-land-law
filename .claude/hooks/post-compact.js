// SessionStart(compact) hook：壓縮後把工作日誌最後一段送回 Claude 的上下文，讓它接續原本的工作。
const fs = require("fs");
const path = require("path");

let raw = "";
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  try {
    const input = raw ? JSON.parse(raw) : {};
    const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
    const logFile = path.join(projectDir, "docs", "worklog", "WORKLOG.md");
    if (!fs.existsSync(logFile)) return;

    const text = fs.readFileSync(logFile, "utf8");
    // 取最後 3 筆日誌（以 "## " 標題切分）
    const parts = text.split(/\n(?=## )/);
    const tail = parts.slice(-3).join("\n").slice(-6000);

    const out = (
      "【對話剛壓縮過】以下是 docs/worklog/WORKLOG.md 最近的紀錄。" +
      "請先據此確認原始目標、限制與待辦，再接續工作；接著補寫一筆正式日誌（依 CLAUDE.md 格式）。\n\n" +
      tail + "\n"
    );
    // 讓 Node 等輸出完整寫完後自然結束，避免長內容被截斷
    process.stdout.write(out);
  } catch (err) {
    process.stderr.write(`post-compact hook 失敗：${err.message}\n`);
  }
});
