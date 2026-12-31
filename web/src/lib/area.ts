// 多筆土地面積檢核。內部以百萬分之一平方公尺的整數計算，只有顯示時才四捨五入。
export const KINDS = { existing: "既有", applied: "本次申請", excluded: "排除計算" } as const;
export type Kind = keyof typeof KINDS;
/** 分欄保存、不參與計算的面積紀錄。 */
export type Records = { measured: string; declared: string; accepted: string };
export type Parcel = Records & {
  id: string; county: string; town: string; section: string; subsection: string; parent: string; child: string;
  inScope: boolean; registered: string; included: string; note: string;
};
export type Allocation = { parcel: string; area: string };
export type Facility = Records & { id: string; name: string; kind: Kind; reason: string; area: string; allocations: Allocation[] };
export type AreaCase = { title: string; scope: string; limit: string; basis: string; note: string; parcels: Parcel[]; facilities: Facility[] };
/** missing 為尚未填寫，error 為內容有誤，兩者都不產生結果。warn 只提醒。 */
export type Issue = { path: string; level: "missing" | "error" | "warn"; message: string };
export type Row = { id: string; included: bigint; existing: bigint; applied: bigint };
export type Fraction = { num: bigint; den: bigint };
export type Result = {
  base: bigint; existing: bigint; applied: bigint; total: bigint; excluded: bigint; outside: bigint; rows: Row[];
  allowed: Fraction | null; diff: Fraction | null; status: "pending" | "within" | "equal" | "over";
};

const SCALE = 1_000_000n;
const LIMIT_SCALE = 10_000n;
const FORMAT = "agri-area-check";
const VERSION = 1;

const nextId = (prefix: string, rows: { id: string }[]) =>
  prefix + (Math.max(0, ...rows.map(r => Number(/^[pf](\d+)$/.exec(r.id)?.[1] || 0))) + 1);
export const newParcel = (rows: Parcel[]): Parcel => ({
  id: nextId("p", rows), county: "", town: "", section: "", subsection: "", parent: "", child: "",
  inScope: true, registered: "", included: "", measured: "", declared: "", accepted: "", note: "",
});
export const newFacility = (rows: Facility[]): Facility => ({
  id: nextId("f", rows), name: "", kind: "existing", reason: "", area: "", measured: "", declared: "", accepted: "", allocations: [],
});
export const emptyCase = (): AreaCase => ({ title: "", scope: "", limit: "", basis: "", note: "", parcels: [newParcel([])], facilities: [] });

const clean = (s: string) => s.normalize("NFKC").replace(/\s/g, "");
/** 接受全形數字與千分位，回傳純數字字串。 */
function plain(raw: string) {
  const s = clean(raw);
  return /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, "") : s;
}
function parse(raw: string, digits: number): bigint | null {
  const m = /^(\d{1,12})(?:\.(\d+))?$/.exec(plain(raw));
  return m && (m[2] || "").length <= digits ? BigInt(m[1] + (m[2] || "").padEnd(digits, "0")) : null;
}
export const parseArea = (raw: string) => parse(raw, 6);

const place = (s: string) => clean(s).replace(/台/g, "臺");
const digits = (s: string) => clean(s).padStart(4, "0");
export const parcelNo = (p: Parcel) => p.parent.trim() + (p.child.trim() ? "-" + p.child.trim() : "");
export const parcelName = (p: Parcel) =>
  [p.county, p.town, p.section, p.subsection].map(s => s.trim()).join("") + (p.parent.trim() ? parcelNo(p) + " 地號" : "") || "未填地籍";
function parcelKey(p: Parcel) {
  if (![p.county, p.town, p.section].every(s => s.trim()) || !/^\d{1,4}$/.test(clean(p.parent)) || !/^\d{0,4}$/.test(clean(p.child))) return "";
  return [place(p.county), place(p.town), place(p.section).replace(/(.)段$/, "$1"), place(p.subsection).replace(/(.)小段$/, "$1"), digits(p.parent), digits(p.child)].join("|");
}

