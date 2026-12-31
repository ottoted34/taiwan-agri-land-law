import type { PermitCase } from "./permit";
import { parseArea } from "./area";

/** 臺中市規定的查核版本。測試與站內收錄版本核對，頁面於版本改變時警示。 */
export const LOCAL_LAWS: Record<string, string> = { "TXG-GL000357": "2024-02-21", "TXG-GL000353": "2011-01-18", "TXG-GL000354": "2011-01-24", "TXG-GL000356": "2020-09-10" };
export const TXG_RULE = "「臺中市申請農業用地作農業設施容許使用審查要點」";
/** 本檔與頁面提示所依據的原文，由測試逐字核對。 */
export const PROOFS: [string, string, string][] = [
  ["TXG-GL000357", "P3", "檢附下列文件各五份"], ["TXG-GL000357", "P3", "訓練時數達一百零八小時"], ["TXG-GL000357", "P3", "申請網室或無固定基礎之溫室"], ["TXG-GL000357", "P3", "都市計畫保護區內者，應附地籍登記資料"],
  ["TXG-GL000357", "P9", "申請面積在三百三十平方公尺以下。但屬菇類栽培場、農糧產品加工室等許可使用細目"], ["TXG-GL000357", "P9", "變更後面積合計在四百平方公尺以下"], ["TXG-GL000357", "P13", "申請面積三百三十平方公尺以下"],
  ["TXG-GL000357", "P15", "應填具書面審查表"], ["TXG-GL000357", "P16", "登錄於農地資訊管理系統"], ["TXG-GL000357", "P17", "會同有關機關（單位）實地勘查"], ["TXG-GL000357", "P19", "送請水土保持主管機關審查同意後始得核准"], ["TXG-GL000357", "P22", "限期於二個月內改正"],
  ["TXG-GL000353", "P2", "農業產銷班設立暨輔導辦法設立之產銷班及成員"], ["TXG-GL000353", "P3", "以一層為限"],
  ["TXG-GL000354", "P3", "應於次月五日前函送本府農業局"], ["TXG-GL000356", "P3", "未涉及土石方移入或移出者，免依本要點提出申請"], ["TXG-GL000356", "P9", "不得為砂、石、磚、瓦、混凝土塊"], ["TXG-GL000356", "P10", "整地後不得高於鄰近道路或溝渠"],
];
export type HeightRow = { name: string; max: number; note?: string };
const EXPERT = "經檢附產業技術服務單位、專家或學者建議或輔導文件者，不在此限。", MACHINE = "機型特殊經檢附證明文件者，不在此限。", TWO = "樓層不得超過二層。";
/** 高度及樓層審查標準附表（官方附表.doc，2026-12-31 逐列核對）。標準仍用舊細目名稱，依性質對應現行附表。 */
export const HEIGHTS: Record<string, HeightRow[]> = {
  "1-1": [{ name: "溫室", max: 7, note: EXPERT }], "1-2": [{ name: "網室", max: 7 }], "1-4": [{ name: "育苗作業室", max: 5 }], "1-5": [{ name: "菇類栽培場", max: 7, note: TWO }],
  "1-6": [{ name: "農機具室", max: 6, note: MACHINE }], "1-7": [{ name: "乾燥機房", max: 9 }], "1-8": [{ name: "碾米機房", max: 6 }], "1-9": [{ name: "消毒室或薰蒸室", max: 3.5 }],
  "1-10": [{ name: "集貨及包裝處理場所", max: 6 }, { name: "冷藏（凍）庫及儲存場所", max: 5 }], "1-12": [{ name: "加工室供釀酒用途", max: 7, note: TWO }, { name: "加工室其他用途", max: 5 }],
  "1-13": [{ name: "農業資材室", max: 3.5 }], "1-14": [{ name: "管理室", max: 3.5 }], "1-15": [{ name: "菇包製包場", max: 7, note: TWO }], "1-16": [{ name: "菇類培植廢棄包處理場", max: 7, note: TWO }],
  "1-17": [{ name: "自用堆肥舍", max: 3.5 }], "1-20": [{ name: "抽水設施", max: 3.5 }],
  "2-1": [{ name: "竹木育苗室", max: 5 }], "2-2": [{ name: "林業資材室", max: 3.5 }], "2-3": [{ name: "林業管理室", max: 3.5 }], "2-5": [{ name: "林業乾燥室", max: 3.5 }], "2-6": [{ name: "林業機具室", max: 5, note: "機型特殊經檢附證明文件報准者，不在此限。" }],
  "4-2": [{ name: "一般室內、室內循環水養殖設施", max: 7, note: EXPERT }],
  "4-3": [{ name: "管理室", max: 3.5 }, { name: "飼料調配及儲藏室", max: 3.5 }, { name: "電力室", max: 5 }, { name: "抽水機房", max: 3.5 }],
  "4-4": [{ name: "自產水產品轉運或包裝處理設施", max: 6 }, { name: "冷藏或冷凍庫", max: 5 }], "4-7": [{ name: "養殖污染防治設施", max: 6, note: "有特殊機具及設計，經檢附證明文件者，不在此限。" }],
};
const num = (s: string) => { const n = parseArea(s); return n === null ? null : Number(n) / 1e6; };
export function heightNotes(c: PermitCase) {
  const rows = HEIGHTS[c.annexItem] || [], h = num(c.height);
  return { rows, over: h === null ? [] : rows.filter(r => h > r.max).map(r => `${r.name} ${r.max} 公尺`) };
}

