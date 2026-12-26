import catalog from "./disputes.json";
import { contains } from "./research";
import type { InterpIdx } from "./types";

export const rules = { land: "M0020015", permit: "M0020022", act: "M0020001" };
export type Area = "land" | "permit";
export const titles = { land: "農地農用認定", permit: "農業設施容許使用" };
export interface Issue {
  id: string;
  name: string;
  question: string;
  checks: string[];
  refs: Partial<Record<keyof typeof rules, string[]>>;
  match: RegExp;
}

export const issues: Record<Area, Issue[]> = {
  land: [
    {
      id: "certificate", name: "農用證明", question: "這筆土地能申請農用證明嗎？",
      checks: ["先核對使用分區、編定類別，以及移轉、繼承或贈與等申請目的。", "逐區記錄實際農業使用，核對設施文件及有無妨礙耕作等情形。", "確認證明書的核發日期和六個月效期，稅務適用另向稽徵機關確認。"],
      refs: { land: ["2","3","4","5","11","14"], act: ["3","37","38"] },
      match: /農用證明|農業使用證明|農業使用認定|認定為作農業使用/,
    },
    {
      id: "idle", name: "休耕與空地", question: "勘查時沒種作物，如何查明原因？",
      checks: ["確認原來的農業用途、停用期間、現場管理及復耕情形。", "查有無依規定辦理休耕、休養、停養，或有不可抗力事由及相關佐證。"],
      refs: { land: ["4","5","10"], act: ["3"] }, match: /休耕|休養|停養|不可抗力|荒蕪|雜草|未耕作/,
    },
    {
      id: "surface", name: "鋪面、填土與堆置", question: "水泥鋪面、填土或貨櫃是否妨礙農用？",
      checks: ["標出位置、面積和用途，核對與農業經營的關聯及相關核准文件。", "現場查明土石或堆置物有無妨礙耕作、阻斷排灌，並記錄影響範圍。"],
      refs: { land: ["5","4","10"], permit: ["6"] }, match: /水泥|混凝土|柏油|鋪面|鋪設|填土|填方|堆置|貨櫃|砂石|障礙物/,
    },
    {
      id: "partial", name: "部分面積與道路", question: "土地上有道路、舊屋或墳墓，如何核對例外？",
      checks: ["逐款比對第六條列舉情形，查明存在時間、合法性、使用對象及證明文件。", "區分農路與無償提供政府施設供公眾使用的道路，確認其餘部分是否仍可供農業使用。"],
      refs: { land: ["6","5","11"], act: ["3"] }, match: /部分面積|道路|農路|墳墓|土地公廟|有應公廟|公共設施|合法房屋/,
    },
    {
      id: "shared", name: "共有土地", question: "其他共有人違規，如何查核申請人的應有部分？",
      checks: ["標出違規位置、使用人及面積，與違規使用共有人應有部分面積比對。", "核對分管契約書圖、切結或其他符合第八條的證明，注意第三款的程序要求。"],
      refs: { land: ["6","8","7"] }, match: /共有|應有部分|分管|持分/,
    },
    {
      id: "existing", name: "既有設施與農舍", question: "已有容許同意書或農舍，現況仍符合農用嗎？",
      checks: ["分別核對設施容許同意書、建照或免建照依據、從來使用證明，以及農舍建照。", "比對核准面積、用途與現場，另查農舍合併計算基地的土地移轉情形。"],
      refs: { land: ["4","5"], permit: ["33"], act: ["8-1"] }, match: /農舍|從來使用|建築執照|容許使用同意|核准使用面積|未依核定用途/,
    },
    {
      id: "inspection", name: "會勘與補正", question: "受理後如何辦理勘查、指界和補正？",
      checks: ["查明受理權限、文件及各單位分工，核對到場通知、指界與勘查紀錄。", "注意第十條勘查次數限制，區分可補正事項、期限及駁回理由。"],
      refs: { land: ["7","9","10","11","12","15"] }, match: /實地勘查|會勘|指界|鑑界|補正|勘查紀錄|委辦/,
    },
    {
      id: "rezoned", name: "變更為非農地", question: "分區已變更，仍作農用時要查哪些證明？",
      checks: ["核對變更日期、細部計畫、重劃或區段徵收公告進度及有無申請建築使用。", "分別確認都市計畫主管機關的認定、農業使用證明及稽徵機關的審查。"],
      refs: { act: ["38-1","37","38"], land: ["2","3"] }, match: /變更為非農業用地|細部計畫|區段徵收|市地重劃|第(?:38|三十八)條之(?:一|1)/,
    },
  ],
  permit: [
    {
      id: "scope", name: "容許與建照", question: "設置農業設施，容許使用和建照怎麼分？",
      checks: ["核對用地分區、編定、設施種類、是否有固定基礎及地方審查規範。", "分開查核容許使用與建照。即使依法免建照，仍須核對容許使用及完工檢查規定。"],
      refs: { act: ["8-1"], permit: ["2","3","32","35"] }, match: /固定基礎|臨時性|免申請建築執照|免建照|建築執照|第(?:8|八)條之(?:一|1)/,
    },
    {
      id: "application", name: "申請與檢附文件", question: "誰能申請？要準備哪些圖說和同意文件？",
      checks: ["查土地所在地的受理機關、申請人身分、權屬和土地使用同意書的免附條件。", "核對經營計畫、謄本、分區證明、配置圖比例尺、份數及其他指定文件。"],
      refs: { permit: ["4","5","6","35","36"] }, match: /土地使用同意|申請人|申請文件|配置圖|地籍圖|應檢附|委辦/,
    },
    {
      id: "plan", name: "經營計畫與必要性", question: "設施規模和農業經營需求是否相當？",
      checks: ["依設施類別核對適用附表。農作產銷設施另按第十二條逐項核對經營計畫。", "以生產規模、現有設備及作業流程核對所需空間，查有無其他閒置土地或設施。"],
      refs: { permit: ["6","12","13","4"] }, match: /必要性|合理性|經營計畫|顯不合理|閒置未利用/,
    },
    {
      id: "size", name: "面積、高度與增建", question: "原有及新增設施面積怎麼合計？",
      checks: ["列出同地號既有設施、農舍與水保設施，查明總面積限制及法定例外。", "同項目新增面積要與原有面積合計，另查各類附表的面積、高度與樓層基準。"],
      refs: { permit: ["7","8","11","13"] }, match: /總面積|興建面積|設施面積|設置面積|百分之四十|40[%％]|增建|樓層|興建高度/,
    },
    {
      id: "refusal", name: "補正與不予同意", question: "不予同意的具體事由和證據有哪些？",
      checks: ["逐款核對第六條，區分應不予同意與得不予同意的情形，記錄補正通知和期限。", "比對土地使用管制、道路通行、灌排及相關主管機關意見，說明與現場事實的關聯。"],
      refs: { permit: ["6","4","5","31"] }, match: /不予同意|補正|駁回|妨礙道路|妨礙農田|不予核准|影響農業產銷/,
    },
    {
      id: "completion", name: "完工檢查與展延", question: "取得容許後，要在何時申請建照或報請完工檢查？",
      checks: ["查核同意書及日期，區分免建照、須建照與綠能設施所適用的程序。", "依類別核對申請、展延、完工報查紀錄，分辨逾期失效與得廢止許可的情形。"],
      refs: { permit: ["32"], act: ["8-1"] }, match: /完工|展延|屆期|失其效力|建築執照.{0,6}期限/,
    },
    {
      id: "change", name: "變更計畫或用途", question: "換人經營、移位或變更用途，原容許是否涵蓋？",
      checks: ["逐項比對原核定計畫與擬變更內容，包括申請人、位置、面積、設備及用途。", "查原核定機關的變更或重新申請程序，涉及增設時另核對面積與附表。"],
      refs: { permit: ["33","4","6","11"] }, match: /變更(?:申請人|使用人|用途|計畫|經營|設計|位置|容許)|計畫變更|變更原核定|重新申請容許|移轉後/,
    },
    {
      id: "management", name: "抽查、改善與廢止", question: "現場未依核定計畫使用，後續如何處理？",
      checks: ["比對原圖說和現場用途，記錄差異、抽查證據及政策休耕等情形。", "查核限期改善、展延與複查紀錄，確認是否涉及情節重大及通知其他機關的規定。"],
      refs: { permit: ["33","34","32"], land: ["5"] }, match: /未依.{0,8}(?:核定|計畫)|限期改善|廢止|違規使用|抽查|造冊列管/,
    },
  ],
};

