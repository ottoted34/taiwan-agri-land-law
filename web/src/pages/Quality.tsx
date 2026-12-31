import { download as save } from "../lib/caseFile";
import { writeXlsx } from "../lib/xlsx";
import { roc } from "../lib/text";
import { scopes } from "../components/Evidence";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ErrorBox, Loading, Pager, useAsync, ValidityTag } from "../components/ui";
import { getInterps, getManifest, website } from "../lib/data";
import { contains } from "../lib/research";
import { sourceName } from "../lib/library";
import type { InterpIdx } from "../lib/types";

const queues: Record<string,(r:InterpIdx)=>boolean> = {
  "停止或變更線索": r => ["needs_review","amended_by_later"].includes(r.v) && !r.verified,
  "列名停止": r => !!r.passages?.some(p=>p.scope==="named"),
  "部分停止": r => !!r.passages?.some(p=>p.scope==="partial"),
  "引述待辨": r => !!r.passages?.some(p=>p.scope==="context"||p.scope==="reported"),
  "修法影響": r => r.v==="possibly_affected",
  "日期衝突": r => !!r.dating?.conflict,
  "引文可查": r => !!r.dating && !r.dating.conflict,
  "缺發文日期": r => !r.d,
  "另有原函待查": r => !!r.passages?.some(p=>p.missing.length),
  "原文待查": r => !r.c || ["unknown","number","excerpt"].includes(r.kind||"") || r.fl.includes("source_missing"),
  "已雙人複核": r => !!r.verified,
  "全部": () => true,
};

export default function Quality(){
  const d = useAsync(()=>Promise.all([getInterps(),getManifest()]),[]);
  const [core,setCore]=useState(true);
  const [filter,choose]=useState(Object.keys(queues)[0]);
  const [q,search]=useState("");
  const [page,go]=useState(1);
  if(d.error) return <ErrorBox msg={d.error}/>;
  if(!d.data) return <Loading/>;
  const [rows,man]=d.data;
  const scope=rows.filter(r=>!core||r.priority);
  const hits=scope.filter(r=>queues[filter](r)&&contains([r.no,r.ag,r.s,r.c,...(r.passages||[]).flatMap(p=>[p.docno,...p.missing])].join(" "),q));
  function download(){
    const body=hits.map(r=>[r.no,r.ag,r.d?roc(r.d):"日期待核",r.s,man.validity_labels[r.v]||r.v,sourceName(r),(r.passages||[]).map(p=>scopes[p.scope]+" "+p.docno).join("；"),website+"#/interp/"+r.id]);
    save("查核清單-"+filter+".xlsx",new Uint8Array(writeXlsx([["文號","機關","發文日期","主旨","效力查核資訊","來源","後續公文","網址"],...body],"查核清單")),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  }
  return <>
    <h1>函釋查核清單</h1>
    <p>優先列出與農用認定、設施容許兩辦法關聯的公文，排除課程摘錄。各項可能重疊，系統提示仍須人工查證。</p>
    <section className="card">
      <div className="row"><label><input type="checkbox" checked={core} onChange={()=>{setCore(!core);go(1);}}/> 只看兩辦法</label>
        <span>共 {scope.length} 筆 · 建置 {roc(man.built_at)}</span>
        <Link to="/sources">查各來源更新狀態</Link></div>
      <div className="chips research-tools">{Object.entries(queues).map(([key,test])=>
        <button key={key} aria-pressed={filter===key} className={"chip"+(filter===key?" on":"")} onClick={()=>{choose(key);go(1);}}>{key} · {scope.filter(test).length}</button>)}</div>
      <div className="searchbox"><input type="search" value={q} aria-label="查核清單內搜尋" placeholder="文號、機關或關鍵字" onChange={e=>{search(e.target.value);go(1);}}/></div>
      <p className="row"><strong aria-live="polite">{filter} · {hits.length} 筆</strong>
        <button className="chip" disabled={!hits.length} onClick={download}>下載清單 Excel</button><Link to="/contribute">補充公開依據</Link></p>
    </section>
    {hits.slice((page-1)*15,page*15).map(r=><article className="card" key={r.id}>
      <div className="meta">{r.no} · {r.d?roc(r.d):"日期待核"} · {sourceName(r)} <ValidityTag status={r.v} confirmed={r.verified}/></div>
      <Link to={"/interp/"+r.id}>{r.s||r.no}</Link>
      {r.passages?.map(p=><div className="small" key={p.source}>{scopes[p.scope]} · <Link to={"/interp/"+p.source}>{p.docno}</Link>
        {p.missing.map(no=><div key={no}>另有原函待查　{no}{" "}
          {p.leads?.[no] && <a href={p.leads[no]} target="_blank" rel="noreferrer">政府網站附件線索（全文待核） ↗</a>}
        </div>)}
      </div>)}
      {r.dating && <div className="small">引文日期{r.dating.conflict?"相互矛盾或與推估年不符":"待核"} · {r.dating.evidence.map(e=>roc(e.date)).join("、")}</div>}
    </article>)}
    {!hits.length && <p>此分類目前沒有符合的項目。</p>}
    <Pager page={page} total={hits.length} size={15} onPage={go}/>
  </>;
}
