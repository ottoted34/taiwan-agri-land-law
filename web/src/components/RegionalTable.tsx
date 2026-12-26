import { scanStatus } from "../lib/regional";
import { Link } from "react-router-dom";
import type { County,LawIdx } from "../lib/types";
import { updateShelf, useShelf } from "../lib/library";

const topics:Record<string,RegExp>={
  農用證明:/農業使用|農用證明|農業用地作農業用/,
  設施容許:/設施容許|設施.*審查|資材室/,
  高度樓層:/高度|樓層/,
  整地:/整地|填土/,
  其他條件:/保護區|自治條例|都市計畫|農舍|太陽光電/,
};
export default function RegionalTable({counties,laws,area}:{counties:County[];laws:LawIdx[];area:string}){
  const {county,shared}=useShelf();
  const scanned=counties.filter(c=>c.scan);
  const readable=scanned.filter(c=>c.scan?.status==="read"||c.scan?.status==="partial");
  const docs=counties.flatMap(c=>c.previews||[]);
  return <>
    <div className="row research-tools">
      <button className="chip" onClick={()=>updateShelf({county:area===county?"":area})}>{area===county?"取消常用縣市":"將"+area+"設為常用"}</button>
      <Link to="/forms">查表件</Link><small>{county?"常用 "+county+" · ":""}與案件審查及表件共用偏好{shared?"（暫存）":""}</small>
    </div>
    {!!scanned.length && <p className="small" role="status">
      最近盤點 {scanned.length} 個入口，其中 {readable.length} 個可讀或部分可讀。待核正文 {docs.length} 部，
      {docs.filter(d=>d.comparison==="same").length} 部比對相符，{docs.filter(d=>d.comparison==="changed").length} 部有差異，
      {docs.filter(d=>!d.comparison).length} 部尚無比對結果。
    </p>}
    <details className="card research-head"><summary>比較 {counties.length} 縣市收錄情形</summary>
      <p>依標題列出已查核全文、待核正文、官方目錄或申辦線索。入口可讀只代表可取得網頁。未核代表本站尚無符合資料。請查明實際條件及適用日期。</p>
      <div className="region-table" tabIndex={0} role="region" aria-label="地方資料比較，可左右捲動">
        <table><caption>各地資料及查證連結</caption>
          <thead><tr><th scope="col">縣市</th><th scope="col">法規入口</th><th scope="col">待核正文</th>{Object.keys(topics).map(t=><th scope="col" key={t}>{t}</th>)}<th scope="col">表件與申辦</th></tr></thead>
          <tbody>{counties.map(c=>{
            const full=laws.filter(l=>l.cty===c.name);
            const leads=[...(c.directory||[]).map(x=>({title:x.name,url:x.url})),...c.announcements||[],...c.services||[]];
            return <tr key={c.name}><th scope="row"><Link to={"/regions?area="+c.name}>{c.name}</Link></th><td>{scanStatus(c)}</td><td>{c.previews?.length||"—"}</td>
              {Object.values(topics).map((pattern,i)=>{
                const l=full.find(x=>pattern.test(x.n)), lead=leads.find(x=>pattern.test(x.title));
                const pending=c.previews?.find(t=>pattern.test(t.name));
                return <td key={i}>{l?<Link title={l.n} to={"/law/"+l.id}>全文</Link>:pending?<Link to={"/regions?area="+c.name+"&text="+pending.id} title={pending.name}>待核正文</Link>:lead?<a title={lead.title} href={lead.url} target="_blank" rel="noreferrer">線索 ↗</a>:"未核"}</td>;
              })}
              <td>{c.services?.length?<a href={c.services[0].url} target="_blank" rel="noreferrer">申辦 ↗</a>:"未核"}</td>
            </tr>;
          })}</tbody></table>
      </div>
    </details>
  </>;
}
