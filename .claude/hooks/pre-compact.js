// 壓縮前只保留本機對話備份。
const fs = require("fs");
const path = require("path");

let raw = "";
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  try {
    const input = raw ? JSON.parse(raw) : {};
    if (!input.transcript_path || !fs.existsSync(input.transcript_path)) return;
    const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
    const logDir = path.join(projectDir, "docs", "worklog");
    const backupDir = path.join(logDir, "transcripts");
    fs.mkdirSync(backupDir, { recursive: true });

    const now = new Date();
    const tw = new Date(now.getTime() + 8 * 3600 * 1000).toISOString();
    const fileStamp = tw.slice(0, 19).replace(/[:T]/g, "-");

    fs.copyFileSync(input.transcript_path, path.join(backupDir, `${fileStamp}.jsonl`));
  } catch (err) {
    process.stderr.write(`pre-compact hook 失敗：${err.message}\n`);
  }
  process.exit(0); // 不阻擋壓縮
});
