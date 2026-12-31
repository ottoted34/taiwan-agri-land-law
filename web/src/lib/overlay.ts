import clip from "polygon-clipping";
import { newFacility, newParcel, type AreaCase, emptyCase } from "./area";
import { CRS, toWork, ZONES, type Crs, type Point, type Zone } from "./crs";

export { toWork, type Crs, type Point, type Zone };
export type Multi = Point[][][];
export const ROLES = { parcel: "土地", existing: "既有設施", applied: "本次申請", other: "其他參考" } as const;
export type Role = keyof typeof ROLES;
/** coords 保存原始坐標，量測時才轉換，來源可以回查。 */
export type Shape = { id: string; name: string; role: Role; crs: Crs; coords: Multi; registered: string; source: string; date: string; accuracy: string };
export type Line = { id: string; name: string; crs: Crs; points: Point[] };
export type OverlayCase = { title: string; note: string; zone: Zone | ""; shapes: Shape[]; lines: Line[] };
export type Op = "union" | "intersection" | "difference";
export const OPS: Record<Op, string> = { union: "聯集（合起來的範圍）", intersection: "交集（重疊的範圍）", difference: "扣除（從第一個圖形減去其他）" };

export const MAX_SHAPES = 200;
const MAX_POINTS = 20_000, MAX_RING = 3_000;
const FORMAT = "agri-overlay", VERSION = 2;
/** 小於此面積的重疊或超出視為坐標捨入誤差。 */
export const TOLERANCE = 0.01;

export const emptyOverlay = (): OverlayCase => ({ title: "", note: "", zone: "", shapes: [], lines: [] });
export const newLine = (rows: Line[], crs: Crs, points: Point[]): Line => ({ id: "l" + (Math.max(0, ...rows.map(s => Number(s.id.slice(1)) || 0)) + 1), name: "", crs, points });
export const lengthOf = (points: Point[]) => points.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);
export const newShape = (rows: Shape[], role: Role, crs: Crs, coords: Multi): Shape => ({
  id: "s" + (Math.max(0, ...rows.map(s => Number(s.id.slice(1)) || 0)) + 1), name: "", role, crs, coords, registered: "", source: "", date: "", accuracy: "",
});
export const countPoints = (shapes: Pick<Shape, "coords">[]) => shapes.reduce((n, s) => n + s.coords.flat(2).length, 0);
export function checkLimits(shapes: Pick<Shape, "coords">[]) {
  if (shapes.length > MAX_SHAPES) throw new Error(`最多 ${MAX_SHAPES} 個圖形`);
  if (countPoints(shapes) > MAX_POINTS) throw new Error(`全部圖形合計最多 ${MAX_POINTS.toLocaleString("zh-TW")} 個點，請先簡化`);
}

// 以第一點為原點計算，避免大坐標相乘損失精度。
function signed(ring: Point[]) {
  const [ox, oy] = ring[0];
  return ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + (x - ox) * (v - oy) - (u - ox) * (y - oy); }, 0) / 2;
}
export const areaOf = (m: Multi) => m.reduce((sum, poly) => sum + poly.reduce((n, r, i) => n + (i ? -1 : 1) * Math.abs(signed(r)), 0), 0);

function ringOf(raw: unknown): Point[] {
  if (!Array.isArray(raw)) throw new Error("坐標格式不符");
  const out: Point[] = [];
  for (const p of raw) {
    if (!Array.isArray(p) || typeof p[0] !== "number" || typeof p[1] !== "number" || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) throw new Error("坐標格式不符");
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push([p[0], p[1]]);
  }
  if (out.length > 1 && out[0][0] === out[out.length - 1][0] && out[0][1] === out[out.length - 1][1]) out.pop();
  if (out.length < 3) throw new Error("至少需要 3 個不同的點");
  if (out.length > MAX_RING) throw new Error(`單一邊界最多 ${MAX_RING} 個點，請先簡化`);
  const side = (a: Point, b: Point, c: Point) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < out.length; i++) for (let j = i + 2; j < out.length; j++) {
    if (!i && j === out.length - 1) continue;
    const a = out[i], b = out[i + 1], c = out[j], d = out[(j + 1) % out.length];
    if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) throw new Error(`邊界自己交叉（第 ${i + 1} 點與第 ${j + 1} 點附近），請檢查點的順序`);
  }
  const xs = out.map(p => p[0]), ys = out.map(p => p[1]);
  if (Math.abs(signed(out)) <= 1e-9 * (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))) throw new Error("這些點圍成的面積為 0");
  return out;
}
export function multiOf(raw: unknown): Multi {
  if (!Array.isArray(raw) || !raw.length) throw new Error("坐標格式不符");
  return raw.map(poly => { if (!Array.isArray(poly) || !poly.length) throw new Error("坐標格式不符"); return poly.map(ringOf); });
}

