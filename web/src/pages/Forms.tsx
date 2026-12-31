import { roc } from "../lib/text";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getManifest, getLaw } from "../lib/data";
import { useShelf, updateShelf } from "../lib/library";
import { contains } from "../lib/research";
import { rules, titles } from "../lib/review";
import { sheets, official, sanxia, taichung } from "../lib/forms";
import { ErrorBox, Loading, useAsync } from "../components/ui";
import Exports from "../components/Exports";

export default function Forms(){
  const [params,set]=useSearchParams();
  const area=params.get("area")||"";
  const {county=""}=useShelf();
  const [q,search]=useState("");
  const d=useAsync(()=>Promise.all([getManifest(),getLaw(rules.land),getLaw(rules.permit)]),[]);
  if(d.error)return <ErrorBox msg={d.error}/>;
  if(!d.data)return <Loading/>;
  const [man,land,permit]=d.data;
  const counties=man.counties||[];
  const local=counties.filter(c=>!county||county===c.name);
  const match=(s:string)=>contains(s,q);
  const list=sheets.filter(([a,t])=>(!area||a===area)&&match(t));
  const links=local.flatMap(c=>(c.services||[]).filter(x=>!x.title.includes("問答")&&match(x.title+c.name)&&
    (!area||(area==="permit")===/設施|容許/.test(x.title))).map(x=>({...x,provider:c.name})));
  const town=area!=="permit"&&(!county||county==="新北市")?official.filter(s=>match("新北市三峽區公所"+s)):[];
  const txg=county==="臺中市"?taichung.filter(([a,t])=>(!area||!a||a===area)&&match(t)):[];
  const attachments=[land,permit].filter(l=>!area||l.id===(area==="land"?rules.land:rules.permit))
    .flatMap(l=>l.attachments.filter(x=>x.url&&match(x.name)).map(x=>({...x,law:l.name,md:l.modified_date})));
  const templates=area==="permit"?[]:[["shared-agreement","分管契約書圖"],["shared-declaration","共有人違規切結書"]].filter(([,name])=>match(name));
  return <>
    <h1>農地表件中心</h1>
    <p>送件前請先核對受理機關、適用地區與最新版。本站工作紙只供整理資料。<Link to="/contribute">補充官方表件</Link></p>
    <div className="card research-head">
      <div className="searchbox"><input type="search" aria-label="搜尋表件" value={q} onChange={e=>search(e.target.value)} placeholder="試試看「分管」、「經營計畫」或「展延」"/></div>
      <div className="chips research-tools">{[["","全部"],["land","農用證明"],["permit","設施容許"]].map(([k,label])=>
        <button key={k} className={"chip"+(area===k?" on":"")} aria-pressed={area===k} onClick={()=>set(k?{area:k}:{})}>{label}</button>)}
        <label>常用縣市　<select className="field" value={county} onChange={e=>updateShelf({county:e.target.value})}>
          <option value="">全部縣市</option>{counties.map(c=><option key={c.name}>{c.name}</option>)}</select></label>
      </div>
    </div>
    <h2>官方申辦與表件</h2>
    {town.length>0 && <section className="card">
      <h3><a href={sanxia} target="_blank" rel="noreferrer">新北市三峽區公所下載頁 ↗</a></h3>
      <p className="small">115/12/26 查閱 · 依公所附件編號選取 Word、ODT 或 PDF，其他轄區請向受理機關確認。</p>
      <ul>{town.map(s=><li key={s}><a href={sanxia} target="_blank" rel="noreferrer">{s}</a></li>)}</ul>
    </section>}
    {txg.length>0 && <section className="card">
      <h3>臺中市政府與區公所書表</h3>
      <p className="small">115/12/31 查閱。各區公所的版本與更新日期不同，部分表件較舊，使用前請確認是現行表件。</p>
      <ul>{txg.map(([,name,url])=><li key={url}><a href={url} target="_blank" rel="noreferrer">{name} ↗</a></li>)}</ul>
    </section>}
    <ul>{links.map(x=><li key={x.url}>{x.provider}　<a href={x.url} target="_blank" rel="noreferrer">{x.title} ↗</a></li>)}</ul>
    {!town.length&&!links.length&&!txg.length&&<p>尚無符合的地方表件。<Link to="/regions">查縣市政府入口</Link></p>}
    {!!attachments.length&&<details className="card"><summary>中央法規附件（{attachments.length}）</summary>
      <ul>{attachments.map(x=><li key={x.url}><a href={x.url!} target="_blank" rel="noreferrer">{x.name}</a> · {x.law} 修正 {roc(x.md)}</li>)}</ul></details>}
    <h2>本站參考範本及工作紙</h2>
    {templates.map(([file,title])=><p className="row" key={file}>{title}
      {["docx","pdf"].map(ext=><a className="chip" key={ext} href={"./forms/"+file+"."+ext} download>{ext==="docx"?"Word":"PDF"}</a>)}<Link to="/land/shared">使用提醒及持分試算</Link></p>)}
    <div className="grid cols-2">{list.map(([a,title,fields,topic])=>
      <section className="card" key={title}><div className="small muted">{titles[a as keyof typeof titles]} · 非官方</div>
        <h3><Link to={"/"+a+"/"+topic}>{title}</Link></h3>
        <p className="small">{fields.split("｜").join("、")}</p>
        <Exports name={title} version={man.built_at} entries={[{title:"查填紀錄",lines:[
          "請勿在共用電腦填寫個資。正式送件請使用受理機關指定表格。",
          ...fields.split("｜").flatMap(f=>["□ "+f,"　________________________________________",""]),
          "查核日期及複核紀錄　______________________",
          "相關法規　"+(a==="land"?land:permit).official_url]}]}/>
      </section>)}</div>
    {!templates.length&&!list.length&&<p>查無相符的本站範本。</p>}
  </>;
}
