import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CopyButton, useAsync } from "../components/ui";
import { getInterps } from "../lib/data";
import { hasPrivateData, privateWarning, publicSource } from "../lib/privacy";
import { GOOGLE_FORM_URL } from "./Sources";

const reasons=["發文日期或原文連結","補充公開函釋","停止適用或後續變更","地方規定","官方表單","錯字或條文關聯","已公開且去識別的案例"];
export default function Contribute(){
  const [params]=useSearchParams();
  const d=useAsync(getInterps,[]);
  const row=d.data?.find(x=>x.id===params.get("id"));
  const [kind,choose]=useState(reasons[0]);
  const [subject,name]=useState("");
  const [url,setUrl]=useState("");
  const [note,explain]=useState("");
  const [ok,check]=useState(false);
  const title=subject.trim()||row?.no||"";
  const privateData=hasPrivateData(title+" "+note);
  const valid=title&&note.trim()&&publicSource(url)&&!privateData&&ok;
  return <article className="narrow">
    <h1>補充公開資料與勘誤</h1>
    <p>先核對官方公開來源，填妥後可複製整理好的內容。本站不會代送或保存。<Link to="/quality">查看待核項目</Link></p>
    <p className="callout danger">請勿提供未公開函文、陳情內容、地籍個案、內部附件、聯絡資料或帶有存取憑證的網址。涉及個資的下架請依<a href="https://github.com/ottoted34/taiwan-agri-land-law/blob/main/SECURITY.md">安全通報指引</a>辦理。</p>
    <section className="card intake">
      <label>類型<select value={kind} onChange={e=>choose(e.target.value)}>{reasons.map(x=><option key={x}>{x}</option>)}</select></label>
      <label>文號或標題（地方資料請列縣市）<input maxLength={150} value={subject} onChange={e=>name(e.target.value)} placeholder={row?.no||"請填公開文件名稱"}/></label>
      <label>政府機關公開網址<input type="url" autoComplete="off" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://…gov.tw/…"/></label>
      {url&&!publicSource(url)&&<p role="alert">請填不含敏感資訊的政府網站 HTTPS 連結。</p>}
      <label>請標明頁碼、日期及待更正處<textarea className="case" value={note} maxLength={800} onChange={e=>explain(e.target.value)}/></label>
      {privateData&&<p className="callout danger" role="alert">{privateWarning}</p>}
      <label><input type="checkbox" checked={ok} onChange={e=>check(e.target.checked)}/> 我已確認可公開且不含個資。</label>
      {valid&&<div><p className="doc">{[kind,title,url,note].join("\n")}</p>
        <CopyButton text={[kind,title,url,note].join("\n")} label="複製補充資料"/>
        <p><a href={GOOGLE_FORM_URL} target="_blank" rel="noreferrer">開啟既有地方規定 Google 表單 ↗</a></p></div>}
    </section>
    <h2>送出與查核</h2>
    <p>外部表單原供地方規定使用。若欄位適用，可手動貼入相符欄位。沒有適合欄位時請保留整理內容，勿填入不相干的縣市。網站操作問題與功能建議可填寫 <a href="https://github.com/ottoted34/taiwan-agri-land-law/issues/new?template=usage.yml" rel="noreferrer" target="_blank">GitHub 公開議題表單</a>，只用公開或虛構範例，請勿張貼個案、個資或弱點細節。</p>
    <p>維護者依序檢查公開性、來源、重複文號與適用範圍。效力判讀須附核對依據及兩位查核者的紀錄，合併後可從查核清單追蹤。</p>
  </article>;
}
