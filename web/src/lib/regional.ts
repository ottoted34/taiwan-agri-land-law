import { roc } from "./text";
import type { County, LawIdx, LocalText } from "./types";
import type { DocumentEntry } from "./word";

const statusLabels = {
  read:"入口可讀", partial:"部分可讀", timeout:"連線逾時", robots:"擷取規則限制",
  certificate:"憑證未通過", forbidden:"官網拒絕連線", unavailable:"暫時無法讀取"
};
export function scanStatus(c:County){
  return c.scan ? statusLabels[c.scan.status] : "尚無本次盤點";
}

export function comparisonText(doc:LocalText){
  return doc.comparison==="same"?"最近比對相符":doc.comparison==="changed"
    ?"官方內容或格式有異動，請另查最新原文":"尚無最新比對結果";
}

// Collect only public source links. Never add search history or case details.
export function regionalSheet(c:County, laws:LawIdx[]):DocumentEntry {
  const lines=[
    "法規入口　"+(c.law_system||"尚待補充"),
    "縣市政府　"+(c.portal||"尚待補充"),
    [c.scan&&roc(c.scan.checked),scanStatus(c)].filter(Boolean).join("　")+"。連線結果無法判定現行效力或當地是否另有規定。",
  ];
  const listed=new Set<string>();
  const add=(status:string,name:string,url:string,info?:string)=>{
    if(listed.has(url))return;
    listed.add(url);
    lines.push("□ "+status+"　"+name, ...(info?[info]:[]), url);
  };
  for(const law of laws)if(law.cty===c.name&&law.u)add("已收錄",law.n,law.u,law.md||"");
  for(const doc of c.previews||[])add("待核正文",doc.name,doc.url,
    [doc.date,doc.docno,comparisonText(doc)].join("　"));
  for(const d of c.directory||[])add("目錄待查",d.name,d.url,d.date+"　"+d.docno);
  for(const d of c.announcements||[])add("公告待查",d.title,d.url,"公告日 "+d.date+"　"+d.change);
  for(const d of c.services||[])add("申辦或問答",d.title,d.url);
  if(!listed.size)lines.push("目前沒有列管項目，請從官方法規入口和農業局處查找。");
  lines.push(
    "□ 農業使用認定及農用證明　□ 農業設施容許、面積與高度　□ 整地與農地改良",
    "□ 核對全文、條次、例外及附表　□ 比對修廢與生效日期　□ 確認適用區域及受理機關",
    "公開依據、文號與版本　________________________",
    "查核日期、結果與待辦　________________________",
    "本表供內部查核，請勿填入個案、姓名或地號。");
  return {title:c.name+"地方規定查核表",lines};
}