export function checkArea(c: AreaCase): { issues: Issue[]; result: Result | null } {
  const issues: Issue[] = [];
  const add = (path: string, level: Issue["level"], message: string) => { issues.push({ path, level, message }); };
  const read = (path: string, raw: string, name: string, required: boolean) => {
    const s = clean(raw);
    if (!s) { if (required) add(path, "missing", `請填${name}`); return null; }
    const n = parseArea(raw);
    if (n === null) add(path, "error", /^[-−]/.test(s) ? `${name}不可為負數` : `${name}請填數字，整數最多 12 位，小數最多 6 位`);
    return n;
  };
  const readRecords = (path: string, r: Records) => {
    read(path + ".measured", r.measured, "圖測面積", false);
    read(path + ".declared", r.declared, "申報面積", false);
    read(path + ".accepted", r.accepted, "審查採認面積", false);
  };

  const seen = new Map<string, number[]>();
  c.parcels.forEach((p, i) => { const k = parcelKey(p); if (k) seen.set(k, [...(seen.get(k) || []), i]); });
  const included = new Map<string, bigint>();
  c.parcels.forEach((p, i) => {
    const at = "parcels." + p.id;
    for (const [k, name] of [["county", "縣市"], ["town", "鄉鎮市區"], ["section", "地段"], ["parent", "母地號"]] as const)
      if (!p[k].trim()) add(`${at}.${k}`, "missing", `請填${name}`);
    if (p.parent.trim() && (!/^\d{1,4}$/.test(clean(p.parent)) || !Number(clean(p.parent)))) add(at + ".parent", "error", "母地號請填 1 至 4 位數字，且不可為 0");
    if (!/^\d{0,4}$/.test(clean(p.child))) add(at + ".child", "error", "子地號請填 1 至 4 位數字，沒有子號可留空");
    const same = (seen.get(parcelKey(p)) || []).filter(n => n !== i);
    if (same.length) add(at + ".parent", "error", `與第 ${same.map(n => n + 1).join("、")} 筆土地重複`);
    const registered = read(at + ".registered", p.registered, "登記面積", true);
    const n = read(at + ".included", p.included, "要計入的面積", p.inScope);
    if (n !== null) included.set(p.id, n);
    if (n !== null && registered !== null && n > registered) add(at + ".included", "warn", "要計入的面積大於登記面積，請確認依據");
    readRecords(at, p);
  });
  const scope = c.parcels.filter(p => p.inScope);
  const base = scope.reduce((sum, p) => sum + (included.get(p.id) || 0n), 0n);
  if (!c.parcels.length) add("parcels", "missing", "請新增土地");
  else if (!scope.length) add(`parcels.${c.parcels[0].id}.inScope`, "error", "請至少勾選一筆要計入的土地");
  else if (!base && scope.every(p => included.has(p.id)))
    add(`parcels.${scope[0].id}.included`, "error", "範圍內要計入的面積合計為 0，分母不可為零");

  const rows = new Map<string, Row>(c.parcels.map(p => [p.id, { id: p.id, included: included.get(p.id) || 0n, existing: 0n, applied: 0n }]));
  const names = new Set<string>();
  let excluded = 0n, outside = 0n;
  for (const f of c.facilities) {
    const at = "facilities." + f.id;
    if (!f.name.trim()) add(at + ".name", "missing", "請填設施名稱");
    if (f.kind === "excluded" && !f.reason.trim()) add(at + ".reason", "missing", "請填排除計算的理由");
    const area = read(at + ".area", f.area, "設施總面積", true);
    readRecords(at, f);
    let sum = 0n, filled = 0, valid = true;
    for (const a of f.allocations) {
      if (!clean(a.area)) continue;
      filled++;
      const n = read(`${at}.allocations.${a.parcel}`, a.area, "分配面積", false);
      if (n === null) { valid = false; continue; }
      sum += n;
      const row = rows.get(a.parcel)!;
      if (f.kind === "excluded") continue;
      row[f.kind] += n;
      if (!c.parcels.find(p => p.id === a.parcel)!.inScope) outside += n;
    }
    // 排除計算的設施不影響合計，可不分配。一旦填了仍須平衡。
    if (!filled) { if (f.kind !== "excluded") add(at + ".allocations", "missing", "請填設施坐落各筆土地的分配面積"); }
    else if (valid && area !== null && sum !== area)
      add(at + ".allocations", "error", `分配合計 ${showArea(sum)}，設施總面積 ${showArea(area)}，${sum < area ? "少" : "多"} ${showArea(sum < area ? area - sum : sum - area)}`);
    if (f.kind === "excluded") excluded += area || 0n;
    const key = [clean(f.name), f.kind, area].join("|");
    if (f.name.trim() && area !== null) {
      if (names.has(key)) add(at + ".name", "warn", "與前面設施的名稱、類別及面積相同，請確認沒有重複列計");
      names.add(key);
    }
  }
  for (const p of c.parcels) {
    const row = rows.get(p.id)!;
    if (included.has(p.id) && row.existing + row.applied > row.included)
      add(`parcels.${p.id}.included`, "warn", "分配到此筆的設施面積大於要計入的面積，請確認樓地板或投影面積口徑");
  }

  let limit: bigint | null = null;
  if (clean(c.limit)) {
    limit = parse(c.limit, 4);
    if (limit === null || limit <= 0n || limit > 100n * LIMIT_SCALE) add("limit", "error", "上限請填大於 0、不超過 100 的數字，小數最多 4 位。尚未確認請留空");
    else if (!c.basis.trim()) add("basis", "warn", "已填上限但未填依據，差額僅供試算");
  }
  if (issues.some(i => i.level !== "warn")) return { issues, result: null };

  const inScope = scope.map(p => rows.get(p.id)!);
  const existing = inScope.reduce((n, r) => n + r.existing, 0n);
  const applied = inScope.reduce((n, r) => n + r.applied, 0n);
  const total = existing + applied;
  const den = 100n * LIMIT_SCALE;
  const allowed = limit === null ? null : { num: base * limit, den };
  const gap = allowed ? allowed.num - total * den : 0n;
  return { issues, result: {
    base, existing, applied, total, excluded, outside, rows: [...rows.values()], allowed,
    diff: allowed && { num: gap < 0n ? -gap : gap, den },
    status: !allowed ? "pending" : gap < 0n ? "over" : gap ? "within" : "equal",
  } };
}

