import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { CaseBar, Choice, FileButton, Memory, Notice, Text, type Message } from "./Tool";
import { download, today } from "../lib/caseFile";
import { validDate } from "../lib/days";
import { parseTable, UNITS, type Unit } from "../lib/disaster";
import { cnDate } from "../lib/gov";
import { addRow, headOf, openList, packList, readList, type Cell, type Issues, type ListCase, type Spec } from "../lib/listcase";
import { readXlsx, writeXlsx } from "../lib/xlsx";

const SIZE = 30, XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export type ListStore = { get: () => ListCase; set: (c: ListCase) => void; clear: () => void; isBlank: (c: ListCase) => boolean; use: () => ListCase };
type Props = {
  spec: Spec; store: ListStore; check: (c: ListCase) => Issues; sample: () => ListCase; summary: (r: Cell) => string;
  /** 每筆的狀態標示、匯出加欄、展開後的說明，以及清單上下方的區塊。 */
  status?: (r: Cell) => ReactNode; extra?: [string, (r: Cell, issues: string[]) => string][]; detail?: (r: Cell, issues: string[]) => ReactNode; top?: ReactNode; bottom?: (c: ListCase, issues: Issues) => ReactNode; /** 清單上方的整批操作，不列印。 */ actions?: (c: ListCase) => ReactNode; printCols: string[]; hint?: string;
};
const isDate = (v: string) => !v || validDate(v);
export default function ListTool({ spec, store, check, sample, summary, status, extra = [], detail, top, bottom, actions, printCols, hint }: Props) {
  const c = store.use(), slow = useDeferredValue(c), issues = useMemo(() => check(slow), [slow, check]);
  const [msg, setMsg] = useState<Message>({ text: "" }), [paste, setPaste] = useState(""), [only, setOnly] = useState(false), [q, setQ] = useState(""), [limit, setLimit] = useState(SIZE), [unit, setUnit] = useState<Unit | "">("");
  const patch = (p: Partial<ListCase>) => store.set({ ...store.get(), ...p }), patchRow = (id: string, p: Cell) => patch({ rows: store.get().rows.map(r => r.id === id ? { ...r, ...p } : r) });
  const attempt = async (job: () => void | Promise<void>) => { try { await job(); } catch (e) { setMsg({ text: (e as Error).message + "。目前資料未變更。", bad: true }); } };
  const take = (table: string[][]) => {
    const old = store.get().rows, m = readList(spec, table, old, unit || undefined);
    if (!m.rows.length) throw new Error("沒有資料列");
    patch({ rows: [...old, ...m.rows] });
    setMsg({ text: `已匯入 ${m.rows.length} 筆，面積以公頃計。${m.skipped ? `略過 ${m.skipped} 列合計或空白資料。` : ""}${m.bad.length ? `第 ${m.bad.slice(0, 10).join("、")} 列有無法辨識的內容，請核對。` : ""}${m.ignored.length ? `未採用的欄位：${m.ignored.join("、")}。` : ""}` });
  };
  const list = (rows: Cell[]) => [[...headOf(spec), ...extra.map(e => e[0]), "待查事項"], ...rows.map(r => [...spec.cols.map(x => r[x.key]), ...extra.map(e => e[1](r, issues.get(r.id) || [])), (issues.get(r.id) || []).join("；")])];
  const key = q.trim(), shown = c.rows.filter(r => (!only || issues.has(r.id)) && (!key || spec.cols.some(x => r[x.key].includes(key))));
  const cols = printCols.map(k => spec.cols.find(x => x.key === k)!);
  return <>
    <div className="area-tool intake no-print">
      <h1>{spec.title}</h1><p>{spec.intro}</p>
      <Memory>　姓名、身分證字號、電話與帳戶不會匯入，請用代號。</Memory>
      <CaseBar store={store} file={spec.title} pack={x => packList(spec, x)} open={t => openList(spec, t)} sample={sample} print="列印清單">
        <button className="btn ghost small" disabled={!c.rows.length} onClick={() => download(`${spec.title}_${today()}.xlsx`, new Uint8Array(writeXlsx(list(c.rows), "清冊")), XLSX)}>匯出 Excel</button></CaseBar>
      <Notice msg={msg} />
      <section className="card"><h2>一、基本資料</h2><div className="area-fields"><Text id="l-title" label="清冊名稱" value={c.title} set={title => patch({ title })} />
        {spec.settings.map(s => <Text key={s.key} id={"l-" + s.key} label={s.label} type={s.type} rows={s.rows} placeholder={s.placeholder} value={c.settings[s.key]} set={v => patch({ settings: { ...c.settings, [s.key]: v } })} />)}</div>{top}</section>
      <section className="card"><h2>二、匯入清冊</h2>
        <p className="small">必要欄名：{spec.need.map(k => spec.cols.find(x => x.key === k)!.name).join("、")}。前面有標題列也可以。{hint}</p>
        <div className="area-fields"><Choice id="l-unit" label="面積單位（清冊沒有標示時才需要選）" value={unit} empty="依清冊標示" options={(Object.keys(UNITS) as Unit[]).map(k => [k, UNITS[k][0]] as const)} set={v => setUnit(v as Unit | "")} /></div>
        <div className="row"><FileButton main label="選擇 Excel 或 CSV" accept=".xlsx,.csv,.txt" on={([f]) => void attempt(async () => {
          if (f.size > 10_000_000) throw new Error("檔案超過 10 MB");
          if (/\.xls$/i.test(f.name)) throw new Error("舊版 .xls 請先另存為 .xlsx");
          take(/\.xlsx$/i.test(f.name) ? readXlsx(new Uint8Array(await f.arrayBuffer())) : parseTable(await f.text()));
        })} /><button className="btn ghost small" onClick={() => download(spec.title + "範本.xlsx", new Uint8Array(writeXlsx([headOf(spec)], "清冊")), XLSX)}>下載空白範本</button>
          <button className="btn ghost small" onClick={() => void attempt(() => patch({ rows: addRow(spec, c.rows) }))}>＋ 手動新增一筆</button></div>
        <details><summary>從 Excel 複製貼上</summary><label htmlFor="l-paste">連同欄名一起貼上</label><textarea id="l-paste" rows={4} value={paste} onChange={e => setPaste(e.target.value)} /><button className="btn small" disabled={!paste.trim()} onClick={() => void attempt(() => { take(parseTable(paste)); setPaste(""); })}>匯入貼上的內容</button></details></section>
      <h2>三、清單（{c.rows.length} 筆）</h2>
      <div className="row"><div className="chips" role="group" aria-label="篩選"><button className="chip" aria-pressed={!only} onClick={() => setOnly(false)}>全部 {c.rows.length}</button><button className="chip" aria-pressed={only} onClick={() => setOnly(true)}>待查 {issues.size}</button></div>
        <input className="inline" type="search" aria-label="在清單中找" placeholder="找代號、地段或地號" value={q} onChange={e => { setQ(e.target.value); setLimit(SIZE); }} /></div>
      {actions?.(slow)}
      {!shown.length && <p className="muted">沒有符合的資料。</p>}
      {shown.slice(0, limit).map(r => { const bad = issues.get(r.id) || []; return <details className="card disaster-row" key={r.id}><summary><strong>{summary(r)}</strong>　{status?.(r)}{bad.length > 0 && <span className="tag warn">待查 {bad.length}</span>}</summary>
        {bad.length > 0 && <ul className="small">{bad.map(m => <li key={m}>{m}</li>)}</ul>}{detail?.(r, bad)}
        <div className="area-fields">{spec.cols.map(x => x.kind === "pick" ? <Choice key={x.key} id={r.id + "." + x.key} label={x.name} value={r[x.key]} empty="未填" options={x.options!.map(([v]) => [v, v] as const)} set={v => patchRow(r.id, { [x.key]: v })} />
          : <Text key={x.key} id={r.id + "." + x.key} label={x.name + (x.kind === "area" ? "（公頃）" : "")} type={x.kind === "date" && isDate(r[x.key]) ? "date" : undefined} decimal={x.kind === "area" || x.kind === "num"} value={r[x.key]} set={v => patchRow(r.id, { [x.key]: v })} />)}</div>
        <div className="row"><div className="spacer" /><button className="btn ghost small" onClick={() => { if (confirm("刪除這一筆？")) patch({ rows: c.rows.filter(x => x.id !== r.id) }); }}>刪除</button></div></details>; })}
      {shown.length > limit && <button className="btn ghost" onClick={() => setLimit(limit + 100)}>再顯示 100 筆（還有 {shown.length - limit} 筆）</button>}
      {bottom?.(slow, issues)}
    </div>
    <section className="area-print" aria-hidden><p className="print-title">{spec.title}</p><p>清冊　{slow.title || "—"}　　筆數　{slow.rows.length}　　列印日　{cnDate(today())}</p>
      <table className="t"><thead><tr>{cols.map(x => <th key={x.key}>{x.name}</th>)}{extra.map(e => <th key={e[0]}>{e[0]}</th>)}<th>待查事項</th></tr></thead><tbody>{slow.rows.map(r => <tr key={r.id}>{cols.map(x => <td key={x.key}>{x.kind === "date" ? cnDate(r[x.key]) : r[x.key]}</td>)}{extra.map(e => <td key={e[0]}>{e[1](r, issues.get(r.id) || [])}</td>)}<td>{(issues.get(r.id) || []).join("；")}</td></tr>)}</tbody></table>
      {bottom?.(slow, issues)}<p>面積單位為公頃。本表為承辦人工作紀錄。</p><p className="sign"><span>承辦人</span><span>複核</span><span>主管</span></p></section>
  </>;
}
export const Table = ({ head, rows, label }: { head: string[]; rows: ReactNode[][]; label: string }) => <div className="scroll-x" tabIndex={0} role="region" aria-label={label}><table className="t"><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((x, n) => <td key={n}>{x}</td>)}</tr>)}</tbody></table></div>;
