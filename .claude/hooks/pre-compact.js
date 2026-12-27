// 自動壓縮前留下本機交接紀錄。只從公開對話事件擷取文字。
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const codex = process.argv.includes("--codex");
const root = path.resolve(__dirname, "../..");

function git(...args) {
  try {
    return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

function visibleMessage(event) {
  if (codex) {
    if (event.type !== "event_msg") return;
    const { type, message } = event.payload || {};
    if (type === "user_message") return ["使用者", message];
    if (type === "agent_message") return ["進度", message];
  } else if (!event.isMeta && ["user", "assistant"].includes(event.type)) {
    const content = event.message?.content;
    const text = Array.isArray(content)
      ? content.filter(part => part.type === "text").map(part => part.text).join(" ")
      : content;
    return [event.type === "user" ? "使用者" : "進度", text];
  }
}

function writeSnapshot(input) {
  const dir = path.join(root, "docs", "worklog");
  const tw = new Date(Date.now() + 8 * 3600 * 1000).toISOString();
  const stamp = tw.slice(0, 16).replace("T", " ");
  const file = input.transcript_path;
  const recent = [];
  let backup;
  if (file && fs.existsSync(file)) {
    try {
      // 保留 Claude Code 既有的本機對話備份。Codex 不複製整份紀錄。
      if (!codex) {
        const name = "transcripts/" + tw.slice(0, 19).replace(/[:T]/g, "-") + ".jsonl";
        fs.mkdirSync(path.join(dir, "transcripts"), { recursive: true });
        fs.copyFileSync(file, path.join(dir, name));
        backup = name;
      }
      if (input.trigger === "auto") {
        for (const line of fs.readFileSync(file, "utf8").split("\n")) {
          if (!line.trim()) continue;
          let event;
          try { event = JSON.parse(line); } catch { continue; }
          const [label, text] = visibleMessage(event) || [];
          if (typeof text !== "string" || !text.trim() || text.trimStart().startsWith("<")) continue;
          recent.push(`- ${label}　${text.trim().replace(/\s+/g, " ").slice(0, 360)}`);
          if (recent.length > 6) recent.shift();
        }
      }
    } catch {
      console.error("無法完整讀取壓縮前的對話紀錄。");
    }
  }
  if (input.trigger !== "auto") return;

  const status = git("status", "--short", "--untracked-files=normal");
  const lines = [
    "", `## ${stamp}　自動壓縮前交接`,
    "- 最新提交　" + (git("log", "-1", "--oneline") || "未取得"),
    "- 工作區異動　" + (status ? status.split("\n").slice(0, 30).join("、") : "未列出異動"),
    ...recent,
    ...(backup ? ["- 本機對話備份　" + backup] : []),
    "- 接續時請核對最新指示、未完成事項及測試結果。", ""
  ];
  fs.mkdirSync(dir, { recursive: true });
  const log = path.join(dir, "WORKLOG.md");
  const header = fs.existsSync(log) ? "" : "# 工作日誌\n";
  fs.appendFileSync(log, header + lines.join("\n"), { mode: 0o600 });
}

try {
  writeSnapshot(JSON.parse(fs.readFileSync(0, "utf8") || "{}"));
} catch (err) {
  console.error("壓縮前交接失敗", err.message);
}
