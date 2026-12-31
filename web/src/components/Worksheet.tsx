import { useState } from "react";
import Exports from "./Exports";
import { estimates, facilityArea } from "../lib/research";
import { CopyButton } from "./ui";
import { Link } from "react-router-dom";
import { roc } from "../lib/text";

const fields = [
  ["area","實際栽培面積（平方公尺）"],["space","申請設施面積（平方公尺）"],
  ["density","每公頃栽植株數"], ["yieldKg","每株年產量（公斤）"],
  ["peak","尖峰日入庫量（公斤）"], ["days","存放天數"], ["capacity","有效容量（公斤）"],
];
const templates: Record<string,string> = {
  核對清單:"□ 受理日期與管轄　□ 法規適用時點　□ 例外條款及佐證　□ 現勘、陳述及補正紀錄　□ 複核與決行",
  法令依據摘要:"事實與條文要件對照【待填】\n例外、函釋原意與不同見解【待填】\n後續修正、停止適用及查證日期【待填】",
  補正通知:"請就下列事項補充說明，並於【核定期限】前檢送相關資料。\n【列明缺件、補正依據及逾期效果】",
  函詢疑義:"有關本案審查疑義，敬請釋示。\n【具體疑義、可能見解及本機關初步研析】",
  會勘紀錄:"會勘日期及地點【待填】\n出席單位【待填】\n現況、圖說差異及後續查證事項【待填】",
  簽呈:"主旨為辦理本案審查，簽請核示。\n研析【核對事實及法律適用】\n擬辦【待填】",
  容許使用同意函:"【待核定】擬同意範圍、面積、核定圖說及使用條件【待填】\n請核對後續許可及救濟教示。",
  駁回函:"【待核定】不符事項、事實證據、法律依據及審酌理由【逐項填列】\n請核對程序經過及救濟教示。",
};
export default function Worksheet({facts, county, questions, citations, version,caseDate}:{
  facts:string; county:string; version:string; caseDate:string|null; questions:string[]; citations:string[];
}) {
  const [v,update]=useState<Record<string,string>>({});
  const [mode,choose]=useState("函詢疑義");
  const [selected,pick]=useState<string[]>([]);
  const result=estimates(v);
  const area=facilityArea(v.base||"",v.existing||"",v.space||"");
  const fmt=(n?:number)=>n==null || !Number.isFinite(n) ? "—" : n.toLocaleString("zh-TW",{maximumFractionDigits:2});
  const lines = [
    "設施與栽培面積比　"+fmt(result.share)+" %",
    "估計株數　"+fmt(result.trees)+" 株",
    "估計年產量　"+fmt(result.annual)+" 公斤",
    "估計尖峰庫存　"+fmt(result.stock)+" 公斤",
    "容量減尖峰庫存　"+fmt(result.difference)+" 公斤",
  ];
  const draft = ["【"+mode+"草稿・供承辦人複核】",county,"案件日期　"+(caseDate?roc(caseDate):"待確認"),"案情摘要",facts,
    templates[mode], ...(area ? ["試算（僅供核對）　("+v.existing+" ＋ "+v.space+") ÷ "+v.base+" ≈ "+fmt(area.ratio)+" %"] : []), "待核對項目",...questions.map(x=>"□ "+x),
    "選列參考依據（請確認版本及適用性）", ...citations.filter(x=>selected.includes(x)),
    "【補列已核實的法源、附件及文號】"].filter(Boolean).join("\n");
  return <section className="card research-head">
    <details><summary><strong>試算面積、產量與冷藏需求</strong></summary>
      <p className="small">僅以自填的正數估算。面積比以栽培面積為分母，不代表法定容許比例。假設尖峰期間每日等量入庫，未扣除損耗，請另以生產紀錄確認。</p>
      <p>另可試算新舊設施合計占基地比例。先核對應計入面積、排除範圍及附表，沒有既有設施請填 0。</p>
      <div className="grid cols-3">{[["base","計算基地面積（平方公尺）"],["existing","應計入既有設施（平方公尺）"],...fields].map(([k,label])=><label key={k}>{label}
        <input type="number" step="any" min="0" value={v[k]||""} onChange={e=>update({...v,[k]:e.target.value})} />
      </label>)}</div>
      {(v.base||v.existing) && <p role="status">{area ? "基地 "+area.hectares+" 公頃，合計 "+area.total+" 平方公尺，占基地約 "+fmt(area.ratio)+" %。"+(area.exceeds?"超過基地面積，請查核樓地板與投影面積口徑。":"") : "請填妥基地、既有、申請三項，基地須為正數，各欄最多四位小數。"}</p>}
      <ul aria-live="polite">{lines.map(line=><li key={line}>{line}</li>)}</ul>
      <p className="small">株數＝面積 ÷ 10,000 × 栽植密度。年產量＝株數 × 每株年產量。尖峰庫存＝日入庫量 × 存放天數。負差額表示假設下可能不足。</p>
      <button className="btn ghost small" onClick={()=>update({})}>清空試算</button>
    </details>
    <details><summary><strong>整理公文草稿</strong></summary>
      <p className="callout info">這裡只套用固定格式。要逐項審查並自動帶出補正事項、款次與地號，請用<Link to="/permit-review">容許審查工作單</Link>或<Link to="/worksheet/cert">農用證明工作單</Link>。</p>
      <p>請逐筆查閱下方法規、函釋後勾選。未確認效力或僅見於講義的資料請先核實。草稿只在本機產生，沒有自動核定或發文。</p>
      <div className="chips">{Object.keys(templates).map(k=><button key={k} className={k===mode?"chip on":"chip"} aria-pressed={k===mode} onClick={()=>choose(k)}>{k}</button>)}</div>
      <div className="choices">{citations.map(c=><label key={c}><input type="checkbox" checked={selected.includes(c)} onChange={e=>pick(e.target.checked?[...selected,c]:selected.filter(x=>x!==c))}/> {c}</label>)}</div>
      <textarea className="case" aria-label="公文草稿預覽" readOnly value={draft} style={{minHeight:220}}/>
      <Exports entries={[{title:mode,lines:[draft]}]} version={version} name={mode+"草稿"}/>
      <CopyButton text={draft} label="複製草稿"/>
    </details>
  </section>;
}
