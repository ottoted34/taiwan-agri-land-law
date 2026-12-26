import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { letterDate, roc } from "../lib/text";
import { getLaw } from "../lib/data";
import { disputes, pointMatch } from "../lib/review";
import { sourceName } from "../lib/library";
import type { InterpIdx } from "../lib/types";
import { ErrorBox, useAsync, ValidityTag } from "./ui";

function LawDates({id,date}:{id:string;date:string|null}) {
  const d = useAsync(()=>getLaw(id),[id]);
  if (d.error) return <ErrorBox msg={d.error}/>;
  if (!d.data) return null;
  const law = d.data;
  const versions = law.versions.filter(v=>v.full && v.date).sort((a,b)=>a.date!.localeCompare(b.date!));
  const current = versions.filter(v=>v.date===law.modified_date).slice(-1)[0];
  const old = date && versions.filter(v=>v.date!<=date).slice(-1)[0];
  const gap = old && [...law.versions,...law.histories].some(v=>v.date && v.date>old.date! && v.date<=date!);
  return <li><Link to={"/law/"+id}>{law.name}</Link>　修正 {roc(law.modified_date)}
    {old && current && old.date!<current.date! ? <>
      <div><Link to={"/law/"+id+"/compare?"+new URLSearchParams({a:old.id,b:current.id})}>比對發函時可查的舊版（{roc(old.date)}）與現版 →</Link></div>
      {gap && <small>期間另有異動但缺全文，這份舊版可能早於發函時適用版本。</small>}</> :
      <div className="tiny muted">{!date?"原函日期不詳，請核對沿革。":old && current && old.date===current.date?"發函前最近收錄版本與現版修正日相同。":"缺少發函時或最新版本全文，無法自動比對。"}</div>}
    </li>;
}

export default function Connections({r,rows}:{r:InterpIdx;rows:InterpIdx[]}) {
  const loc=useLocation();
  useEffect(()=>{ if (loc.hash==="#links") document.getElementById("links")?.scrollIntoView(); },[loc.hash,r.id]);
  const outgoing=rows.filter(x=>r.refs?.includes(x.id));
  const incoming=rows.filter(x=>x.refs?.includes(r.id));
  const points=disputes.filter(p=>pointMatch(r,p)).sort((a,b)=>Number(b.words.some(w=>r.s.includes(w)))-Number(a.words.some(w=>r.s.includes(w)))).slice(0,4);
  const missing=r.afa_refs?.filter(no=>!outgoing.some(x=>x.no.includes(no))) || [];
  const similar=rows.filter(x=>x.no!==r.no && !x.fl.includes("course_summary") && !outgoing.includes(x) && !incoming.includes(x))
    .map(x=>{
      const exact=r.rel.some(([law,key])=>key && x.rel.some(([l,k])=>l===law && key===k));
      const topic=x.tp.filter(t=>r.tp.includes(t)).length;
      const issue=points.some(p=>pointMatch(x,p));
      return {x,score:(exact?5:0)+(issue?4:0)+topic};
    }).filter(h=>h.score>0).sort((a,b)=>b.score-a.score || (b.x.d || "").localeCompare(a.x.d || ""));
  const newer=similar.filter(({x})=>r.d && x.d && x.d>r.d).slice(0,5);
  const others=similar.filter(h=>!newer.includes(h)).slice(0,5);
  function group(title:string, items:InterpIdx[]) {
    return <details open={items.length>0 && items.length<=5}><summary>{title}（{items.length}）</summary>
      <ul>{items.map(x=><li key={x.id}><Link to={"/interp/"+x.id}>{x.no}　{x.s || "未載主旨"}</Link>
        <div className="meta">{letterDate(x.d,x.yh)} · {sourceName(x)} <ValidityTag status={x.v}/></div></li>)}</ul>
    </details>;
  }
  return <section className="card research-head" id="links">
    <h2>引用與後續函釋</h2>
    <p className="small">依主旨及內文明載的字頭與文號比對，同號多筆請逐一核對。提及文號或有更新函文均不代表原函已被取代，請看上方效力查核資訊。</p>
    {group("本函提及的已收錄文件", outgoing)}
    {missing.map(no=><p key={no}><Link to={"/afa?q="+encodeURIComponent(no)}>追查農糧署引文　{no}</Link></p>)}
    {group("提及本函文號的文件",incoming)}
    <h3>相近爭點</h3>
    <div className="chips">{points.map(p=><Link className="chip" to={p.url} key={p.label}>{p.label}</Link>)}</div>
    <p className="small muted">按共同條次、爭點或主題推薦，每組最多五筆。日期未載時不推定先後。</p>
    {group("發文日較晚的相近函釋",newer.map(h=>h.x))}
    {group("其他相關函釋",others.map(h=>h.x))}
    {r.rel.length>0 && <><h3>法規版本</h3><ul>{Array.from(new Set(r.rel.map(([id])=>id))).map(id=><LawDates key={id} id={id} date={r.d}/>)}</ul>
      <small>依已收錄的修正日比對，施行日與過渡規定另請查證。</small></>}
  </section>;
}
