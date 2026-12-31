import { useState } from "react";
import { Link } from "react-router-dom";
import { entryIssues, type Entry, type Verdict } from "../lib/permit";
import { articleAnchor } from "../lib/text";
import { Text } from "./Tool";

const TONES: Record<Verdict, string> = { "": "neutral", ok: "law", fix: "warn", check: "warn", fail: "danger", na: "neutral" };
/** 一列檢核。判定鈕直接放在列上，符合者一下就完成，需要說明的才展開。 */
export default function CheckRow({ id, name, ask, entry, names, onChange, articles }: {
  id: string; name: string; ask: string; entry: Entry; names: Record<Verdict, string>; onChange: (p: Partial<Entry>) => void; articles: { law: string; key: string; label: string; text: string }[];
}) {
  const [open, setOpen] = useState(false);
  const at = "e." + id, wrong = entryIssues(entry), show = open || wrong.length > 0, set = (k: keyof Entry) => (v: string) => onChange({ [k]: v });
  return <div className="permit-row">
    <div className="row"><button className="permit-name" aria-expanded={show} onClick={() => setOpen(!open)}><span className={"tag " + TONES[entry.verdict]}>{names[entry.verdict]}</span> {name}{(entry.evidence || entry.reason || entry.action) && <span className="small muted">　已有紀錄</span>}</button><div className="spacer" />
      <div className="chips" role="group" aria-label={name + "判定"}>{(Object.entries(names) as [Verdict, string][]).filter(([k]) => k).map(([k, n]) =>
        <button key={k} className="chip" aria-pressed={entry.verdict === k} onClick={() => { const next = entry.verdict === k ? "" : k; onChange({ verdict: next }); setOpen(!["", "ok", "na"].includes(next)); }}>{n}</button>)}</div></div>
    {show && <div className="permit-body"><p className="small">{ask}</p>
      <div className="area-fields">
        <Text id={at + ".evidence"} label="證據（文件、頁次、照片編號）" value={entry.evidence} set={set("evidence")} rows={2} />
        <Text id={at + ".date"} label="證據日期" type="date" value={entry.date} set={set("date")} />
        <Text id={at + ".statement"} label="當事人說明" value={entry.statement} set={set("statement")} rows={2} />
        <Text id={at + ".reason"} label="理由" value={entry.reason} set={set("reason")} rows={2} />
        {(entry.verdict === "fix" || entry.verdict === "check") && <Text id={at + ".action"} label={entry.verdict === "fix" ? `「${names.fix}」的具體事項` : "要查明的事項"} value={entry.action} set={set("action")} rows={2} />}
      </div>
      {wrong.length > 0 && <p className="area-notes"><span className="error">{entry.verdict === "fail" ? `證據不足不能直接判為${names.fail}，請補齊` : "請填"}{wrong.join("、")}{entry.verdict === "fail" && "，或先改列待查"}</span></p>}
      {articles.map(a => <details key={a.law + a.key} className="provision"><summary>{a.label}原文</summary><p>{a.text}</p><Link to={`/law/${a.law}#${articleAnchor(a.key)}`}>看關聯函釋 →</Link></details>)}</div>}
  </div>;
}
