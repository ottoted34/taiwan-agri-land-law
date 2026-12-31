import { roc } from "../lib/text";
import { Link } from "react-router-dom";
import type { InterpIdx, InterpDetail } from "../lib/types";

export function Timeline({r,rows,item}:{r:InterpDetail; rows:InterpIdx[]; item:InterpIdx}){
  const events=[{date:r.date,label:"原函 · "+r.docno,path:""}];
  for(const b of r.validity.basis){
    if(b.type==="law_amendment") events.push({date:String(b.amended_on), label:"相關法規修正 · "+b.law_name, path:"/law/"+b.law_id+"/compare"});
    if(b.type==="manual") events.push({date:String(b.reviewed_at), label:"本站複核 · "+b.reviewed_by,path:""});
  }
  for(const other of rows.filter(x=>x.refs?.includes(r.id))){
    const flag=r.validity.basis.find(b=>b.by_id===other.id);
    events.push({date:other.d, label:(other.kind==="excerpt"?"講義引述":flag?.type==="cessation_signal"?"停止適用線索":flag?.type==="amend_signal"?"補充線索":"提及本函")+" · "+other.no,path:"/interp/"+other.id});
  }
  return <section className="card research-head">
    {item.dating && <div className="callout">
      <strong>{item.dating.conflict?"引文有衝突，請調原函核對":"引文中的日期待查證"}</strong>
      <p className="small">下列日期取自其他文件對本字號的引述，未納入發文日期及匯出引用。</p>
      {item.dating.evidence.map(e=><div key={e.date}>{roc(e.date)}　{e.sources.map(id=>
        <Link key={id} to={"/interp/"+id}>{rows.find(x=>x.id===id)?.no} ↗　</Link>)}</div>)}
    </div>}
    <details><summary>公文與修法時間軸（{events.length}）</summary>
      <p>依已收錄資料排列，無日期者列於最後。提及字號不等同變更效力。</p>
      <ol>{events.sort((a,b)=>(a.date||"9999").localeCompare(b.date||"9999")).map((e,i)=>
        <li key={i}>{e.date?roc(e.date):"日期待核"}　{e.path?<Link to={e.path}>{e.label}</Link>:e.label}</li>)}</ol>
    </details>
    <div className="row small"><Link to="/quality">查核清單</Link><Link to={"/contribute?id="+r.id}>補充這筆公文的依據</Link></div>
  </section>;
}
