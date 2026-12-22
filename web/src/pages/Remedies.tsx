import { Link, useSearchParams } from "react-router-dom";
import { CopyButton, CourseTag, ErrorBox, Loading, useAsync } from "../components/ui";
import { getInterps } from "../lib/data";
import { contains, remedies, issues } from "../lib/research";
import { letterDate } from "../lib/text";

export default function Remedies() {
  const [params, setParams] = useSearchParams();
  const { data, error } = useAsync(async () => remedies(await getInterps()), []);
  if (error) return <ErrorBox msg={error}/>;
  if (!data) return <Loading/>;
  const q = params.get("q") || "";
  const kind = params.get("kind") || "";
  const hits = data.filter(g => g.refs.some(({row}) => contains([g.title,issues[g.title],row.no,row.s,row.c].join(" "),q)));
  const visible = hits.filter(g => !kind || g.kind === kind);
  return <>
    <h1>行政裁判與訴願追查</h1>
    <section className="card research-head">
      <h2>從函文追查原案</h2>
      <p>以下為站內公文提及的案號、引文及決定書寄送函。寄送函文號可能與決定書字號不同。引文已整理空白，請核對原文及裁判是否確定，勿據片段推斷案件結果。</p>
      <div className="chips">
        <a className="chip" href="https://judgment.judicial.gov.tw/FJUD/default.aspx" target="_blank" rel="noreferrer">司法院裁判書查詢 ↗</a>
        <a className="chip" href="https://www.moa.gov.tw/redirect_link.php?theme=web_structure&id=2514410" target="_blank" rel="noreferrer">農業部訴願決定書查詢 ↗</a>
        <a className="chip" href="https://web.law.ntpc.gov.tw/Su_search01.aspx" target="_blank" rel="noreferrer">新北市訴願決定書 ↗</a>
      </div>
    </section>
    <div className="searchbox"><input type="search" aria-label="查裁判或訴願" placeholder="例如　農舍、併同移轉、107年度判字第266號" value={q} onChange={e => setParams({kind,q:e.target.value},{replace:true})}/>
      <button className="btn" onClick={() => setParams({})}>重設</button></div>
    <div className="chips research-tools">{["", ...new Set(data.map(g=>g.kind))].map(k=>
      <button className={kind===k ? "btn" : "chip"} key={k} aria-pressed={kind===k} onClick={()=>setParams({kind:k,q})}>{k || "全部"} {hits.filter(g=>!k||g.kind===k).length}</button>)}</div>
    {!visible.length && <p>查無符合引文。可切換至全部，或改用案號數字。</p>}
    <div className="grid">{visible.map(g => <article className="card" key={g.kind+g.title}>
      <div className="meta"><span className="tag neutral">{g.kind}</span>{g.refs.length} 筆來源 <CopyButton text={g.title} label="複製字號"/></div>
      <h2>{g.title}</h2>
      {issues[g.title] && <p className="callout"><strong>引文涉及的問題　</strong>{issues[g.title]}</p>}
      {g.refs.map(({row,quote},i) => <details key={row.id} open={i===0 || !!q}>
        <summary>{row.s || row.no}</summary>
        <p>{quote}</p>
        <Link to={"/interp/"+row.id}>查閱來源　{row.no} · {letterDate(row.d,row.yh)}</Link> <CourseTag fl={row.fl}/>
      </details>)}
    </article>)}</div>
  </>;
}