export type Authority = { who: "office" | "city" | ""; text: string; cite: string };
const area = (n: number) => n.toLocaleString("zh-TW", { maximumFractionDigits: 2 });
/** 核定權限。只依要點第 9 點、第 13 點的明文判斷，資料不足或明文未涵蓋時不下結論。 */
export function authority(c: PermitCase): Authority | null {
  if (c.county !== "臺中市") return null;
  if (!c.annexItem) return { who: "", text: "先選附表細目，才能判斷由公所或市府核定。", cite: "" };
  const annex = Number(c.annexItem.split("-")[0]), point = annex === 1 ? "第9點" : annex === 4 ? "第13點" : "";
  if (!point) return { who: "city", text: "要點只在第9點、第13點授權區公所核定農作產銷與水產養殖設施，本類不在授權範圍。公所完成書面審查後送臺中市政府核定。", cite: "第15點" };
  const add = num(c.applied), listed = annex === 1 && ["1-5", "1-12"].includes(c.annexItem), limited = listed || c.special === "yes";
  if (add === null) return { who: "", text: "填入申請面積後，才能判斷由公所或市府核定。", cite: "" };
  if (c.kind === "change") {
    const old = num(c.existing), total = add + (old || 0);
    if (old === null && total <= 400) return { who: "", text: "變更案要看變更後的合計面積，請填同項目既有面積，沒有請填 0。", cite: "" };
    if (total > 400) return { who: "city", text: `變更後合計 ${area(total)} 平方公尺，超過 400 平方公尺。公所完成書面審查後送臺中市政府核定。`, cite: point + "第2款" };
    if (limited || !c.special) return { who: "", text: limited ? "變更案面積未超過 400 平方公尺，但屬特定細目或特定分區。要點就變更案沒有寫明這種情形，請洽農業局確認。" : "請先確認土地是否位於保護區、原住民保留地、森林區、風景區或國家公園區。", cite: "" };
    return { who: "office", text: `變更後合計 ${area(total)} 平方公尺，未超過 400 平方公尺，且以未增加細目為前提，由公所審查及核定。`, cite: point + "第1款第2目" };
  }
  if (listed) return { who: "city", text: "菇類栽培場、農糧產品加工室不論面積，公所完成書面審查後送臺中市政府核定。", cite: point + "第1款第1目" };
  if (c.special === "yes") return { who: "city", text: "土地位於保護區、原住民保留地、森林區、風景區或國家公園區，不論面積，公所完成書面審查後送臺中市政府核定。", cite: point + "第1款第1目" };
  if (add > 330) return { who: "city", text: `申請 ${area(add)} 平方公尺，超過 330 平方公尺。公所完成書面審查後送臺中市政府核定。`, cite: point + "第2款" };
  if (!c.special) return { who: "", text: "面積未超過 330 平方公尺。請再確認土地是否位於保護區、原住民保留地、森林區、風景區或國家公園區。", cite: "" };
  return { who: "office", text: `申請 ${area(add)} 平方公尺，未超過 330 平方公尺，由公所審查及核定。`, cite: point + "第1款第1目" };
}
/** 要點第 3 點第 1 項第 7 款與第 2 項。 */
export function trainingNote(item: string) {
  if (item === "1-2") return "申請網室免附農業相關學歷、證照或訓練證明（第3點第2項第3款）。";
  return /^(1-[1345]|4-[12]|5-[12])$/.test(item) ? "應附農業相關科系畢業、證照，或訓練時數達一百零八小時等證明。從事二年或擴大規模並經公所或農會認定、加入本市產銷班滿二年、無固定基礎溫室者免附（第3點）。" : "";
}
