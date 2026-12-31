import { Link, useSearchParams } from "react-router-dom";
import { ErrorBox, Loading, useAsync, ValidityTag } from "../components/ui";
import { getManifest, getUpdates } from "../lib/data";
import { dt, roc } from "../lib/text";
import type { UpdateRow } from "../lib/types";

const TABS: [string, string][] = [["", "全部"], ["law", "法規"], ["interp", "函釋"]];
export function byMonth(rows: UpdateRow[]) {
  const out = new Map<string, UpdateRow[]>();
  for (const r of rows) { const m = r.d.slice(0, 7); out.set(m, [...(out.get(m) || []), r]); }
  return [...out];
}

export default function Updates() {
  const d = useAsync(() => Promise.all([getUpdates(), getManifest()]), []);
  const [sp, set] = useSearchParams();
  const type = sp.get("type") || "";
  if (d.error) return <ErrorBox msg={d.error} />;
  if (!d.data) return <Loading what="更新紀錄" />;
  const [{ since, rows }, man] = d.data;
  const months = byMonth(rows.filter(r => !type || r.t === type));
  return <>
    <h1>最近更新</h1>
    <p>近一年修正的法規與發布的函釋，按官方日期排列。</p>
    <div className="chips" role="group" aria-label="類別">{TABS.map(([k, label]) =>
      <button key={k} className="chip" aria-pressed={type === k} onClick={() => set(k ? { type: k } : {}, { replace: true })}>{label} {rows.filter(r => !k || r.t === k).length}</button>)}</div>
    {!months.length && <p>近一年沒有收錄到更新。</p>}
    {months.map(([m, list]) => <section key={m} className="card updates"><h2>{+m.slice(0, 4) - 1911} 年 {+m.slice(5)} 月</h2>
      {list.map(r => <Row key={r.t + r.id + r.d} r={r} />)}</section>)}
    <p className="small muted">起算日 {roc(since)}。本站最近同步 {dt(man.last_success_any)}，官方網站較晚上架的函釋會較晚出現。未載日期的函釋不在此列。
      要看本站新補的舊函釋，請到<Link to="/search?type=interp&sort=seen">按收錄時間排列的函釋</Link>。</p>
  </>;
}

function Row({ r }: { r: UpdateRow }) {
  const law = r.t === "law";
  return <div className="result">
    <div className="meta"><span className={"tag " + (law ? "law" : "interp")}>{law ? "法規" : "函釋"}</span><span>{roc(r.d)}</span>
      {r.cty && <span className="tag neutral">{r.cty}</span>}{r.v && <ValidityTag status={r.v} />}</div>
    <h3><Link to={(law ? "/law/" : "/interp/") + r.id}>{r.s}</Link></h3>
    {r.x && <div className="small">{r.x}</div>}
    {r.cmp && <div className="small"><Link to={`/law/${r.id}/compare?${new URLSearchParams({ a: r.cmp.a, b: r.cmp.b })}`}>比對 {roc(r.cmp.d)} 版條文 →</Link>
      {r.cmp.gap && <span className="muted">　兩版之間另有其他修正，差異不全是這次修的</span>}</div>}
    {r.seen && r.seen.slice(0, 7) > r.d.slice(0, 7) && <div className="tiny muted">本站 {roc(r.seen)} 收錄</div>}
  </div>;
}