/** 四捨五入到指定位數。不能整除時加「約」，避免把捨入後的數字當成確數。 */
function format(num: bigint, den: bigint, places: number, unit: string) {
  const scale = 10n ** BigInt(places);
  const n = (num * scale * 2n + den) / (den * 2n);
  if (!n && num) return `小於 ${places ? "0." + "1".padStart(places, "0") : "1"}${unit}`;
  const whole = String(n / scale).replace(/\B(?=(\d{3})+$)/g, ",");
  const tail = places ? String(n % scale).padStart(places, "0").replace(/0+$/, "") : "";
  return (n * den === num * scale ? "" : "約 ") + whole + (tail ? "." + tail : "") + unit;
}
// 一坪為 400/121 平方公尺。
export const UNITS = { m2: { name: "平方公尺", label: "平方公尺", num: 1n, den: 1n, places: 2 }, ha: { name: "公頃", label: "公頃", num: 1n, den: 10_000n, places: 6 }, ping: { name: "坪", label: "坪", num: 121n, den: 400n, places: 2 } };
export type Unit = keyof typeof UNITS;
export const showDiff = ({ num, den }: Fraction, unit: Unit = "m2") => {
  const u = UNITS[unit];
  return format(num * u.num, den * SCALE * u.den, u.places, " " + u.label);
};
export const showArea = (n: bigint, unit: Unit = "m2") => showDiff({ num: n, den: 1n }, unit);
export const showPercent = (n: bigint, base: bigint) => format(n * 100n, base, 2, "%");
export function convertArea(raw: string, from: Unit): Record<Unit, string> | null {
  const n = parseArea(raw);
  if (n === null) return null;
  const u = UNITS[from];
  const to = (k: Unit) => format(n * u.den * UNITS[k].num, SCALE * u.num * UNITS[k].den, 6, "");
  return { m2: to("m2"), ha: to("ha"), ping: to("ping") };
}

