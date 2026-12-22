import { Link, useSearchParams } from "react-router-dom";
import { getInterps } from "../lib/data";
import { CopyButton, CourseTag, ErrorBox, Loading, useAsync } from "../components/ui";
import { letterDate } from "../lib/text";
import { contains } from "../lib/research";

export default function Courses() {
  const [params, set] = useSearchParams();
  const q = params.get("q") || "";
  const course = params.get("course") || "";
  const {data, error} = useAsync(async () => (await getInterps()).filter(r => r.courses?.length), []);
  if (error) return <ErrorBox msg={error} />;
  if (!data) return <Loading/>;
  const courses = [...new Set(data.flatMap(r=>r.courses || []))].sort();
  const hits = data.filter(r => (!course || r.courses?.includes(course)) && contains([r.no,r.c,r.courses?.join(" ")].join(" "), q));
  return <>
    <Link to="/afa">← 農糧署函釋與引文追查</Link>
    <h1>教育訓練講義索引</h1>
    <p>按講義追查引用文號。同一封函可出現在多份教材。此處僅列尚待取得原函的摘錄，取得正式資料後可至全站搜尋核對。</p>
    <div className="grid cols-3">{courses.map(c => <button key={c} aria-pressed={c===course}
        className="card facility" onClick={()=>set({q,course:c===course ? "" : c})}>
      <strong>{c}</strong><div>{data.filter(r=>r.courses?.includes(c)).length} 筆摘錄</div>
    </button>)}</div>
    <div className="searchbox research-tools"><input type="search" aria-label="查講義" placeholder="查文號、設施或講義名稱" value={q} onChange={e=>set({course,q:e.target.value},{replace:true})}/>
      <button className="btn" onClick={()=>set({})}>看全部</button></div>
    <p role="status">符合 {hits.length} 筆，摘錄不代表函釋全文或現行效力。</p>
    <div className="grid">{hits.map(r=><article key={r.id} className="card">
      <div className="meta"><CourseTag fl={r.fl}/>{letterDate(r.d,r.yh)} <CopyButton text={r.no} label="複製文號"/></div>
      <h2><Link to={"/interp/"+r.id}>{r.no}</Link></h2>
      <p>{r.c.slice(0,240)}{r.c.length>240 && "…"}</p>
      {r.courses?.map(c=><div key={c} className="small muted">{c}</div>)}
      <Link to={"/search?type=interp&q="+encodeURIComponent(r.no)}>按文號核對站內資料</Link>
    </article>)}</div>
  </>;
}
