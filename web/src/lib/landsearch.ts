import type { Zone } from "./crs";

/** 國土測繪中心開放代碼。用於鄉鎮、地段清單與圖臺入口。 */
export const COUNTIES: [string, string][] = [["F", "新北市"], ["A", "臺北市"], ["H", "桃園市"], ["B", "臺中市"], ["D", "臺南市"], ["E", "高雄市"], ["C", "基隆市"], ["O", "新竹市"], ["I", "嘉義市"], ["J", "新竹縣"], ["K", "苗栗縣"],
  ["N", "彰化縣"], ["M", "南投縣"], ["P", "雲林縣"], ["Q", "嘉義縣"], ["T", "屏東縣"], ["G", "宜蘭縣"], ["U", "花蓮縣"], ["V", "臺東縣"], ["X", "澎湖縣"], ["W", "金門縣"], ["Z", "連江縣"]];
export const zoneOf = (county: string): Exclude<Zone, "local"> => "XWZ".includes(county) ? "119" : "121";

export function landNo8(text: string) {
  const m = /^(\d{1,4})(?:[-之](\d{1,4}))?$/.exec(text.normalize("NFKC").replace(/\s/g, ""));
  if (!m || !Number(m[1])) throw new Error("地號請填 200、200-1 或 0220-0001 這類格式");
  return m[1].padStart(4, "0") + (m[2] || "").padStart(4, "0");
}
/** 官方免申請的圖臺入口 WEB_005，開啟後自動定位並為該筆土地著色。 */
export function officialUrl(county: string, section: string, landNo: string) {
  if (!/^[A-Z]$/.test(county) || !/^\d{4}$/.test(section)) throw new Error("請先選擇縣市與地段");
  return `https://maps.nlsc.gov.tw/goland/${county}/${section}${landNo8(landNo)}/PHOTO2_B/DMAPS`;
}

export type Option = [string, string];
async function list(path: string, tag: string, code: string, name: string): Promise<Option[]> {
  const r = await fetch("https://api.nlsc.gov.tw/other/" + path, { referrerPolicy: "no-referrer", credentials: "omit" });
  if (!r.ok) throw new Error("官方清單暫時無法讀取");
  const doc = new DOMParser().parseFromString(await r.text(), "application/xml");
  const rows = Array.from(doc.getElementsByTagName(tag)).map((x): Option => [x.getElementsByTagName(code)[0]?.textContent?.trim() || "", x.getElementsByTagName(name)[0]?.textContent?.trim() || ""]);
  if (!rows.length || rows.some(([k, v]) => !k || !v)) throw new Error("官方清單格式不符");
  return rows;
}
export const listTowns = (county: string) => list("ListTown/" + county, "townItem", "towncode", "townname");
export const listSections = (county: string, town: string) => list(`ListLandSection/${county}/${town}`, "sectItem", "sectcode", "sectstr");