export const exportCase = (c: AreaCase) => JSON.stringify({ format: FORMAT, version: VERSION, case: c }, null, 2);

/** 新增與匯入共用同一上限，確保匯出的檔案都能匯回。 */
export const MAX_ROWS = 500;
type Rec = Record<string, unknown>;
export function importCase(text: string): AreaCase {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error("檔案不是有效的 JSON"); }
  const object = (v: unknown, at: string): Rec => {
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`${at} 內容不符`);
    return v as Rec;
  };
  const list = (v: unknown, at: string) => {
    if (!Array.isArray(v) || v.length > MAX_ROWS) throw new Error(`${at} 須為清單，最多 ${MAX_ROWS} 筆`);
    return v;
  };
  // 依範本逐欄比對型別。多出或缺少的欄位都拒絕，避免匯入時默默遺失資料。
  const fields = <T extends object>(v: unknown, model: T, at: string): T => {
    const o = object(v, at);
    for (const k of Object.keys(o)) if (!Object.prototype.hasOwnProperty.call(model, k)) throw new Error(`${at} 有無法辨識的欄位 ${k}`);
    const out: Rec = {};
    for (const [k, sample] of Object.entries(model)) {
      const x = o[k];
      if (Array.isArray(sample)) list(x, `${at}.${k}`);
      else if (typeof x !== typeof sample || (typeof x === "string" && x.length > 2000)) throw new Error(`${at} 的 ${k} 欄位不符`);
      out[k] = x;
    }
    return out as T;
  };
  const unique = (ids: string[], prefix: string, at: string) => {
    if (ids.some(id => !new RegExp(`^${prefix}\\d{1,9}$`).test(id)) || new Set(ids).size !== ids.length) throw new Error(`${at} 的編號不符或重複`);
  };
  const root = object(data, "檔案");
  if (root.format !== FORMAT) throw new Error("格式不符，請選擇由本工具匯出的檔案");
  if (root.version !== VERSION) throw new Error(`不支援的格式版本 ${String(root.version)}，目前支援版本 ${VERSION}`);
  const c = fields(root.case, emptyCase(), "case");
  const parcels = c.parcels.map((p, i) => fields(p, newParcel([]), `第 ${i + 1} 筆土地`));
  unique(parcels.map(p => p.id), "p", "土地");
  const facilities = c.facilities.map((f, i) => {
    const at = `第 ${i + 1} 項設施`;
    const row = fields(f, newFacility([]), at);
    if (!Object.prototype.hasOwnProperty.call(KINDS, row.kind)) throw new Error(`${at} 的 kind 欄位不符`);
    const allocations = row.allocations.map(a => fields(a, { parcel: "", area: "" }, at + "的分配"));
    for (const a of allocations) if (!parcels.some(p => p.id === a.parcel)) throw new Error(`${at}分配到不存在的土地 ${a.parcel}`);
    if (new Set(allocations.map(a => a.parcel)).size !== allocations.length) throw new Error(`${at}重複分配同一筆土地`);
    return { ...row, allocations };
  });
  unique(facilities.map(f => f.id), "f", "設施");
  return { ...c, parcels, facilities };
}
