import { clean, micro } from "./disaster";
import { checkFormat, collector, ha, num, type Cell, type ListCase, type Spec } from "./listcase";

export const CENSUS: Spec = {
  id: "census", title: "農情調查彙整", intro: "把各里回報的面積彙整成全區統計，找出和上期差太多、收穫大於種植或重複回報的資料。",
  need: ["village", "crop", "planted"],
  settings: [{ key: "period", label: "調查年期", placeholder: "例 116 年一期作" }, { key: "limit", label: "和上期相差多少以上要複查（%）", init: "30" }],
  cols: [
    { key: "village", name: "村里", re: /^(?:村里|里別|村別|里|村|調查區)$/ }, { key: "season", name: "期作", re: /^期作(?:別)?$/, kind: "pick", options: [["一期作", /一期|^1/], ["二期作", /二期|^2/], ["裡作", /裡|裏/], ["全年", /全年|長期/]] },
    { key: "crop", name: "作物", re: /^作物(?:名稱|別)?$/ }, { key: "planted", name: "種植面積", re: /^(?:本期)?種植面積$/, kind: "area" }, { key: "harvested", name: "收穫面積", re: /^(?:本期)?收[穫獲]面積$/, kind: "area" },
    { key: "yield", name: "每公頃收量（公斤）", re: /^每(?:單位|公頃)(?:平均)?收[量穫獲]量?$/, kind: "num" }, { key: "last", name: "上期種植面積", re: /^(?:上期|去年|前期|上年)(?:同期)?種植面積$/, kind: "area" }, { key: "note", name: "備註", re: /^備註$/, long: true },
  ],
};
export function checkCensus(c: ListCase) {
  const { out, add } = collector(), seen = new Map<string, Cell[]>(), limit = num(c.settings.limit) ?? 30;
  checkFormat(CENSUS, c.rows, add);
  for (const r of c.rows) {
    const k = [r.village, r.season, r.crop].map(clean).join("|"), [p, h, l] = [micro(r.planted), micro(r.harvested), micro(r.last)];
    seen.set(k, [...(seen.get(k) || []), r]);
    if (!r.village) add(r, "村里未填"); if (!r.crop) add(r, "作物未填"); if (p === null && !r.planted) add(r, "種植面積未填");
    if (p !== null && h !== null && h > p) add(r, "收穫面積大於種植面積");
    if (h !== null && h > 0n && !r.yield) add(r, "有收穫面積但沒有每公頃收量");
    if (p !== null && l !== null && l > 0n) { const d = Number(p - l) / Number(l) * 100; if (Math.abs(d) >= limit) add(r, `和上期相差 ${d > 0 ? "增加" : "減少"} ${Math.abs(d).toFixed(1)}%，請複查`); }
    if (p === 0n && l !== null && l > 0n && !r.note) add(r, "上期有種、本期為 0，請註明原因");
  }
  for (const rows of seen.values()) if (rows.length > 1) rows.forEach(r => add(r, `同里同期作同作物回報 ${rows.length} 筆`));
  return out;
}
export type Base = { season: string; crop: string; planted: number; yield: number; unit: string };
export type Total = { season: string; crop: string; villages: number; planted: number; harvested: number; /** 有收穫但缺單位收量時為 null。 */ output: number | null; missing: number; avg: number | null; base?: Base; diff: number | null };
/** 平均收量以收穫面積加權，不是各里數字的平均。 */
export function censusTotals(rows: Cell[], bases: Base[] = []): Total[] {
  const map = new Map<string, Omit<Total, "output"> & { output: number; measured: number; who: Set<string> }>();
  for (const r of rows) {
    if (!r.crop) continue;
    const k = clean(r.season) + "|" + clean(r.crop), t = map.get(k) || { season: r.season, crop: r.crop.trim(), villages: 0, planted: 0, harvested: 0, output: 0, missing: 0, avg: null, diff: null, measured: 0, who: new Set<string>() }, h = num(r.harvested) || 0, y = num(r.yield);
    t.who.add(clean(r.village)); t.planted += num(r.planted) || 0; t.harvested += h; if (y !== null && h > 0) { t.output += h * y; t.measured += h; } else if (h > 0) t.missing++; map.set(k, t);
  }
  return [...map.values()].map(({ measured, who, ...t }) => {
    const base = bases.find(b => clean(b.season) === clean(t.season) && clean(b.crop) === clean(t.crop));
    return { ...t, villages: who.size, avg: measured ? t.output / measured : null, output: t.missing ? null : t.output, base, diff: base && base.planted > 0 ? (t.planted - base.planted) / base.planted * 100 : null };
  }).sort((a, b) => b.planted - a.planted);
}
const API = "https://data.moa.gov.tw/Service/OpenData/FromM/TownCropData.aspx";
/** 農業部農情調查開放資料，每次最多約一萬筆，依序讀到找完該鄉鎮為止。只傳頁碼，不傳任何案件內容。 */
export async function loadBase(town: string, progress: (n: number) => void, get: (url: string) => Promise<unknown> = async u => { const r = await fetch(u, { credentials: "omit", referrerPolicy: "no-referrer" }); if (!r.ok) throw new Error("讀取失敗"); return r.json(); }) {
  const size = 5000, want = clean(town), out: Record<string, unknown>[] = []; let year = "", seen = false;
  for (let page = 0; page < 12; page++) {
    const rows = await get(`${API}?$top=${size}&$skip=${page * size}`) as Record<string, unknown>[];
    if (!Array.isArray(rows)) throw new Error("官方資料格式不符");
    progress((page + 1) * size);
    if (!year && rows.length) year = String(rows[0]["年度"]);
    const mine = rows.filter(r => clean(String(r["縣市"]) + r["鄉鎮"]) === want && String(r["年度"]) === year);
    out.push(...mine); if (mine.length) seen = true;
    if (rows.length < size || (seen && String(rows[rows.length - 1]["鄉鎮"]) !== String(out[out.length - 1]["鄉鎮"]))) break;
  }
  return { year, rows: out.filter(r => String(r["收量單位"]) !== "坪").map((r): Base => ({ season: String(r["期作"]), crop: String(r["作物"]).trim(), planted: Number(r["種植面積/栽培量"]) || 0, yield: Number(r["每單位收穫量"]) || 0, unit: String(r["收量單位"]) })) };
}
export const pctText = (n: number | null) => n === null ? "—" : `${n > 0 ? "＋" : n < 0 ? "－" : ""}${Math.abs(n).toFixed(1)}%`;
export { ha };
