import { memo, useDeferredValue, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CaseBar, Choice, FileButton, Memory, Notice, Text, type Message } from "../components/Tool";
import { download, today } from "../lib/caseFile";
import { amountOf, checkRows, landKey, rejectLetter, rejectReasons, reliefDates, sampleIds, COLUMNS, emptyDisaster, exportDisaster, groupRows, importDisaster, mapRows, MAX_ROWS, merge, newRow, parseTable, ready, totals, UNITS, type DisasterCase, type Row, type Unit } from "../lib/disaster";
import { validDate } from "../lib/days";
import { cnDate, letterDocx } from "../lib/gov";
import { CopyButton, ExtLink } from "../components/ui";
import { officialUrl } from "../lib/business";
import { ENV } from "../lib/cropplan";
import { disasterStore as store, planStore } from "../lib/toolStores";
import { readXlsx, writeXlsx } from "../lib/xlsx";

const patch = (p: Partial<DisasterCase>) => store.set({ ...store.get(), ...p });
const patchRow = (id: string, p: Partial<Row>) => patch({ rows: store.get().rows.map(r => r.id === id ? { ...r, ...p } : r) });
const n2 = (n: number) => n.toLocaleString("zh-TW", { maximumFractionDigits: 2 });
const SIZE = 30, XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const money = (n: number | null) => n === null ? "未試算" : n.toLocaleString("zh-TW") + " 元";
/** 匯出與範本的欄名都標明單位，之後可直接再匯入。 */
const HEAD = COLUMNS.map(([k, n]) => n + (["landArea", "declared", "planted", "damaged"].includes(k) ? "（平方公尺）" : ""));
const DATES = new Set<keyof Row>(["applied", "visited"]), NUMBERS = new Set<keyof Row>(["landArea", "declared", "planted", "damaged", "loss", "photos"]);

function sample(): DisasterCase {
  const c = emptyDisaster(), base = { village: "虛構里", section: "測試段", landArea: "1000", crop: "水稻", applied: "2026-10-05" };
  const rows: Partial<Row>[] = [{ applicant: "A01", landNo: "0012-0000", declared: "600", found: "水稻", planted: "600", damaged: "500", loss: "40", photos: "2", visited: "2026-10-08" }, { applicant: "A02", landNo: "0012", declared: "500" },
    { applicant: "A03", landNo: "0013", declared: "800", found: "玉米", planted: "800", damaged: "300", loss: "25", visited: "2026-10-08" }];
  return { ...c, name: "虛構颱風", notice: "虛構公告第 1 版", region: "虛構區", deadline: "2026-10-20", source: "虛構公告，僅供示範", standards: [{ crop: "水稻", amount: "10000", minLoss: "20" }], rows: rows.map((r, i) => ({ ...newRow([]), ...base, ...r, id: "r" + (i + 1) })) };
}

