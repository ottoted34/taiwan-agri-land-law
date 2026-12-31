import { parseArea } from "./area";
import { openCase, packCase } from "./caseFile";
import { addDays, addWorkdays, validDate } from "./days";
import { cnDate, no } from "./gov";

export type Standard = { crop: string; amount: string; minLoss: string };
export type Row = {
  id: string; applicant: string; village: string; section: string; landNo: string; landArea: string; crop: string; declared: string; applied: string;
  found: string; planted: string; damaged: string; loss: string; photos: string; visited: string; note: string; conflict: string;
};
export type DisasterCase = { name: string; notice: string; region: string; /** 救助地區公告日。 */ announced: string; deadline: string; source: string; verified: boolean; verifiedOn: string; standards: Standard[]; rows: Row[] };
export const MAX_ROWS = 3000;
const nextId = (rows: { id: string }[]) => "r" + (Math.max(0, ...rows.map(r => Number(r.id.slice(1)) || 0)) + 1);
export const newRow = (rows: Row[]): Row => ({ id: nextId(rows), applicant: "", village: "", section: "", landNo: "", landArea: "", crop: "", declared: "", applied: "", found: "", planted: "", damaged: "", loss: "", photos: "", visited: "", note: "", conflict: "" });
export const emptyDisaster = (): DisasterCase => ({ name: "", notice: "", region: "", announced: "", deadline: "", source: "", verified: false, verifiedOn: "", standards: [], rows: [] });

export const clean = (s: string) => s.normalize("NFKC").replace(/\s/g, "").replace(/台/g, "臺");
export const micro = (s: string) => s.trim() ? parseArea(s) : null;
const show = (n: bigint) => (Number(n) / 1e6).toLocaleString("zh-TW", { maximumFractionDigits: 2 });
/** 0012、12 與 0012-0000 視為同一筆。格式不明時以原文比對，不猜測。 */
export function landKey(r: Pick<Row, "section" | "landNo">) {
  const no = clean(r.landNo), m = /^(\d{1,4})(?:[-之](\d{1,4}))?$/.exec(no);
  return no && clean(r.section) ? [clean(r.section), m ? m[1].padStart(4, "0") + (m[2] || "").padStart(4, "0") : no].join("|") : "";
}
const pct = (s: string) => { const n = micro(s); return n === null || n > 100_000_000n ? null : Number(n) / 1e6; };

/** 所有異常都列為待查。不刪除、不合併任何一筆申報。 */
export function checkRows(c: DisasterCase): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const add = (r: Row, m: string) => { out.set(r.id, [...(out.get(r.id) || []), m]); };
  const lands = new Map<string, Row[]>();
  for (const r of c.rows) {
    const k = landKey(r);
    if (k) lands.set(k, [...(lands.get(k) || []), r]); else add(r, "地段或地號未填");
    if (r.conflict) add(r, `版本衝突，另有 ${r.conflict} 的紀錄，請核對後保留一筆`);
    for (const [v, n] of [[r.landArea, "土地面積"], [r.declared, "申報面積"], [r.planted, "種植面積"], [r.damaged, "受災面積"]]) if (v.trim() && micro(v) === null) add(r, `${n}不是有效數字`);
    for (const [v, n] of [[r.applied, "申請日期"], [r.visited, "勘查日期"]]) if (v && !validDate(v)) add(r, `${n}不是有效日期`);
    if (r.loss.trim() && pct(r.loss) === null) add(r, "損害程度請填 0 至 100");
    if (r.crop.trim() && r.found.trim() && clean(r.crop) !== clean(r.found)) add(r, `作物不一致，申報${r.crop}、現勘${r.found}`);
    if (r.visited && !(Number(r.photos) > 0)) add(r, "已勘查但缺照片");
    if (c.deadline && r.applied && r.applied > c.deadline) add(r, "申請日逾申請期限");
    const declared = micro(r.declared);
    if (declared !== null && declared < 100_000_000n) add(r, "申報面積不足 0.01 公頃，請確認有無毗鄰土地可合併計算");
    const [land, planted, damaged] = [micro(r.landArea), micro(r.planted), micro(r.damaged)];
    if (planted !== null && damaged !== null && damaged > planted) add(r, "受災面積大於種植面積");
    if (land !== null && planted !== null && planted > land) add(r, "種植面積大於土地面積");
  }
  for (const rows of lands.values()) {
    const seen = new Map<string, number>(), same = (r: Row) => [r.applicant, r.crop].map(clean).join("|");
    for (const r of rows) if (!r.conflict && r.applicant) seen.set(same(r), (seen.get(same(r)) || 0) + 1);
    for (const r of rows) if ((seen.get(same(r)) || 0) > 1 && !r.conflict) add(r, "同一人、同地號、同作物重複申報，請確認是否重複匯入");
    // 同一筆的衝突版本不可重複加總，只取較大的申報面積。
    const groups = new Map<string, bigint>();
    for (const r of rows) { const g = r.conflict ? [r.id, r.conflict].sort().join() : r.id, n = micro(r.declared) || 0n; groups.set(g, n > (groups.get(g) || 0n) ? n : groups.get(g) || 0n); }
    const total = [...groups.values()].reduce((a, b) => a + b, 0n);
    const areas = [...new Set(rows.map(r => micro(r.landArea)).filter((n): n is bigint => n !== null).map(String))].map(BigInt);
    const people = new Set(rows.map(r => clean(r.applicant) || r.id)).size;
    for (const r of rows) {
      if (people > 1) add(r, `同地號有 ${people} 人申報，為多人申報`);
      if (areas.length > 1) add(r, "同地號填載的土地面積不一致");
      const max = areas.length ? areas.reduce((a, b) => a > b ? a : b) : null;
      if (max !== null && total > max) add(r, `同地號申報合計 ${show(total)} 平方公尺，土地 ${show(max)} 平方公尺，差額 ${show(total - max)} 平方公尺`);
    }
  }
  return out;
}