function readPoints(text: string) {
  const pts: Point[] = [];
  text.normalize("NFKC").split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const v = line.trim().split(/[\s,]+/);
    if (v.length !== 2 || !v.every(x => /^-?\d+(\.\d+)?$/.test(x))) throw new Error(`第 ${i + 1} 行請填兩個數字，例如 10, 20`);
    pts.push([Number(v[0]), Number(v[1])]);
  });
  return pts;
}
export const parsePoints = (text: string): Multi => multiOf([[readPoints(text)]]);
function lineOf(raw: unknown): Point[] {
  if (!Array.isArray(raw) || raw.length > MAX_RING || !raw.every(p => Array.isArray(p) && p.length === 2 && p.every(v => typeof v === "number" && Number.isFinite(v)))) throw new Error("線段坐標格式不符");
  if (!lengthOf(raw)) throw new Error("線段至少需要 2 個不同的點");
  return raw.map(([x, y]) => [x, y]);
}
export const parseLine = (text: string) => lineOf(readPoints(text));

export type Found = { name: string; coords: Multi };
export type Reading = { items: Found[]; skipped: number; declared: Crs | null };
const EPSG: Record<string, Crs> = { "4326": "wgs84", "3824": "twd97-ll", "3826": "twd97-121", "3825": "twd97-119", "3828": "twd67-121", "3827": "twd67-119" };
type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? v as Rec : {});

export function readGeoJson(text: string): Reading {
  let root: Rec;
  try { root = rec(JSON.parse(text)); } catch { throw new Error("檔案不是有效的 JSON"); }
  let declared: Crs | null = null;
  if (root.crs) {
    const name = String(rec(rec(root.crs).properties).name ?? "");
    declared = /CRS84$/i.test(name) ? "wgs84" : EPSG[/EPSG:+(?:[\d.]*:)?(\d+)$/i.exec(name)?.[1] || ""] || null;
    if (!declared) throw new Error(`檔案標示的坐標系「${name || "未具名"}」不在支援範圍，請先轉換`);
  }
  const items: Found[] = [];
  let skipped = 0;
  const visit = (node: Rec, name: string, depth: number) => {
    if (depth > 20) throw new Error("檔案結構過深");
    const each = (list: unknown) => { if (!Array.isArray(list)) throw new Error("GeoJSON 結構不符"); list.forEach(x => visit(rec(x), name, depth + 1)); };
    if (node.type === "FeatureCollection") each(node.features);
    else if (node.type === "GeometryCollection") each(node.geometries);
    else if (node.type === "Feature") {
      const p = rec(node.properties);
      const label = ["name", "Name", "NAME", "名稱", "地號"].map(k => p[k]).find(v => typeof v === "string" || typeof v === "number");
      if (node.geometry) visit(rec(node.geometry), label === undefined ? "" : String(label).slice(0, 200), depth + 1); else skipped++;
    } else if (node.type === "Polygon" || node.type === "MultiPolygon") {
      try { items.push({ name, coords: multiOf(node.type === "Polygon" ? [node.coordinates] : node.coordinates) }); }
      catch (e) { throw new Error(`第 ${items.length + 1} 個面${name ? "「" + name + "」" : ""}：${(e as Error).message}`); }
    } else skipped++;
  };
  visit(root, "", 0);
  if (!items.length) throw new Error("檔案中沒有面（Polygon）圖形");
  return { items, skipped, declared };
}
/** KML 規格固定使用 WGS84 經緯度。 */
export function readKml(text: string): Reading {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.getElementsByTagName("parsererror").length || doc.documentElement.localName !== "kml") throw new Error("檔案不是有效的 KML");
  const all = (el: Element | Document, tag: string) => Array.from(el.getElementsByTagNameNS("*", tag));
  const ring = (el: Element) => (all(el, "coordinates")[0]?.textContent || "").trim().split(/\s+/).map(t => t.split(",").slice(0, 2).map(v => v.trim() ? Number(v) : NaN));
  const items: Found[] = [];
  let skipped = 0;
  for (const mark of all(doc, "Placemark")) {
    const name = (Array.from(mark.children).find(c => c.localName === "name")?.textContent || "").trim().slice(0, 200);
    const polys = all(mark, "Polygon");
    if (!polys.length) { skipped++; continue; }
    try { items.push({ name, coords: multiOf(polys.map(p => [...all(p, "outerBoundaryIs"), ...all(p, "innerBoundaryIs")].map(ring))) }); }
    catch (e) { throw new Error(`第 ${items.length + 1} 個面${name ? "「" + name + "」" : ""}：${(e as Error).message}`); }
  }
  if (!items.length) throw new Error("檔案中沒有面（Polygon）圖形");
  return { items, skipped, declared: "wgs84" };
}

