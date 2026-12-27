import { Link } from "react-router-dom";
import { roc } from "../lib/text";
import type { InterpIdx } from "../lib/types";
import Exports from "./Exports";
import { website } from "../lib/data";

export const scopes = {
  named:"明列停止適用文號", partial:"限定部分說明停止適用",
  context:"引用或說明，須辨明變更對象", reported:"轉述另一份停止適用公文",
};

export function evidenceLines(r:InterpIdx){
  return (r.passages||[]).flatMap(p=>[scopes[p.scope]+"（引文定位，待查核）",
    p.docno+" · "+roc(p.date), "「"+p.quote+"」",p.note,p.url,
    ...p.missing.flatMap(n=>["另列原函待查　"+n,
      ...(p.leads?.[n]?["政府網站附件線索（全文待核）　"+p.leads[n]]:[])])]);
}

export default function Evidence({r,version}:{r:InterpIdx;version:string}){
  if(!r.passages?.length)return null;
  return <section className="card research-head">
    <h2>後續公文怎麼說</h2>
    <p className="small">下列引文已比對站內收錄的後續公文文字。分類只說明這段文字，個案適用範圍仍須確認。</p>
    {r.passages.map(p=><div key={p.source}>
      <h3>{scopes[p.scope]}</h3>
      <div className="row"><Link to={"/interp/"+p.source}>{p.docno} · {roc(p.date)}</Link>
        <a href={p.url} target="_blank" rel="noreferrer">查官方來源 ↗</a></div>
      <blockquote className="callout">{p.quote}</blockquote>
      <p>{p.note}</p>
      {p.missing.map(no=><p className="small" key={no}>同段另列未收錄原函　{no}{" "}
        {p.leads?.[no] && <a href={p.leads[no]} target="_blank" rel="noreferrer">政府網站附件線索（全文待核） ↗</a>}
      </p>)}
    </div>)}
    <Exports name="函釋查核工作單" version={version} entries={[{title:r.no+" · "+roc(r.d), lines:[
      r.s,website+"#/interp/"+r.id,...evidenceLines(r),
      "□ 核對原函日期、文號、機關及附件　□ 查明整份或部分停止　□ 比對後續修法及適用時點",
      "初核意見、適用範圍與日期　________________________","複核意見、查核帳號與日期　________________________",
      "有歧見請保留待核，勿將此工作單作為效力證明。"]}]}/>
  </section>;
}