export function getFocus(id: string | null) {
  for (const area of ["land", "permit"] as const) {
    const issue = issues[area].find(i => i.id === id);
    if (issue) return { area, issue };
  }
}
export type Focus = ReturnType<typeof getFocus>;

// Require both a legal context and an issue-specific match. A keyword alone
// (e.g. 展延 in a tax case) should not put a letter in the permit list.
function inContext(r: InterpIdx, area: Area) {
  const context = area === "land" ? /農用證明|農業使用證明|農業使用認定|認定.{0,4}作農業使用/ : /農業設施.{0,8}容許使用|農作產銷設施|農業設施容許/;
  return r.rel.some(([law]) => law === rules[area]) || context.test(r.s + " " + r.c);
}

export function relatedLetters(rows: InterpIdx[], area: Area, issue: Issue, q = "", point?: Dispute) {
  const pattern = point ? new RegExp(point.words.join("|")) : issue.match;
  const seen = new Set<string>();
  return rows.filter(r => {
    if (!r.no || r.v === "ceased" || r.fl.includes("course_summary")) return false;
    if (point ? !pointMatch(r, point) : !inContext(r, area) || !pattern.test(r.s + " " + r.c)) return false;
    return !q.trim() || contains([r.no, r.s, r.c, r.ag].join(" "), q);
  }).sort((a,b) => Number(pattern.test(b.s)) - Number(pattern.test(a.s)) ||
    Number(b.rel.some(([id]) => id === rules[area])) - Number(a.rel.some(([id]) => id === rules[area])) ||
    (b.d || String(b.yh || "")).localeCompare(a.d || String(a.yh || ""))).filter(r => {
    const key = JSON.stringify([r.no,r.s,r.c,r.d,r.v]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const disputes = Object.entries(catalog).flatMap(([parent, items]) => {
  const focus = getFocus(parent)!;
  return Object.entries(items).map(([label, words]) => ({
    ...focus, label, words: words as string[], url: "/" + focus.area + "/" + parent + "?point=" + encodeURIComponent(label),
  }));
});
export type Dispute = typeof disputes[number];

export function pointMatch(r: InterpIdx, point: Dispute) {
  const text = (r.s + " " + r.c).normalize("NFKC").replace(/\s/g, "");
  return inContext(r, point.area) && point.words.some(w => text.includes(w));
}