const round = (v: number) => Math.round(v * 1000) / 1000;
const open = (m: Multi): Multi => m.map(p => p.map(r => r.slice(0, -1)));
export function combine(op: Op, [first, ...rest]: Multi[]): Multi {
  try { return open(clip[op](first, ...rest)); }
  catch { throw new Error("圖形邊界過於接近或複雜，無法運算，請檢查重複點或簡化邊界"); }
}
const cache = new WeakMap<Multi, Map<string, { geometry: Multi | null; error: string }>>();
/** 轉到量測坐標系並取至公厘。原始坐標不變。 */
export function shapeOf(s: Shape, zone: Zone) {
  const saved = cache.get(s.coords) || new Map();
  cache.set(s.coords, saved);
  const key = s.crs + zone;
  if (!saved.has(key)) {
    try {
      const m = s.coords.map(p => p.map(r => r.map(pt => toWork(pt, s.crs, zone).map(round) as Point)));
      saved.set(key, { geometry: combine("union", [m]), error: "" });
    } catch (e) { saved.set(key, { geometry: null, error: (e as Error).message }); }
  }
  return saved.get(key)! as { geometry: Multi | null; error: string };
}
export function boundsOf(ms: Multi[]) {
  let b: [number, number, number, number] | null = null;
  for (const [x, y] of ms.flat(3)) b = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] : [x, y, x, y];
  return b;
}
const pairs = new WeakMap<Multi, WeakMap<Multi, number>>();
function shared(a: Multi, b: Multi) {
  const p = boundsOf([a]), q = boundsOf([b]);
  if (!p || !q || p[0] >= q[2] || q[0] >= p[2] || p[1] >= q[3] || q[1] >= p[3]) return 0;
  const row = pairs.get(a) || new WeakMap<Multi, number>();
  pairs.set(a, row);
  if (!row.has(b)) row.set(b, areaOf(combine("intersection", [a, b])));
  return row.get(b)!;
}
export type Allocation = { rows: { id: string; area: number; parts: { parcel: string; area: number }[]; outside: number }[]; overlaps: { a: string; b: string; area: number }[] };
export function allocate(c: OverlayCase): Allocation {
  if (!c.zone) return { rows: [], overlaps: [] };
  const zone = c.zone;
  const ready = c.shapes.flatMap(s => { const { geometry } = shapeOf(s, zone); return geometry ? [{ s, geometry }] : []; });
  const parcels = ready.filter(x => x.s.role === "parcel");
  const overlaps = parcels.flatMap((p, i) => parcels.slice(i + 1).flatMap(q => { const area = shared(p.geometry, q.geometry); return area > TOLERANCE ? [{ a: p.s.id, b: q.s.id, area }] : []; }));
  const rows = ready.filter(x => x.s.role === "existing" || x.s.role === "applied").map(({ s, geometry }) => {
    const area = areaOf(geometry);
    const hit = parcels.map(p => ({ parcel: p.s.id, area: shared(geometry, p.geometry), geometry: p.geometry })).filter(p => p.area > 0);
    // 宗地互相重疊時分配合計會大於設施面積，因此範圍外另以扣除計算，不用相減。
    const outside = hit.length ? areaOf(combine("difference", [geometry, ...hit.map(h => h.geometry)])) : area;
    return { id: s.id, area, parts: hit.map(({ parcel, area }) => ({ parcel, area })), outside };
  });
  return { rows, overlaps };
}

export function lineIn(l: Line, zone: Zone): { points: Point[] | null; error: string } {
  try { return { points: l.points.map(p => toWork(p, l.crs, zone)), error: "" }; }
  catch (e) { return { points: null, error: (e as Error).message }; }
}
/** 圖測值另存在圖測欄，登記面積與要計入的面積不受影響。 */
export type Land = { county: string; town: string; section: string; parent: string; child: string };
export function toAreaCase(c: OverlayCase, lands = new Map<string, Land>()): AreaCase {
  if (!c.zone) throw new Error("請先選擇量測坐標系");
  const zone = c.zone;
  const cents = (n: number) => Math.round(n * 100);
  const text = (n: number) => String(n / 100);
  const out: AreaCase = { ...emptyCase(), title: c.title, note: "圖測面積由地籍套繪帶入，待核對。", parcels: [] };
  const ids = new Map<string, string>();
  for (const s of c.shapes) if (s.role === "parcel") {
    const { geometry } = shapeOf(s, zone);
    if (!geometry) continue;
    const p = { ...newParcel(out.parcels), ...lands.get(s.name.trim()), registered: s.registered, measured: text(cents(areaOf(geometry))), note: "圖形：" + (s.name.trim() || s.id) };
    ids.set(s.id, p.id);
    out.parcels.push(p);
  }
  for (const r of allocate(c).rows) {
    const s = c.shapes.find(x => x.id === r.id)!;
    const total = cents(r.area);
    const parts = r.parts.map(p => ({ parcel: ids.get(p.parcel)!, n: cents(p.area) })).filter(p => p.n);
    const gap = total - parts.reduce((sum, p) => sum + p.n, 0);
    // 只吸收捨入尾差。確有超出或重疊時保留差額，由占地試算頁指出。
    if (gap && parts.length && Math.abs(gap) <= parts.length + 1 && r.outside <= TOLERANCE) parts.reduce((m, p) => p.n > m.n ? p : m).n += gap;
    out.facilities.push({ ...newFacility(out.facilities), name: s.name.trim(), kind: s.role === "existing" ? "existing" : "applied", reason: "圖測帶入，待核對",
      area: text(total), measured: text(total), allocations: parts.map(p => ({ parcel: p.parcel, area: text(p.n) })) });
  }
  return out;
}

