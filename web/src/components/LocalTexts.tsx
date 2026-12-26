import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { County, LocalText } from "../lib/types";
import { contains } from "../lib/research";
import { roc } from "../lib/text";
import Exports from "./Exports";

const statusLabels = {
  read:"入口可讀", partial:"部分可讀", timeout:"連線逾時", robots:"擷取規則限制",
  certificate:"憑證未通過", forbidden:"官網拒絕連線", unavailable:"暫時無法讀取"
};
export function scanStatus(c:County){
  return c.scan ? statusLabels[c.scan.status] : "尚無本次盤點";
}

export function LocalFinder({counties}:{counties:County[]}){
  const [query,search]=useState("");
  const entries=counties.flatMap(c=>(c.previews||[]).map(t=>({c,t})));
  const hits=entries.filter(({c,t})=>contains([c.name,t.name,t.docno,...t.articles.flat()].join(" "),query));
  if(!entries.length)return null;
  return <details className="card research-head">
    <summary>跨縣市查待核正文（{entries.length} 部）</summary>
    <p className="small">比對地方主管法規系統的文字、日期和發文字號。以下資料獨立列示，待管理者複核，不列入審查依據。</p>
    <div className="searchbox"><input type="search" aria-label="篩選待核正文" placeholder="例如　資材室、整地、造冊" value={query} onChange={e=>search(e.target.value)}/></div>
    <p role="status">{hits.length} 部符合</p>
    <ul>{hits.map(({c,t})=><li key={t.id}>
      <Link to={"/regions?area="+c.name+"&text="+t.id}>{t.name}</Link> · {t.articles.length} 條／點
    </li>)}</ul>
  </details>;
}

export function LocalRecord({doc,selected}:{doc:LocalText;selected:boolean}){
  const [q,search]=useState("");
  const heading=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(selected){
      heading.current?.focus({preventScroll:true});
      heading.current?.scrollIntoView({block:"center"});
    }
  },[selected]);
  const matches=doc.articles.filter(([label,body])=>contains(label+body,q));
  return <details className="local-record" open={selected||undefined}>
    <summary ref={heading}>{doc.name}（{doc.articles.length} 條／點）</summary>
    <p className="small">官方所列日期 {roc(doc.date)} · {doc.docno}<br/>
      <a href={doc.url} target="_blank" rel="noreferrer">至官方原文及附件 ↗</a>　本站擷取 <a href={"https://github.com/ottoted34/taiwan-agri-land-law/actions/runs/"+doc.run} target="_blank" rel="noreferrer">{doc.captured} ↗</a> ·
      {doc.comparison==="same"?" 最近比對相符":doc.comparison==="changed"?" 官方內容有異動，請另查最新原文":" 尚無最新比對結果"}</p>
    {doc.comparison==="changed"&&<p role="alert" className="callout danger">以下為異動前留存文字。請先查證官方版本。</p>}
    <div className="searchbox"><input aria-label={"篩選"+doc.name} placeholder="在本篇搜尋條次或用語" type="search" value={q} onChange={e=>search(e.target.value)}/></div>
    {matches.map(([label,body])=><section key={label}><h4>{label}</h4><div className="doc">{body}</div></section>)}
    {!matches.length && <p>沒有相符段落。</p>}
    {!!doc.attachments.length && <><h4>官方附件（連至原機關）</h4><ul>{doc.attachments.map(a=>
      <li key={a.url}><a href={a.url} target="_blank" rel="noreferrer">{a.name} ↗</a></li>)}</ul></>}
    <p className="small">匯出包含全部條文、附件連結及核對欄，供內部查核。</p>
    <Exports name="地方規定待核工作單" version={doc.captured} entries={[{title:doc.name,lines:[
      "待人工查核，請勿直接作為審查依據。"+(doc.comparison==="changed"?"已偵測官方異動。":""),
      doc.docno+"　"+doc.date,doc.url,...doc.articles.map(a=>a.join("　")),
      ...doc.attachments.map(a=>a.name+"　"+a.url),
      "□ 名稱及文號　□ 全部條次及附表　□ 修正、廢止與施行日　□ 管轄區及適用要件",
      "核對結果、依據與日期　________________________"]}]}/>
  </details>;
}
