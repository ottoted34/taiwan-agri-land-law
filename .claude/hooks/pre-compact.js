// PreCompact hook：壓縮前自動留下一筆「壓縮快照」到工作日誌，並備份完整對話紀錄。
// 即使 Claude 來不及自己寫日誌，也至少保留最近的使用者指示與原始對話檔。
const fs = require("fs");
const path = require("path");

let raw = "";
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  try {
    const input = raw ? JSON.parse(raw) : {};
    const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
    const logDir = path.join(projectDir, "docs", "worklog");
    const backupDir = path.join(logDir, "transcripts");
    fs.mkdirSync(backupDir, { recursive: true });

    const now = new Date();
    const tw = new Date(now.getTime() + 8 * 3600 * 1000).toISOString();
    const stamp = tw.slice(0, 16).replace("T", " ");
    const fileStamp = tw.slice(0, 19).replace(/[:T]/g, "-");

    // 備份完整對話紀錄
    let backupName = "（無對話紀錄檔）";
    if (input.transcript_path && fs.existsSync(input.transcript_path)) {
      backupName = `transcripts/${fileStamp}.jsonl`;
      fs.copyFileSync(input.transcript_path, path.join(logDir, backupName));
    }

    // 擷取最近 5 則使用者指示
    const prompts = [];
    if (input.transcript_path && fs.existsSync(input.transcript_path)) {
      for (const line of fs.readFileSync(input.transcript_path, "utf8").split("\n")) {
        if (!line.trim()) continue;
        try {
          const e = JSON.parse(line);
          if (e.type !== "user" || !e.message || e.isMeta) continue;
          const c = e.message.content;
          const text = typeof c === "string" ? c
            : Array.isArray(c) ? c.filter((x) => x.type === "text").map((x) => x.text).join(" ") : "";
          // 只排除系統自動產生的訊息，使用者自己用標籤寫的指示照樣保留
          const synthetic = /^\s*<(command-name|command-message|command-args|local-command-stdout|local-command-stderr|system-reminder)\b/.test(text);
          if (text.trim() && !synthetic) prompts.push(text.trim().replace(/\s+/g, " ").slice(0, 200));
        } catch (_) {}
      }
    }
    const recent = prompts.slice(-5).map((p) => `  - ${p}`).join("\n") || "  - （未擷取到）";

    const entry =
      `\n## ${stamp}　〔自動〕壓縮前快照（${input.trigger === "manual" ? "手動 /compact" : "自動壓縮"}）\n` +
      `- 最近的使用者指示：\n${recent}\n` +
      `- 完整對話備份：${backupName}\n` +
      `- 提醒：壓縮後請先讀本檔最後幾筆，確認目標與待辦再繼續。\n`;

    const logFile = path.join(logDir, "WORKLOG.md");
    if (!fs.existsSync(logFile)) fs.writeFileSync(logFile, "# 工作日誌\n");
    fs.appendFileSync(logFile, entry);
  } catch (err) {
    process.stderr.write(`pre-compact hook 失敗：${err.message}\n`);
  }
  process.exit(0); // 不阻擋壓縮
});