export const exportOverlay = (c: OverlayCase) => JSON.stringify({ format: FORMAT, version: VERSION, case: c }, null, 1);
export function importOverlay(text: string): OverlayCase {
  let root: Rec;
  try { root = rec(JSON.parse(text)); } catch { throw new Error("檔案不是有效的 JSON"); }
  if (root.format !== FORMAT) throw new Error("格式不符，請選擇由本工具匯出的檔案");
  if (root.version !== VERSION && root.version !== 1) throw new Error(`不支援的格式版本 ${String(root.version)}，目前支援版本 ${VERSION}`);
  const strict = (v: unknown, keys: string[], at: string) => {
    const o = rec(v);
    const extra = Object.keys(o).find(k => !keys.includes(k)), missing = keys.find(k => !(k in o));
    if (extra || missing) throw new Error(`${at} 的 ${extra || missing} 欄位不符`);
    return o;
  };
  const str = (o: Rec, k: string, at: string) => { const v = o[k]; if (typeof v !== "string" || v.length > 2000) throw new Error(`${at} 的 ${k} 欄位不符`); return v; };
  const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
  // 版本 1 沒有線段。
  const c = strict(root.version === 1 ? { ...rec(root.case), lines: [] } : root.case, ["title", "note", "zone", "shapes", "lines"], "案件");
  const zone = str(c, "zone", "案件");
  if (zone && !has(ZONES, zone)) throw new Error("案件的 zone 欄位不符");
  if (!Array.isArray(c.shapes)) throw new Error("案件的 shapes 欄位不符");
  if (c.shapes.length > MAX_SHAPES) throw new Error(`最多 ${MAX_SHAPES} 個圖形`);
  const shapes = c.shapes.map((v, i): Shape => {
    const at = `第 ${i + 1} 個圖形`;
    const o = strict(v, ["id", "name", "role", "crs", "coords", "registered", "source", "date", "accuracy"], at);
    const role = str(o, "role", at), crs = str(o, "crs", at), id = str(o, "id", at);
    if (!has(ROLES, role)) throw new Error(`${at} 的 role 欄位不符`);
    if (!has(CRS, crs)) throw new Error(`${at} 的 crs 欄位不符`);
    if (!/^s\d{1,9}$/.test(id)) throw new Error(`${at} 的編號不符`);
    return { id, name: str(o, "name", at), role: role as Role, crs: crs as Crs, coords: multiOf(o.coords), registered: str(o, "registered", at), source: str(o, "source", at), date: str(o, "date", at), accuracy: str(o, "accuracy", at) };
  });
  if (new Set(shapes.map(s => s.id)).size !== shapes.length) throw new Error("圖形編號重複");
  checkLimits(shapes);
  if (!Array.isArray(c.lines) || c.lines.length > MAX_SHAPES) throw new Error(`線段須為清單，最多 ${MAX_SHAPES} 條`);
  const lines = c.lines.map((v, i): Line => {
    const at = `第 ${i + 1} 條線段`, o = strict(v, ["id", "name", "crs", "points"], at), id = str(o, "id", at), crs = str(o, "crs", at);
    if (!has(CRS, crs) || !/^l\d{1,9}$/.test(id)) throw new Error(`${at} 的編號或坐標系不符`);
    return { id, name: str(o, "name", at), crs: crs as Crs, points: lineOf(o.points) };
  });
  if (new Set(lines.map(l => l.id)).size !== lines.length) throw new Error("線段編號重複");
  return { title: str(c, "title", "案件"), note: str(c, "note", "案件"), zone: zone as Zone | "", shapes, lines };
}