/** 救助辦法第 12 條：翌日起十個工作日受理、三十日內完成勘查。國定假日與公告展延須另行核對。 */
export const reliefDates = (announced: string) => { const apply = addWorkdays(announced, 10), survey = addDays(announced, 30); return apply ? { apply, survey } : null; };
/** 無客觀證明文件時抽樣勘查 20% 以上。等距抽取，起始序號相同則結果相同，方便留存與複核。 */
export function sampleIds(rows: Row[], from = 1) {
  const start = Number.isSafeInteger(from) && from > 0 ? from : 1;
  const n = Math.ceil(rows.length * 0.2), list = groupRows(rows).flatMap(g => g.rows);
  return new Set(Array.from({ length: n }, (_, i) => list[(Math.floor(i * rows.length / n) + start - 1) % rows.length].id));
}
/** 不符規定的事由。只列勘查紀錄看得出來的兩種，其餘由承辦人填寫。 */
export function rejectReasons(r: Row): string[] {
  const loss = pct(r.loss), out: string[] = [];
  if (r.crop.trim() && r.found.trim() && clean(r.crop) !== clean(r.found)) out.push(`申報作物為${r.crop.trim()}，現勘為${r.found.trim()}，與申報項目不符（第12條之1第1項第2款）`);
  if (r.visited && loss !== null && loss < 20) out.push(`現勘損失率${r.loss.trim()}%，未達百分之二十（第12條之1第1項第3款）`);
  return out;
}
export function rejectLetter(c: DisasterCase, r: Row) {
  const why = rejectReasons(r), blank = (s: string, n: string) => s.trim() || `【${n}】`;
  return [`主旨：臺端申請坐落${blank(r.section, "地段")}${blank(r.landNo, "地號")}地號「${blank(c.name, "災害名稱")}」農業天然災害現金救助案，經勘查與規定不符，如有意見請於【期限】前提出申覆，請查照。`, "說明：", "一、依據「農業天然災害救助辦法」第12條、第12條之1規定及臺端申請書辦理。",
    `二、本所於${blank(cnDate(r.visited), "勘查日期")}勘查，結果如下：`, ...(why.length ? why.map((w, i) => no(i + 1) + w + "。") : ["【不符事由】"]), "三、逾期未提出申覆者，依勘查結果層報市府辦理。"].join("\n");
}
/** 依村里與作物加總申報面積，衝突版本只取較大的一筆。 */
export function declaredTotals(rows: Row[]) {
  const out = new Map<string, bigint>(), done = new Set<string>(), byId = new Map(rows.map(r => [r.id, r]));
  for (const r of rows) {
    if (done.has(r.id)) continue;
    const other = r.conflict ? byId.get(r.conflict) : undefined; if (other) done.add(other.id);
    const a = micro(r.declared) || 0n, b = other ? micro(other.declared) || 0n : 0n, k = clean(r.village) + "|" + clean(r.found || r.crop);
    out.set(k, (out.get(k) || 0n) + (a > b ? a : b));
  }
  return out;
}
export const ready = (c: DisasterCase) => c.verified && !!c.source.trim() && !!c.verifiedOn;
export function amountOf(c: DisasterCase, r: Row): { amount: number | null; note: string } {
  if (!ready(c)) return { amount: null, note: "救助標準未核實，停算" };
  if (!r.found.trim() || !r.damaged.trim() || !r.loss.trim()) return { amount: null, note: "尚未勘查完成" };
  const s = c.standards.find(x => clean(x.crop) === clean(r.found));
  if (!s) return { amount: null, note: "公告無對應標準，請確認作物類別" };
  const [area, unit, min, loss] = [micro(r.damaged), micro(s.amount), pct(s.minLoss), pct(r.loss)];
  if (area === null || unit === null || min === null || loss === null) return { amount: null, note: "數字格式有誤" };
  if (loss < min) return { amount: 0, note: `未達損害程度 ${min}%` };
  // 平方公尺 ÷ 10,000 × 每公頃金額，四捨五入至元。
  const den = 10_000n * 1_000_000n * 1_000_000n;
  return { amount: Number((area * unit * 2n + den) / (den * 2n)), note: "" };
}
export function groupRows(rows: Row[]) {
  const map = new Map<string, { village: string; section: string; rows: Row[] }>();
  for (const r of rows) {
    const k = clean(r.village) + "|" + clean(r.section);
    if (!map.has(k)) map.set(k, { village: r.village.trim(), section: r.section.trim(), rows: [] });
    map.get(k)!.rows.push(r);
  }
  return [...map.values()].map(g => ({ ...g, rows: [...g.rows].sort((a, b) => landKey(a).localeCompare(landKey(b))) }))
    .sort((a, b) => a.village.localeCompare(b.village, "zh-Hant") || (a.section < b.section ? -1 : 1));
}
/** 同一案件的衝突版本只計一筆，面積暫不計入並列為待確認。任一筆不能試算時，該作物不列合計金額，避免看似完整。 */
export function totals(c: DisasterCase) {
  const map = new Map<string, { crop: string; count: number; damaged: number; pending: number; amount: number | null }>();
  const done = new Set<string>();
  for (const r of c.rows) {
    if (done.has(r.id)) continue;
    if (r.conflict) done.add(r.conflict);
    const crop = r.found.trim() || r.crop.trim() || "未填作物", t = map.get(crop) || { crop, count: 0, damaged: 0, pending: 0, amount: 0 }, a = amountOf(c, r).amount;
    t.count++; if (r.conflict) t.pending++; else t.damaged += Number(micro(r.damaged) || 0n) / 1e6;
    t.amount = t.amount === null || a === null || r.conflict ? null : t.amount + a;
    map.set(crop, t);
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

export const COLUMNS: [keyof Row, string, RegExp][] = [
  ["applicant", "申請代號", /^(?:申請|申報)?(?:代號|編號|序號|案號)$/], ["village", "村里", /^(?:村里|里別|村別)$/], ["section", "地段", /^(?:地段|段別|段名|段小段)$/], ["landNo", "地號", /^地號$/],
  ["landArea", "土地面積", /^(?:土地|登記|本筆)面積/], ["crop", "申報作物", /^(?:申報作物|作物|作物別|作物名稱|作物種類)$/], ["declared", "申報面積", /^申報(?:受災)?面積/], ["applied", "申請日期", /^(?:申請|申報|受理)日期?$/],
  ["found", "現勘作物", /^(?:現勘|勘查)作物$/], ["planted", "種植面積", /^種植面積/], ["damaged", "受災面積", /^(?:受災|被害|核定受災)面積/], ["loss", "損害程度", /^(?:損害|被害)(?:程度|率)/],
  ["photos", "照片張數", /^照片(?:張數|數)?$/], ["visited", "勘查日期", /^(?:勘查|現勘)日期?$/], ["note", "備註", /^備註$/],
];
/** 支援由 Excel 貼上的定位字元分隔，以及 CSV。 */
export function parseTable(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, ""), sep = t.replace(/"(?:[^"]|"")*"/g, "").includes("\t") ? "\t" : ",";
  const rows: string[][] = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (quoted) { if (ch === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch; }
    else if (ch === '"' && !cell) quoted = true;
    else if (ch === sep) { rows[rows.length - 1].push(cell); cell = ""; }
    else if (ch === "\n") { rows[rows.length - 1].push(cell.replace(/\r$/, "")); cell = ""; rows.push([]); }
    else cell += ch;
  }
  rows[rows.length - 1].push(cell);
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
}
/** 民國年月日轉西元，其餘維持原文由使用者核對。 */
export function isoDate(s: string) {
  const m = /^(\d{2,4})[/.年-](\d{1,2})[/.月-](\d{1,2})日?$/.exec(clean(s));
  const seven = /^(1\d{2})(\d{2})(\d{2})$/.exec(clean(s));
  if (!m && seven) return `${Number(seven[1]) + 1911}-${seven[2]}-${seven[3]}`;
  if (!m) return s;
  const y = Number(m[1]) < 1911 ? Number(m[1]) + 1911 : Number(m[1]);
  return `${y}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
}
export const UNITS = { m2: ["平方公尺", 1n], ha: ["公頃", 10_000n], are: ["公畝", 100n] } as const;
export type Unit = keyof typeof UNITS;
const AREAS = ["landArea", "declared", "planted", "damaged"] as const;
export const PARTS = { sub: /^小段$/, parent: /^(?:地號)?母[地]?號$/, child: /^(?:地號)?子[地]?號$/ };
export function unitOf(text: string): Unit | "" | null {
  const t = text.normalize("NFKC").replace(/\s/g, "");
  if (!t) return "";
  if (/^(?:公頃|ha|hectares?)$/i.test(t)) return "ha";
  if (/^(?:平方公尺|平方米|m2)$/i.test(t)) return "m2";
  return t === "公畝" || t === "a" ? "are" : null;
}
/** 只有一個欄名就叫「面積」時視為申報面積，兩個以上不猜測。 */
export function bareArea(names: string[], used: Set<number>, put: (i: number) => void, known: boolean) {
  const at = names.flatMap((h, i) => h === "面積" && !used.has(i) ? [i] : []);
  if (!known && at.length === 1) { put(at[0]); used.add(at[0]); }
}
export const twoAreas = (names: string[] = []) => names.filter(h => h === "面積").length > 1 ? `清冊有 ${names.filter(h => h === "面積").length} 個「面積」欄，無法分辨，請把欄名改成「土地面積」與「申報面積」` : "";
/** 清冊前面常有標題列，因此在前 15 列內找欄名。面積單位取自欄名或表頭上方，未標示時由使用者選擇，不猜測。 */
export function mapRows(table: string[][], existing: Row[], chosen?: Unit) {
  const need = ["section", "landNo", "crop", "declared"] as const;
  const read = (line: string[]) => {
    const at = new Map<keyof Row, number>(), parts = new Map<keyof typeof PARTS, number>(), used = new Set<number>();
    const head = line.map(h => clean(h)), names = head.map(h => h.replace(/\(.*$/, ""));
    names.forEach((h, i) => {
      const part = (Object.keys(PARTS) as (keyof typeof PARTS)[]).find(k => PARTS[k].test(h) && !parts.has(k));
      const col = COLUMNS.find(([k, , re]) => re.test(h) && !at.has(k));
      if (part) { parts.set(part, i); used.add(i); } else if (col) { at.set(col[0], i); used.add(i); }
    });
    bareArea(names, used, i => at.set("declared", i), at.has("declared"));
    const missing = need.filter(k => !at.has(k) && !(k === "landNo" && parts.has("parent")));
    return { at, parts, head, names, used, missing };
  };
  const heads = table.slice(0, 15).map(read);
  const best = heads.reduce((m, h, i) => h.missing.length < heads[m].missing.length ? i : m, 0), found = heads[best];
  if (!found || found.missing.length) throw new Error(twoAreas(found?.names) || `找不到欄名：${(found?.missing || need).map(k => COLUMNS.find(c => c[0] === k)![1]).join("、")}`);
  const { at, parts, head, names, used } = found;
  const above = /單位[:：]?([^\s,，)）]+)/.exec(table.slice(0, best).flat().map(clean).join(" "))?.[1] || "";
  const units = new Map<keyof Row, Unit>();
  for (const k of AREAS) if (at.has(k)) {
    const own = /\(([^)]*)\)/.exec(head[at.get(k)!])?.[1] || "", u = unitOf(own) || unitOf(above);
    if (unitOf(own) === null || (!own && u === null)) throw new Error(`不支援的面積單位「${own || above}」，請先換算為公頃或平方公尺`);
    if (!u && !chosen) throw new Error("清冊沒有標示面積單位，請先在「面積單位」選擇公頃或平方公尺");
    units.set(k, u || chosen!);
  }
  const rows = [...existing], bad: number[] = [];
  let skipped = 0;
  table.slice(best + 1).forEach((line, i) => {
    const get = (n?: number) => n === undefined ? "" : (line[n] || "").slice(0, 2000).trim();
    const sub = get(parts.get("sub")), parent = get(parts.get("parent")), child = get(parts.get("child"));
    const landNo = get(at.get("landNo")) || (parent ? parent + (Number(child) ? "-" + child : "") : ""), section = get(at.get("section")) + sub;
    // 合計、頁尾等沒有地段地號的列不是申報案件。
    if (!landNo && !section) { if (line.some(Boolean)) skipped++; return; }
    const r = newRow(rows);
    for (const [k, n] of at) {
      const v = get(n);
      if (units.has(k) && v) {
        const area = parseArea(v), factor = UNITS[units.get(k)!][1];
        if (area === null) { r[k] = v; bad.push(best + i + 2); } else { const m = area * factor; r[k] = `${m / 1_000_000n}.${String(m % 1_000_000n).padStart(6, "0")}`.replace(/\.?0+$/, ""); }
      } else r[k] = k === "applied" || k === "visited" ? isoDate(v) : v;
    }
    rows.push({ ...r, section, landNo });
  });
  if (rows.length > MAX_ROWS) throw new Error(`最多 ${MAX_ROWS.toLocaleString("zh-TW")} 筆，請依村里分檔`);
  return { rows: rows.slice(existing.length), ignored: names.filter((h, i) => h && !used.has(i)), skipped, bad: [...new Set(bad)], unit: [...new Set(units.values())].map(u => UNITS[u][0]).join("、") };
}

const content = (r: Row) => JSON.stringify({ ...r, id: "", conflict: "" });
/** 手機與電腦的檔案復線合併。同編號而內容不同時兩筆都保留，由承辦人決定。 */
export function merge(mine: DisasterCase, other: DisasterCase) {
  if (clean(mine.name) !== clean(other.name) || clean(mine.notice) !== clean(other.notice)) throw new Error("兩個檔案屬於不同災害或公告版本，不能合併");
  const rows = [...mine.rows];
  let added = 0, same = 0, conflicts = 0;
  for (const r of other.rows) {
    if (rows.some(x => content(x) === content(r) && (x.id === r.id || x.conflict === r.id))) { same++; continue; }
    const i = rows.findIndex(x => x.id === r.id);
    if (i < 0) { rows.push(r); added++; continue; }
    // 編號相同但地號與申請代號都不同，是兩台裝置各自新增的不同案件。
    const separate = landKey(rows[i]) !== landKey(r) && clean(rows[i].applicant) !== clean(r.applicant);
    const id = nextId([...rows, ...other.rows]);
    if (separate) { if (rows.some(x => content(x) === content(r))) { same++; continue; } rows.push({ ...r, id, conflict: "" }); added++; continue; }
    rows[i] = { ...rows[i], conflict: id };
    rows.push({ ...r, id, conflict: r.id });
    conflicts++;
  }
  if (rows.length > MAX_ROWS) throw new Error(`合併後超過 ${MAX_ROWS.toLocaleString("zh-TW")} 筆，請依村里分檔`);
  return { next: { ...mine, rows }, added, same, conflicts };
}

const FILE = { format: "agri-disaster", version: 2, upgrade: { 1: (old: Record<string, unknown>) => ({ announced: "", ...old }) }, model: { ...emptyDisaster(), standards: [{ crop: "", amount: "", minLoss: "" }], rows: [newRow([])] } as DisasterCase, maxRows: MAX_ROWS };
export const exportDisaster = (c: DisasterCase) => packCase(c, FILE);
export function importDisaster(text: string) {
  const c = openCase(text, FILE);
  if (c.rows.some(r => !/^r\d{1,9}$/.test(r.id)) || new Set(c.rows.map(r => r.id)).size !== c.rows.length) throw new Error("案件編號不符或重複");
  return c;
}