function RowCard({ c, r, issues }: { c: DisasterCase; r: Row; issues: string[] }) {
  const a = amountOf(c, r);
  return <details className="card disaster-row"><summary><strong>{r.section || "未填地段"} {r.landNo || "未填地號"}</strong>　{r.applicant || "未填代號"}　{r.found || r.crop || "未填作物"}　{issues.length ? <span className="tag warn">待查 {issues.length}</span> : r.visited ? <span className="tag law">已勘查</span> : <span className="tag neutral">未勘查</span>}</summary>
    {issues.length > 0 && <ul className="small">{issues.map(m => <li key={m}>{m}</li>)}</ul>}
    <div className="area-fields">{COLUMNS.map(([k, name]) => <Text key={k} id={r.id + "." + k} label={name + (["landArea", "declared", "planted", "damaged"].includes(k) ? "（平方公尺）" : k === "loss" ? "（%）" : "")} value={r[k]} type={DATES.has(k) && (!r[k] || validDate(r[k])) ? "date" : undefined} decimal={NUMBERS.has(k)} set={v => patchRow(r.id, { [k]: v })} />)}</div>
    {rejectReasons(r).length > 0 && <details><summary>勘查不符通知草稿</summary><pre className="doc draft">{rejectLetter(c, r)}</pre><p className="small">若屬公告的簡化勘查案件，損失率未達 20% 的規定不適用，請先確認。救助處分由縣市政府作成，這份只通知勘查結果。</p><div className="row"><button className="btn small" onClick={() => download("勘查不符通知草稿.docx", new Uint8Array(letterDocx(rejectLetter(c, r))), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")}>下載 Word</button><CopyButton text={rejectLetter(c, r)} label="複製通知" /></div></details>}
    <div className="row"><span>試算　<strong>{money(a.amount)}</strong>{a.note && `（${a.note}）`}</span><div className="spacer" />
      {r.conflict && <button className="btn ghost small" onClick={() => { if (confirm("保留這一筆，刪除另一個衝突版本？")) patch({ rows: c.rows.filter(x => x.id !== r.conflict).map(x => x.id === r.id ? { ...x, conflict: "" } : x) }); }}>保留這個版本</button>}
      <button className="btn ghost small" onClick={() => { if (confirm("刪除這一筆？")) patch({ rows: c.rows.filter(x => x.id !== r.id).map(x => x.conflict === r.id ? { ...x, conflict: "" } : x) }); }}>刪除</button></div></details>;
}

export default function Disaster() {
  const c = store.use();
  const [msg, setMsg] = useState<Message>({ text: "" });
  const [paste, setPaste] = useState("");
  const [filter, setFilter] = useState("");
  const [unit, setUnit] = useState<Unit | "">("");
  const [limit, setLimit] = useState(SIZE), [start, setStart] = useState("1");
  const plans = planStore.use(), dates = reliefDates(c.announced);
  // 大清冊逐字比對會卡，輸入時先更新欄位，比對、統計與列印稿稍後跟上。
  const slow = useDeferredValue(c), issues = useMemo(() => {
    const out = checkRows(slow), idle = plans.rows.filter(r => r.kind === ENV);
    const lands = new Map(idle.map(r => [landKey(r as unknown as Row), r]));
    for (const r of slow.rows) { const p = lands.get(landKey(r)); if (p) out.set(r.id, [...(out.get(r.id) || []), `同地號申報${ENV}（${cnDate(p.from)}至${cnDate(p.to)}），請確認災害當時有無種植`]); }
    return out;
  }, [slow, plans]), picked = useMemo(() => c.rows.length ? sampleIds(c.rows, Number(start) || 1) : new Set<string>(), [c.rows, start]);
  const rejects = slow.rows.filter(r => rejectReasons(r).length);
  const shown = c.rows.filter(r => filter === "issue" ? issues.has(r.id) : filter === "todo" ? !r.visited : filter === "sample" ? picked.has(r.id) : true), groups = groupRows(shown), sums = useMemo(() => totals(slow), [slow]);
  const take = (table: string[][]) => { const m = mapRows(table, store.get().rows, unit || undefined); if (!m.rows.length) throw new Error("沒有資料列"); patch({ rows: [...store.get().rows, ...m.rows] }); setMsg({ text: `已匯入 ${m.rows.length} 筆，面積單位依${m.unit}換算為平方公尺。${m.skipped ? `略過 ${m.skipped} 列沒有地段地號的資料（例如合計）。` : ""}${m.bad.length ? `第 ${m.bad.slice(0, 10).join("、")} 列的面積不是有效數字，請核對。` : ""}${m.ignored.length ? `未採用的欄位：${m.ignored.join("、")}。` : ""}` }); };
  const attempt = async (job: () => void | Promise<void>) => { try { await job(); } catch (e) { setMsg({ text: (e as Error).message + "。目前資料未變更。", bad: true }); } };
  const table = () => [[...HEAD, "待查事項", "試算金額", "試算說明"], ...groupRows(c.rows).flatMap(g => g.rows).map(r => { const a = amountOf(c, r); return [...COLUMNS.map(([k]) => r[k]), (issues.get(r.id) || []).join("；"), a.amount === null ? "" : String(a.amount), a.note]; })];
  const standard = (i: number, p: object) => patch({ verified: false, standards: c.standards.map((s, n) => n === i ? { ...s, ...p } : s) });
  let left = limit;
  return <>
    <div className="area-tool intake no-print">
      <h1>農業天然災害勘查助手</h1>
      <p>匯入申報清冊，依村里地段分組勘查，找出重複申報、超過土地面積、作物不符與缺照片的案件。</p>
      <Memory>　申請人請用代號，不要填姓名、身分證字號、電話或帳戶。</Memory>
      <CaseBar store={store} file="災害勘查" pack={exportDisaster} open={importDisaster} sample={sample} print="列印勘查表">
        <FileButton label="合併另一份案件檔" accept=".json" on={([f]) => void attempt(async () => { const m = merge(store.get(), importDisaster(await f.text())); store.set(m.next); setMsg({ text: `合併完成：新增 ${m.added} 筆、相同略過 ${m.same} 筆、內容衝突 ${m.conflicts} 筆，衝突的兩個版本都已保留。` }); })} />
        <button className="btn ghost small" disabled={!c.rows.length} onClick={() => download(`災害勘查清冊_${today()}.xlsx`, new Uint8Array(writeXlsx(table(), "勘查清冊")), XLSX)}>匯出 Excel 清冊</button></CaseBar>
      <Notice msg={msg} />
      <section className="card"><h2>一、災害事件與救助標準</h2>
        <div className="area-fields"><Text id="d-name" label="災害名稱" value={c.name} set={name => patch({ name })} /><Text id="d-notice" label="公告文號或版本" value={c.notice} set={notice => patch({ notice, verified: false })} /><Text id="d-region" label="公告地區" value={c.region} set={region => patch({ region })} /><Text id="d-announced" label="救助地區公告日" type="date" value={c.announced} set={announced => patch({ announced })} /><Text id="d-deadline" label="申請期限" type="date" value={c.deadline} set={deadline => patch({ deadline })} /></div>
        {dates && <p role="status">公告翌日起算：受理申請至 <strong>{cnDate(dates.apply)}</strong>（10 個工作日），勘查並層報統計表至 <strong>{cnDate(dates.survey)}</strong>（30 日）。只排除週六、週日，國定假日與公告展延請自行核對。{c.deadline !== dates.apply && <button className="btn ghost small" onClick={() => patch({ deadline: dates.apply })}>填入申請期限</button>}</p>}
        <h3>救助標準（依公告自行填寫）</h3>
        {c.standards.map((s, i) => <div className="area-fields list-row" key={i}><Text id={`d-s${i}c`} label="作物" value={s.crop} set={crop => standard(i, { crop })} /><Text id={`d-s${i}a`} label="每公頃金額（元）" decimal value={s.amount} set={amount => standard(i, { amount })} /><Text id={`d-s${i}m`} label="最低損害程度（%）" decimal value={s.minLoss} set={minLoss => standard(i, { minLoss })} /><button className="btn ghost small" aria-label={`刪除標準 ${i + 1}`} onClick={() => patch({ verified: false, standards: c.standards.filter((_, n) => n !== i) })}>刪除</button></div>)}
        <button className="btn ghost small" onClick={() => patch({ verified: false, standards: [...c.standards, { crop: "", amount: "", minLoss: "" }] })}>＋ 新增作物標準</button>
        <div className="area-fields"><Text id="d-source" label="核對來源（公告網址或文號）" value={c.source} set={source => patch({ source, verified: false })} /><Text id="d-von" label="核對日期" type="date" value={c.verifiedOn} set={verifiedOn => patch({ verifiedOn, verified: false })} /></div>
        <label className="area-check"><input type="checkbox" checked={c.verified} disabled={!c.source.trim() || !c.verifiedOn || !c.standards.length} onChange={e => patch({ verified: e.target.checked })} /> 我已對照公告原文，確認上列標準正確</label>
        <p className="small">{ready(c) ? "已核實，會顯示試算金額。修改標準後須重新確認。" : "尚未核實，不會試算金額。"}金額只供核對，核定仍以主管機關為準。</p></section>
      <section className="card"><h2>二、匯入申報清冊</h2>
        <p className="small">要有地段、地號、申報作物、申報面積等欄名，前面有標題列也可以。母號、子號可分欄。姓名、電話等欄位不會匯入。</p>
        <div className="area-fields"><Choice id="d-unit" label="面積單位（清冊沒有標示時才需要選）" value={unit} empty="依清冊標示" options={(Object.keys(UNITS) as Unit[]).map(k => [k, UNITS[k][0]] as const)} set={v => setUnit(v as Unit | "")} /></div>
        <div className="row"><FileButton main label="選擇 Excel 或 CSV" accept=".xlsx,.csv,.txt" on={([f]) => void attempt(async () => {
          if (f.size > 10_000_000) throw new Error("檔案超過 10 MB");
          if (/\.xls$/i.test(f.name)) throw new Error("舊版 .xls 請先另存為 .xlsx");
          take(/\.xlsx$/i.test(f.name) ? readXlsx(new Uint8Array(await f.arrayBuffer())) : parseTable(await f.text()));
        })} /><button className="btn ghost small" onClick={() => download("申報清冊範本.xlsx", new Uint8Array(writeXlsx([HEAD], "申報清冊")), XLSX)}>下載空白範本</button>
          <button className="btn ghost small" onClick={() => void attempt(() => { if (c.rows.length >= MAX_ROWS) throw new Error(`最多 ${MAX_ROWS.toLocaleString("zh-TW")} 筆，請依村里分檔`); patch({ rows: [...c.rows, newRow(c.rows)] }); })}>＋ 手動新增一筆</button></div>
        <details><summary>從 Excel 複製貼上</summary><label htmlFor="d-paste">連同欄名一起貼上</label><textarea id="d-paste" rows={4} value={paste} onChange={e => setPaste(e.target.value)} /><button className="btn small" disabled={!paste.trim()} onClick={() => void attempt(() => { take(parseTable(paste)); setPaste(""); })}>匯入貼上的內容</button></details></section>
      <h2>三、勘查清單（{c.rows.length} 筆）</h2>
      <div className="chips" role="group" aria-label="篩選">{[["", `全部 ${c.rows.length}`], ["issue", `待查 ${issues.size}`], ["todo", `未勘查 ${c.rows.filter(r => !r.visited).length}`], ["sample", `抽樣 ${picked.size}`]].map(([k, n]) => <button key={k} className="chip" aria-pressed={filter === k} onClick={() => { setFilter(k); setLimit(SIZE); }}>{n}</button>)}</div>
      {rejects.length > 0 && <div className="row"><button className="btn ghost small" onClick={() => download(`勘查不符通知_${rejects.length}份.docx`, new Uint8Array(letterDocx(rejects.map(r => rejectLetter(c, r)))), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")}>整批下載勘查不符通知（{rejects.length} 份）</button></div>}
      {filter === "sample" && c.rows.length > 0 && <div className="callout"><p>申請案的損害符合公告的災損天氣參數，或經公告災損嚴重時，有種植客觀證明文件者得免勘查，沒有的應抽樣勘查 20% 以上（救助辦法第 12 條第 1 項第 3 款）。一般案件仍須全部勘查。</p>
        <div className="area-fields"><Text id="d-start" label="起始序號（相同序號抽到的案件相同）" decimal bad={!/^[1-9]\d*$/.test(start)} value={start} set={setStart} />{!/^[1-9]\d*$/.test(start) && <p role="alert" className="area-notes"><span className="error">請填 1 以上的整數，修正前由第 1 筆起算。</span></p>}</div><p className="small">這裡以全部申請案計算。已有證明文件者，請先從清冊分出。</p></div>}
      {!shown.length && <p className="muted">沒有符合的案件。</p>}
      {groups.map(g => { if (left <= 0) return null; const rows = g.rows.slice(0, left); left -= rows.length; return <section key={g.village + g.section}><h3>{g.village || "未填村里"}　{g.section || "未填地段"}（{g.rows.length} 筆）</h3>{rows.map(r => <RowCard key={r.id} c={c} r={r} issues={issues.get(r.id) || []} />)}</section>; })}
      {shown.length > limit && <button className="btn ghost" onClick={() => setLimit(limit + 100)}>再顯示 100 筆（還有 {shown.length - limit} 筆）</button>}
      <p className="small">期限與勘查規定依<ExtLink href={officialUrl("M0090019")}>農業天然災害救助辦法</ExtLink>（115/06/29 修正），115/12/31 查核。這部辦法沒有每日自動核對，請看公告與現行條文。訂有三七五租約的田區，承租人可另外請求<Link to="/lease">歉收減租</Link>。</p>
      <p className="small">拍照可用<Link to="/survey">現勘照片紀錄</Link>，再把張數填回來。</p>
      {c.rows.length > 0 && <section className="card research-head"><h2>四、統計</h2><Totals sums={sums} /></section>}
    </div>
    <PrintSheet c={slow} issues={issues} />
  </>;
}
const PrintSheet = memo(function PrintSheet({ c, issues }: { c: DisasterCase; issues: Map<string, string[]> }) {
  const sums = totals(c), all = groupRows(c.rows);
  return <section className="area-print" aria-hidden><p className="print-title">農業天然災害勘查表</p><p>災害　{c.name || "—"}　　公告　{c.notice || "—"}　　地區　{c.region || "—"}　　列印日　{cnDate(today())}</p>
      {all.map(g => <div key={g.village + g.section}><h2>{g.village || "未填村里"}　{g.section || "未填地段"}</h2><table className="t"><thead><tr>{["地號", "代號", "土地", "申報作物", "申報", "現勘作物", "種植", "受災", "損害%", "照片", "待查事項"].map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{g.rows.map(r => <tr key={r.id}><td>{r.landNo}</td><td>{r.applicant}</td><td>{r.landArea}</td><td>{r.crop}</td><td>{r.declared}</td><td>{r.found}</td><td>{r.planted}</td><td>{r.damaged}</td><td>{r.loss}</td><td>{r.photos}</td><td>{(issues.get(r.id) || []).join("；")}</td></tr>)}</tbody></table></div>)}
      <h2>統計</h2><Totals sums={sums} /><p>面積單位為平方公尺。{ready(c) ? `標準依據　${c.source}（${cnDate(c.verifiedOn)}核對）。` : "救助標準未核實，未試算金額。"}</p><p className="sign"><span>承辦人</span><span>複核</span><span>主管</span></p></section>;
});
function Totals({ sums }: { sums: ReturnType<typeof totals> }) {
  return <div className="scroll-x" tabIndex={0} role="region" aria-label="作物統計"><table className="t"><thead><tr><th>作物</th><th>筆數</th><th>受災面積（平方公尺）</th><th>受災面積（公頃）</th><th>試算金額</th></tr></thead><tbody>{sums.map(t => <tr key={t.crop}><td>{t.crop}</td><td>{t.count}</td><td>{n2(t.damaged)}{t.pending > 0 && `（另有 ${t.pending} 筆版本衝突未計）`}</td><td>{(t.damaged / 10000).toLocaleString("zh-TW", { maximumFractionDigits: 4 })}</td><td>{money(t.amount)}</td></tr>)}</tbody></table></div>;
}
