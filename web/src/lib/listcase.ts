import { parseArea } from "./area";
import { openCase, packCase } from "./caseFile";
import { validDate } from "./days";
import { bareArea, clean, isoDate, PARTS, twoAreas, UNITS, unitOf, type Unit } from "./disaster";

export type Cell = Record<string, string>;
export type ListCase = { title: string; settings: Cell; rows: Cell[] };
/** area 一律以公頃保存。pick 的 options 為「存的值、可辨識的寫法」。 */
export type Col = { key: string; name: string; re: RegExp; kind?: "area" | "date" | "num" | "pick"; options?: [string, RegExp][]; long?: boolean };
export type Setting = { key: string; label: string; type?: "date"; rows?: number; placeholder?: string; init?: string };
export type Spec = { id: string; title: string; intro: string; cols: Col[]; need: string[]; settings: Setting[]; /** 新增欄位時遞增，舊檔缺少的欄位補空白。 */ version?: number };
export const MAX = 3000;
export const YES_NO: [string, RegExp][] = [["是", /^(?:是|有|能|可|符合|[vyo1○✓✔]|yes)$/i], ["否", /^(?:否|無|不能|不可|不符|[xn0✕✗]|no)$/i]];

const nextId = (rows: Cell[]) => "r" + (Math.max(0, ...rows.map(r => Number(r.id.slice(1)) || 0)) + 1);
export const blankRow = (spec: Spec, rows: Cell[]): Cell => ({ id: nextId(rows), ...Object.fromEntries(spec.cols.map(c => [c.key, ""])) });
/** 手動新增與匯入、開啟案件檔採同一上限。 */
export function addRow(spec: Spec, rows: Cell[]) { if (rows.length >= MAX) throw new Error(`最多 ${MAX.toLocaleString("zh-TW")} 筆，請分檔`); return [...rows, blankRow(spec, rows)]; }
export const emptyList = (spec: Spec): ListCase => ({ title: "", settings: Object.fromEntries(spec.settings.map(s => [s.key, s.init || ""])), rows: [] });
export const micro = (s: string) => s.trim() ? parseArea(s) : null;
export const num = (s: string) => { const n = micro(s); return n === null ? null : Number(n) / 1e6; };
export const ha = (n: number) => n.toLocaleString("zh-TW", { maximumFractionDigits: 4 });
const plain = (m: bigint) => `${m / 1_000_000n}.${String(m % 1_000_000n).padStart(6, "0")}`.replace(/\.?0+$/, "");

