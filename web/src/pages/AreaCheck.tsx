import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ExtLink } from "../components/ui";
import {
  checkArea, convertArea, emptyCase, exportCase, importCase, KINDS, MAX_ROWS, newFacility, newParcel, parcelName, parseArea, showArea, showDiff, showPercent, UNITS,
  type AreaCase, type Facility, type Issue, type Kind, type Parcel, type Result, type Unit,
} from "../lib/area";
import example from "../lib/area-example.json";
import { today } from "../lib/caseFile";
import { cnDate } from "../lib/gov";
import { areaCase, isBlank, setAreaCase, useAreaCase } from "../lib/areaStore";
import { rules } from "../lib/review";

const LEVELS = { error: "需修正", missing: "待填", warn: "提醒" } as const;
const patch = (p: Partial<AreaCase>) => setAreaCase({ ...areaCase(), ...p });
const patchParcel = (id: string, p: Partial<Parcel>) => patch({ parcels: areaCase().parcels.map(x => x.id === id ? { ...x, ...p } : x) });
const patchFacility = (id: string, p: Partial<Facility>) => patch({ facilities: areaCase().facilities.map(x => x.id === id ? { ...x, ...p } : x) });
const replaceOk = () => isBlank(areaCase()) || confirm("目前填寫的內容會被取代，且無法復原。要繼續嗎？");

/** 欄位下方只顯示錯誤與提醒。待填項目集中在檢核結果，避免一開始就滿版紅字。 */
function Notes({ path, issues }: { path: string; issues: Issue[] }) {
  const mine = issues.filter(i => i.path === path && i.level !== "missing");
  return mine.length ? <span id={path + ".note"} className="area-notes">{mine.map(i => <span key={i.message} className={i.level}>{LEVELS[i.level]}　{i.message}</span>)}</span> : null;
}
function Field({ path, label, value, onChange, issues, area, placeholder }: {
  path: string; label: string; value: string; onChange: (v: string) => void; issues: Issue[]; area?: boolean; placeholder?: string;
}) {
  const mine = issues.filter(i => i.path === path && i.level !== "missing");
  return <div><label htmlFor={path}>{label}</label>
    <input id={path} value={value} placeholder={placeholder} inputMode={area ? "decimal" : undefined} autoComplete="off" maxLength={2000}
      aria-invalid={mine.some(i => i.level === "error") || undefined} aria-describedby={mine.length ? path + ".note" : undefined}
      onChange={e => onChange(e.target.value)} />
    <Notes path={path} issues={issues} /></div>;
}
const RECORDS = [["measured", "圖測面積（平方公尺）"], ["declared", "申報面積（平方公尺）"], ["accepted", "審查採認面積（平方公尺）"]] as const;

function ParcelCard({ p, i, issues }: { p: Parcel; i: number; issues: Issue[] }) {
  const at = "parcels." + p.id;
  const field = (k: Exclude<keyof Parcel, "id" | "inScope">, label: string, area = false, placeholder = "") =>
    <Field key={k} path={`${at}.${k}`} label={label} value={p[k]} area={area} placeholder={placeholder} issues={issues} onChange={v => patchParcel(p.id, { [k]: v })} />;
  return <fieldset className="card">
    <legend>第 {i + 1} 筆土地</legend>
    <div className="area-fields four">
      {field("county", "縣市")}{field("town", "鄉鎮市區")}{field("section", "地段")}{field("subsection", "小段", false, "沒有可留空")}
      {field("parent", "地號（母號）", false, "例 0012")}{field("child", "地號（子號）", false, "例 0001，沒有可留空")}
      {field("registered", "登記面積（平方公尺）", true)}{field("included", "要計入的面積（平方公尺）", true)}
    </div>
    <div className="row">
      <label className="area-check"><input id={at + ".inScope"} type="checkbox" checked={p.inScope} onChange={e => patchParcel(p.id, { inScope: e.target.checked })} /> 這筆土地要計入</label>
      <button className="btn ghost small" disabled={!p.registered.trim()} onClick={() => patchParcel(p.id, { included: p.registered })}>全部計入（同登記面積）</button>
      <div className="spacer" />
      <button className="btn ghost small" aria-label={`刪除第 ${i + 1} 筆土地`} onClick={() => {
        if (!confirm(`刪除第 ${i + 1} 筆土地，並移除各設施在這筆土地的分配面積？`)) return;
        const c = areaCase();
        patch({ parcels: c.parcels.filter(x => x.id !== p.id), facilities: c.facilities.map(f => ({ ...f, allocations: f.allocations.filter(a => a.parcel !== p.id) })) });
      }}>刪除</button>
    </div>
    <Notes path={at + ".inScope"} issues={issues} />
    <details open={RECORDS.some(([k]) => p[k]) || !!p.note || undefined}><summary>圖測、申報、審查採認面積與備註（另存，不自動帶入計算）</summary>
      <div className="area-fields">{RECORDS.map(([k, label]) => field(k, label, true))}{field("note", "備註或差異理由")}</div>
    </details>
  </fieldset>;
}

function FacilityCard({ f, i, parcels, issues }: { f: Facility; i: number; parcels: Parcel[]; issues: Issue[] }) {
  const at = "facilities." + f.id;
  const field = (k: "name" | "reason" | "area" | "measured" | "declared" | "accepted", label: string, area = false, placeholder = "") =>
    <Field key={k} path={`${at}.${k}`} label={label} value={f[k]} area={area} placeholder={placeholder} issues={issues} onChange={v => patchFacility(f.id, { [k]: v })} />;
  const value = (id: string) => f.allocations.find(a => a.parcel === id)?.area || "";
  const allocate = (id: string, area: string) => patchFacility(f.id, { allocations: parcels.flatMap(p => {
    const v = p.id === id ? area : value(p.id);
    return v ? [{ parcel: p.id, area: v }] : [];
  }) });
  const rest = (id: string) => {
    const all = parseArea(f.area);
    if (all === null) return null;
    let n = all;
    for (const a of f.allocations) if (a.parcel !== id && a.area.trim()) {
      const used = parseArea(a.area);
      if (used === null) return null;
      n -= used;
    }
    return n < 0n ? null : `${n / 1000000n}.${String(n % 1000000n).padStart(6, "0")}`.replace(/\.?0+$/, "");
  };
  return <fieldset className="card">
    <legend>第 {i + 1} 項設施</legend>
    <div className="area-fields four">
      {field("name", "設施名稱")}
      <div><label htmlFor={at + ".kind"}>類別</label>
        <select id={at + ".kind"} value={f.kind} onChange={e => patchFacility(f.id, { kind: e.target.value as Kind })}>
          {Object.entries(KINDS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></div>
      {field("area", "設施總面積（平方公尺）", true)}
      {field("reason", f.kind === "excluded" ? "排除計算的理由（必填）" : "列計理由或依據")}
    </div>
    <div id={at + ".allocations"} tabIndex={-1} role="group" aria-label={`第 ${i + 1} 項設施分配面積`}>
      <strong>分配到各筆土地（平方公尺）</strong> <span className="small muted">總面積只計一次，各筆分配加總須等於總面積。</span>
      <Notes path={at + ".allocations"} issues={issues} />
      <div className="area-fields">{parcels.map((p, n) => { const left = rest(p.id); return <div key={p.id} className="area-allocation">
        <Field path={`${at}.allocations.${p.id}`} label={`第 ${n + 1} 筆　${parcelName(p)}${p.inScope ? "" : "（範圍外）"}`} area value={value(p.id)} issues={issues} onChange={v => allocate(p.id, v)} />
        <button className="btn ghost small" disabled={left === null} aria-label={`第 ${n + 1} 筆土地帶入剩餘面積`} onClick={() => allocate(p.id, left === "0" ? "" : left!)}>帶入剩餘面積</button>
      </div>; })}</div>
    </div>
    <details open={RECORDS.some(([k]) => f[k]) || undefined}><summary>圖測、申報、審查採認面積（另存，不自動帶入計算）</summary>
      <div className="area-fields">{RECORDS.map(([k, label]) => field(k, label, true))}</div>
    </details>
    <div className="row"><div className="spacer" /><button className="btn ghost small" aria-label={`刪除第 ${i + 1} 項設施`} onClick={() => {
      if (confirm(`刪除第 ${i + 1} 項設施？`)) patch({ facilities: areaCase().facilities.filter(x => x.id !== f.id) });
    }}>刪除</button></div>
  </fieldset>;
}

function statusText(r: Result, unit: Unit) {
  if (r.status === "pending") return "適用基準待確認";
  if (r.status === "equal") return "等於所填上限，剩餘 0 " + UNITS[unit].label;
  return (r.status === "over" ? "超過所填上限 " : "距所填上限剩餘 ") + showDiff(r.diff!, unit);
}
function Outcome({ c, r, unit }: { c: AreaCase; r: Result; unit: Unit }) {
  const show = (n: bigint) => showArea(n, unit);
  const limit = c.limit.normalize("NFKC").trim();
  return <>
    <p className={"area-status " + r.status}><strong>{statusText(r, unit)}</strong></p>
    <dl className="kv">
      <dt>分母</dt><dd>{show(r.base)}（{c.parcels.filter(p => p.inScope).length} 筆土地「要計入的面積」加總）</dd>
      <dt>既有</dt><dd>{show(r.existing)}</dd>
      <dt>本次申請</dt><dd>{show(r.applied)}</dd>
      <dt>合計</dt><dd><strong>{show(r.total)}</strong></dd>
      <dt>占比</dt><dd><strong>{showPercent(r.total, r.base)}</strong></dd>
      <dt>適用上限</dt><dd>{r.allowed ? `${limit}%，即 ${showDiff(r.allowed, unit)}` : "未填"}</dd>
      <dt>依據</dt><dd>{c.basis.trim() || "未填"}</dd>
      {r.excluded > 0n && <><dt>排除計算</dt><dd>{show(r.excluded)}（未計入合計）</dd></>}
      {r.outside > 0n && <><dt>範圍外</dt><dd>{show(r.outside)}（設施坐落在未列入範圍的土地，未計入合計）</dd></>}
    </dl>
    <h3>計算式</h3>
    <ul className="area-formula">
      <li>合計 ＝ 既有 {show(r.existing)} ＋ 本次 {show(r.applied)} ＝ {show(r.total)}</li>
      <li>占比 ＝ {show(r.total)} ÷ {show(r.base)} × 100 ＝ {showPercent(r.total, r.base)}</li>
      {r.allowed && <li>上限面積 ＝ {show(r.base)} × {limit}% ＝ {showDiff(r.allowed, unit)}</li>}
      {r.allowed && <li>{r.status === "over" ? <>超過 ＝ {show(r.total)} － {showDiff(r.allowed, unit)}</> : <>剩餘 ＝ {showDiff(r.allowed, unit)} － {show(r.total)}</>} ＝ {showDiff(r.diff!, unit)}</li>}
    </ul>
    <h3>各筆土地明細</h3>
    <div className="scroll-x" tabIndex={0} role="region" aria-label="各筆土地明細"><table className="t area-table">
      <thead><tr><th>土地</th><th>登記</th><th>計入</th><th>既有</th><th>本次</th><th>占比</th></tr></thead>
      <tbody>{c.parcels.map((p, i) => { const row = r.rows[i]; return <tr key={p.id}>
        <td>{parcelName(p)}{!p.inScope && "（範圍外）"}</td><td>{show(parseArea(p.registered)!)}</td><td>{p.included.trim() ? show(row.included) : "—"}</td>
        <td>{show(row.existing)}</td><td>{show(row.applied)}</td><td>{row.included ? showPercent(row.existing + row.applied, row.included) : "—"}</td></tr>; })}</tbody>
    </table></div>
    <p className="small muted">本結果只比對所填數字，不判斷能否核准。計算以平方公尺原值進行，顯示時才四捨五入，經捨入者加註「約」。</p>
  </>;
}

/** 列印專用。畫面上隱藏，列印時取代整個編輯畫面。 */
function PrintSheet({ c, r, issues, unit }: { c: AreaCase; r: Result | null; issues: Issue[]; unit: Unit }) {
  const cell = (s: string) => s.trim() || "—";
  const table = (head: string[], rows: ReactNode[][]) => <table className="t"><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((row, i) => <tr key={i}>{row.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</tbody></table>;
  return <section className="area-print" aria-hidden>
    <p className="print-title">設施占地比例試算工作單</p>
    <p>案件　{cell(c.title)}　　列印日　{cnDate(today())}<br />計算範圍　{cell(c.scope)}<br />備註　{cell(c.note)}</p>
    <h2>一、土地（平方公尺）</h2>
    {table(["序", "地籍", "登記", "圖測", "申報", "審查採認", "計入", "是否計入", "備註"], c.parcels.map((p, i) =>
      [i + 1, parcelName(p), cell(p.registered), cell(p.measured), cell(p.declared), cell(p.accepted), cell(p.included), p.inScope ? "是" : "否", cell(p.note)]))}
    <h2>二、設施（平方公尺）</h2>
    {c.facilities.length ? table(["序", "設施", "類別", "總面積", "圖測", "申報", "審查採認", "分配", "理由"], c.facilities.map((f, i) =>
      [i + 1, cell(f.name), KINDS[f.kind], cell(f.area), cell(f.measured), cell(f.declared), cell(f.accepted),
        f.allocations.map(a => `第 ${c.parcels.findIndex(p => p.id === a.parcel) + 1} 筆 ${a.area}`).join("、") || "—", cell(f.reason)])) : <p>未登錄設施。</p>}
    <h2>三、檢核結果</h2>
    {r ? <Outcome c={c} r={r} unit={unit} /> : <p>尚有待填或需修正項目，未產生結果。</p>}
    {issues.length > 0 && <><h2>四、待處理事項</h2><ul>{issues.map((x, i) => <li key={i}>{LEVELS[x.level]}　{where(c, x.path)}{x.message}</li>)}</ul></>}
    <p>非官方工具，結果供承辦人查核，不構成准駁。適用上限、計入範圍及例外應以主管機關現行規定及個案審認為準。</p>
    <p className="sign"><span>承辦人</span><span>複核</span><span>主管</span></p>
  </section>;
}

function where(c: AreaCase, path: string) {
  const [group, id, , target] = path.split(".");
  if (group === "parcels" && id) return `第 ${c.parcels.findIndex(p => p.id === id) + 1} 筆土地　`;
  if (group === "facilities") return `第 ${c.facilities.findIndex(f => f.id === id) + 1} 項設施${target ? `・第 ${c.parcels.findIndex(p => p.id === target) + 1} 筆土地` : ""}　`;
  return "";
}

function Converter() {
  const [value, setValue] = useState("");
  const [from, setFrom] = useState<Unit>("ping");
  const out = value.trim() ? convertArea(value, from) : null;
  return <details className="card"><summary>單位換算（平方公尺、公頃、坪）</summary>
    <div className="area-fields"><div><label htmlFor="convert">數值</label><input id="convert" inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} /></div>
      <div><label htmlFor="convert-unit">單位</label><select id="convert-unit" value={from} onChange={e => setFrom(e.target.value as Unit)}>{Object.entries(UNITS).map(([k, u]) => <option key={k} value={k}>{u.name}</option>)}</select></div></div>
    <p role="status">{out ? `${out.m2} 平方公尺 ＝ ${out.ha} 公頃 ＝ ${out.ping} 坪` : value.trim() ? "請填非負數字，小數最多 6 位。" : ""}</p>
    <p className="small muted">1 坪 ＝ 400／121 平方公尺。上方欄位一律填平方公尺。</p></details>;
}

export default function AreaCheck() {
  const c = useAreaCase();
  const [unit, setUnit] = useState<Unit>("m2");
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: "" });
  const { issues, result } = checkArea(c);
  const blank = isBlank(c);
  const full = <p className="small">已達 {MAX_ROWS} 筆上限，請另建案件。</p>;
  const load = async (file: File) => {
    try {
      if (file.size > 50_000_000) throw new Error("檔案超過 50 MB");
      const next = importCase(await file.text());
      if (!replaceOk()) return;
      setAreaCase(next);
      setMsg({ text: `已匯入 ${next.parcels.length} 筆土地、${next.facilities.length} 項設施。` });
    } catch (e) { setMsg({ text: "無法匯入：" + (e as Error).message + "。目前內容未變更。", bad: true }); }
  };
  const save = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([exportCase(c)], { type: "application/json" }));
    link.download = `面積檢核_${new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" })}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    setMsg({ text: "已存成案件檔。檔案含所填地籍資料，請依機關規定保管。" });
  };
  const go = (path: string) => {
    const el = document.getElementById(path);
    el?.closest("details")?.setAttribute("open", "");
    el?.focus();
  };
  const text = (k: "title" | "scope" | "limit" | "basis" | "note", label: string, placeholder = "", area = false) =>
    <Field path={k} label={label} value={c[k]} placeholder={placeholder} area={area} issues={issues} onChange={v => patch({ [k]: v })} />;
  return <>
    <div className="area-tool intake no-print">
      <h1>設施占地比例試算</h1>
      <p>一案有多筆土地或多棟設施時，算出設施合計占土地的比例，以及距離上限還剩多少或超過多少。</p>
      <p className="small">有地籍圖或設施圖檔時，可先用<Link to="/overlay">地籍套繪量測</Link>量出面積，再帶到這裡。</p>
      <div className="callout"><strong>試辦階段請用虛構案件。</strong>內容只在這個分頁的記憶體運算，不上傳，也不存入瀏覽器。重新整理或關閉分頁就會消失，需要保留請存成案件檔。</div>
      <div className="row research-tools">
        <button className="btn ghost small" onClick={() => { if (replaceOk()) { setAreaCase(importCase(JSON.stringify(example))); setMsg({ text: "已載入虛構範例。40% 只是示範輸入。" }); } }}>載入虛構範例</button>
        <label className="btn ghost small area-file">開啟案件檔<input type="file" accept=".json,application/json" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void load(f); }} /></label>
        <button className="btn ghost small" onClick={save}>存成案件檔</button>
        <button className="btn ghost small" onClick={() => window.print()}>列印工作單</button>
        <button className="btn ghost small" onClick={() => { if (blank || confirm("清除這個案件的全部內容？清除後無法復原。")) { setAreaCase(emptyCase()); setMsg({ text: "已清除暫存。" }); } }}>清除暫存</button>
      </div>
      <p role={msg.bad ? "alert" : "status"} className={msg.bad ? "callout danger" : "small"}>{msg.text}</p>

      <section className="card"><h2>一、案件與適用基準</h2>
        <div className="area-fields">{text("title", "案件代稱", "例 虛構案件甲")}{text("scope", "計算範圍說明", "例 兩筆土地合併計算")}
          {text("limit", "適用上限（%）", "未確認請留空", true)}{text("basis", "上限依據", "例 法規條次、附表或函釋文號")}{text("note", "備註")}</div>
        <p className="small">上限須由承辦人依案型確認，本工具不預填。可查<Link to={`/law/${rules.permit}#a-7`}>容許辦法第 7 條</Link>的總面積規定與例外、<Link to="/annex">設施附表</Link>及<Link to="/regions">縣市規定</Link>，
          並核對<ExtLink href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=M0020022">官方現行條文</ExtLink>。</p>
      </section>

      <h2>二、土地</h2>
      {c.parcels.map((p, i) => <ParcelCard key={p.id} p={p} i={i} issues={issues} />)}
      <button id="parcels" className="btn ghost" disabled={c.parcels.length >= MAX_ROWS} onClick={() => patch({ parcels: [...c.parcels, newParcel(c.parcels)] })}>＋ 新增土地</button>{c.parcels.length >= MAX_ROWS && full}

      <h2>三、設施</h2>
      {!c.facilities.length && <p className="muted">尚未登錄設施。請分別新增既有、本次申請及排除計算的設施。</p>}
      {c.facilities.map((f, i) => <FacilityCard key={f.id} f={f} i={i} parcels={c.parcels} issues={issues} />)}
      <button className="btn ghost" disabled={c.facilities.length >= MAX_ROWS} onClick={() => patch({ facilities: [...c.facilities, newFacility(c.facilities)] })}>＋ 新增設施</button>{c.facilities.length >= MAX_ROWS && full}

      <h2>四、檢核結果</h2>
      <section className="card research-head">
        <div className="row"><label htmlFor="show-unit">顯示單位</label>
          <select id="show-unit" className="area-unit" value={unit} onChange={e => setUnit(e.target.value as Unit)}>{Object.entries(UNITS).map(([k, u]) => <option key={k} value={k}>{u.name}</option>)}</select></div>
        <div aria-live="polite">{result ? <Outcome c={c} r={result} unit={unit} /> : <p><strong>尚有 {issues.filter(i => i.level !== "warn").length} 項待填或需修正，完成後顯示結果。</strong></p>}</div>
        {issues.length > 0 && <ul className="area-issues">{issues.map((x, i) => <li key={i}><button className="linklike" onClick={() => go(x.path)}>
          <span className={"tag " + (x.level === "error" ? "danger" : x.level === "warn" ? "warn" : "neutral")}>{LEVELS[x.level]}</span> {where(c, x.path)}{x.message}</button></li>)}</ul>}
      </section>
      <Converter />
    </div>
    <PrintSheet c={c} r={result} issues={issues} unit={unit} />
  </>;
}