/** 在前 15 列內找欄名。面積單位取自欄名或表頭上方，未標示時由使用者選擇，不猜測。 */
export function readList(spec: Spec, table: string[][], existing: Cell[], chosen?: Unit) {
  const read = (line: string[]) => {
    const at = new Map<string, number>(), parts = new Map<string, number>(), used = new Set<number>(), head = line.map(clean), names = head.map(h => h.replace(/\(.*$/, ""));
    // 欄名完全相同者優先，避免「編號」先占用「租約字號」。
    names.forEach((h, i) => { const col = spec.cols.find(c => h === clean(c.name).replace(/\(.*$/, "") && !at.has(c.key)); if (col) { at.set(col.key, i); used.add(i); } });
    names.forEach((h, i) => {
      if (used.has(i)) return;
      const part = (Object.keys(PARTS) as (keyof typeof PARTS)[]).find(k => PARTS[k].test(h) && !parts.has(k)), col = spec.cols.find(c => c.re.test(h) && !at.has(c.key));
      if (col) { at.set(col.key, i); used.add(i); } else if (part && spec.cols.some(c => c.key === "landNo")) { parts.set(part, i); used.add(i); }
    });
    const main = spec.cols.find(c => c.key === "area" && c.kind === "area");
    if (main) bareArea(names, used, i => at.set("area", i), at.has("area"));
    return { at, parts, head, names, used, missing: spec.need.filter(k => !at.has(k) && !(k === "landNo" && parts.has("parent"))) };
  };
  const heads = table.slice(0, 15).map(read), best = heads.reduce((m, h, i) => h.missing.length < heads[m].missing.length ? i : m, 0), f = heads[best];
  if (!f || f.missing.length) throw new Error(twoAreas(f?.names) || `找不到欄名：${(f?.missing || spec.need).map(k => spec.cols.find(c => c.key === k)!.name).join("、")}`);
  const above = /單位[:：]?([^\s,，)）]+)/.exec(table.slice(0, best).flat().map(clean).join(" "))?.[1] || "", units = new Map<string, Unit>();
  for (const c of spec.cols) if (c.kind === "area" && f.at.has(c.key)) {
    const own = /\(([^)]*)\)/.exec(f.head[f.at.get(c.key)!])?.[1] || "", u = unitOf(own) || unitOf(above);
    if (unitOf(own) === null || (!own && u === null)) throw new Error(`不支援的面積單位「${own || above}」，請先換算為公頃或平方公尺`);
    if (!u && !chosen) throw new Error("清冊沒有標示面積單位，請先在「面積單位」選擇公頃或平方公尺");
    units.set(c.key, u || chosen!);
  }
  const rows = [...existing], bad: number[] = [];
  let skipped = 0;
  table.slice(best + 1).forEach((line, i) => {
    const get = (n?: number) => n === undefined ? "" : (line[n] || "").slice(0, 2000).trim();
    const parent = get(f.parts.get("parent")), child = get(f.parts.get("child")), r = blankRow(spec, rows);
    for (const [k, n] of f.at) {
      const c = spec.cols.find(x => x.key === k)!, v = get(n);
      if (c.kind === "area" && v) { const a = parseArea(v); if (a === null) { r[k] = v; bad.push(best + i + 2); } else r[k] = plain(a * UNITS[units.get(k)!][1] / 10_000n); }
      else if (c.kind === "pick" && v) { const o = c.options!.find(([x, re]) => x === v || re.test(clean(v))); if (o) r[k] = o[0]; else { r[k] = ""; bad.push(best + i + 2); } }
      else r[k] = c.kind === "date" ? isoDate(v) : v;
    }
    if ("landNo" in r) { if (!r.landNo && parent) r.landNo = parent + (Number(child) ? "-" + child : ""); r.section += get(f.parts.get("sub")); }
    // 合計、頁尾等缺少關鍵欄位的列不是案件。
    const key = "landNo" in r ? r.landNo || r.section : r.crop;
    if (!key || /^(?:合計|總計|小計)/.test(clean(line.find(Boolean) || ""))) { if (line.some(Boolean)) skipped++; return; }
    rows.push(r);
  });
  if (rows.length > MAX) throw new Error(`最多 ${MAX.toLocaleString("zh-TW")} 筆，請分檔`);
  return { rows: rows.slice(existing.length), skipped, bad: [...new Set(bad)], ignored: f.names.filter((h, i) => h && !f.used.has(i)) };
}
/** 匯出欄名標明單位，可再匯入。 */
export const headOf = (spec: Spec) => spec.cols.map(c => c.name + (c.kind === "area" ? "（公頃）" : ""));
const fileOf = (spec: Spec) => ({ format: "agri-" + spec.id, version: spec.version || 1, maxRows: MAX,
  upgrade: Object.fromEntries(Array.from({ length: (spec.version || 1) - 1 }, (_, i) => [i + 1, (old: Record<string, unknown>) => ({ ...old, settings: { ...emptyList(spec).settings, ...old.settings as object }, rows: Array.isArray(old.rows) ? old.rows.map(r => ({ ...blankRow(spec, []), ...r })) : old.rows })])), model: { ...emptyList(spec), rows: [blankRow(spec, [])] } as ListCase });
export const packList = (spec: Spec, c: ListCase) => packCase(c, fileOf(spec));
export function openList(spec: Spec, text: string) {
  const c = openCase(text, fileOf(spec));
  if (c.rows.some(r => !/^r\d{1,9}$/.test(r.id)) || new Set(c.rows.map(r => r.id)).size !== c.rows.length) throw new Error("案件編號不符或重複");
  for (const col of spec.cols) if (col.options && c.rows.some(r => r[col.key] && !col.options!.some(o => o[0] === r[col.key]))) throw new Error(`${col.name}的選項不符`);
  return c;
}
export type Issues = Map<string, string[]>;
export const collector = () => { const out: Issues = new Map(); return { out, add: (r: Cell, m: string) => { out.set(r.id, [...(out.get(r.id) || []), m]); } }; };
/** 數字與日期格式的共通檢查。 */
export function checkFormat(spec: Spec, rows: Cell[], add: (r: Cell, m: string) => void) {
  for (const r of rows) for (const c of spec.cols) {
    const v = r[c.key]; if (!v) continue;
    if ((c.kind === "area" || c.kind === "num") && num(v) === null) add(r, `${c.name}不是有效數字`);
    if (c.kind === "date" && !validDate(v)) add(r, `${c.name}不是有效日期`);
  }
}
