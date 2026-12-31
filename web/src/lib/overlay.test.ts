import { expect, it } from "vitest";
import { checkArea } from "./area";
import { areaCase, setAreaCase } from "./areaStore";
import { clearApp } from "./library";
import {
  allocate, areaOf, combine, emptyOverlay, exportOverlay, importOverlay, lengthOf, newLine, parseLine, newShape, parsePoints, readGeoJson, shapeOf, toAreaCase, toWork, type Crs, type OverlayCase, type Shape, type Zone,
} from "./overlay";
import { overlayCase, setOverlayCase } from "./overlayStore";

const near = (a: [number, number], b: [number, number], d: number) => { expect(Math.abs(a[0] - b[0])).toBeLessThan(d); expect(Math.abs(a[1] - b[1])).toBeLessThan(d); };
const box = (x: number, y: number, w: number, h: number) => `${x},${y}\n${x + w},${y}\n${x + w},${y + h}\n${x},${y + h}`;
const make = (id: string, role: Shape["role"], text: string, crs: Crs = "local"): Shape => ({ ...newShape([], role, crs, parsePoints(text)), id, name: id });
const sample = (): OverlayCase => ({ ...emptyOverlay(), zone: "local", shapes: [make("s1", "parcel", box(0, 0, 10, 10)), make("s2", "parcel", box(10, 0, 10, 10)), make("s3", "applied", box(6, 2, 8, 5))] });

it("驗收：兩個 100 ㎡方形重疊 20 ㎡，聯集為 180 ㎡", () => {
  const a = parsePoints(box(0, 0, 10, 10)), b = parsePoints(box(8, 0, 10, 10));
  expect(areaOf(combine("union", [a, b]))).toBeCloseTo(180, 6);
  expect(areaOf(combine("intersection", [a, b]))).toBeCloseTo(20, 6);
  expect(areaOf(combine("difference", [a, b]))).toBeCloseTo(80, 6);
});
it("交集為空時面積為 0，內洞會扣除", () => {
  expect(areaOf(combine("intersection", [parsePoints(box(0, 0, 1, 1)), parsePoints(box(5, 5, 1, 1))]))).toBe(0);
  expect(areaOf(combine("difference", [parsePoints(box(0, 0, 10, 10)), parsePoints(box(2, 2, 3, 3))]))).toBeCloseTo(91, 6);
});
it("WGS84 投影到 TWD97 二度分帶，與 PROJ 對照值相差小於 1 公厘", () => {
  near(toWork([121.5654, 25.033], "wgs84", "121"), [307056.8189794878, 2769551.8368621687], 0.001);
  near(toWork([120.3014, 22.6273], "wgs84", "121"), [178188.55328866013, 2503182.3669003937], 0.001);
  near(toWork([119.5663, 23.5711], "wgs84", "119"), [307806.25299733353, 2607639.236590218], 0.001);
});
it("不同分帶互轉", () => {
  near(toWork([103643.2548302621, 2608257.3443733463], "twd97-121", "119"), [307806.25299733353, 2607639.236590218], 0.002);
});
it("TWD67 轉換與 EPSG 平移參數相差在 4 公尺內，119 分帶不轉換", () => {
  near(toWork([250000, 2650000], "twd67-121", "121"), [250828.589, 2649793.085], 4);
  near(toWork([300000, 2770000], "twd67-121", "121"), [300828.589, 2769793.085], 4);
  expect(() => toWork([300000, 2600000], "twd67-119", "119")).toThrow("TWD67");
});
it("本地平面與實際坐標不可混用，坐標超出範圍時拒絕", () => {
  expect(() => toWork([0, 0], "local", "121")).toThrow("本地平面");
  expect(() => toWork([121, 24], "wgs84", "local")).toThrow("本地平面");
  expect(() => toWork([250000, 2650000], "wgs84", "121")).toThrow("經緯度");
  expect(() => toWork([24, 121], "wgs84", "121")).toThrow("順序");
  expect(() => toWork([121, 24], "twd97-121", "121")).toThrow("二度分帶");
});
it("坐標清單：支援逗號與空白，指出錯誤行與自相交", () => {
  expect(areaOf(parsePoints("0 0\n10, 0\n10，10\n0\t10"))).toBe(100);
  expect(() => parsePoints("0,0\n1")).toThrow("第 2 行");
  expect(() => parsePoints("0,0\n1,1")).toThrow("3 個");
  expect(() => parsePoints("0,0\n10,10\n10,0\n0,10")).toThrow("交叉");
  expect(() => parsePoints("0,0\n5,5\n10,10")).toThrow("面積為 0");
});
it("GeoJSON 讀取面、多面與名稱，略過點線並回報", () => {
  const sq = [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]];
  const r = readGeoJson(JSON.stringify({ type: "FeatureCollection", features: [
    { type: "Feature", properties: { 地號: "0012-0001" }, geometry: { type: "Polygon", coordinates: sq } },
    { type: "Feature", properties: null, geometry: { type: "MultiPolygon", coordinates: [sq] } },
    { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [0, 0] } }] }));
  expect(r.items.map(i => i.name)).toEqual(["0012-0001", ""]);
  expect(r.skipped).toBe(1);
  expect(areaOf(r.items[0].coords)).toBe(100);
  expect(r.declared).toBeNull();
});
it("GeoJSON 標示的坐標系會回報，無法辨識時不猜測", () => {
  const g = (name: string) => JSON.stringify({ type: "Polygon", crs: { type: "name", properties: { name } }, coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] });
  expect(readGeoJson(g("urn:ogc:def:crs:EPSG::3826")).declared).toBe("twd97-121");
  expect(readGeoJson(g("urn:ogc:def:crs:OGC:1.3:CRS84")).declared).toBe("wgs84");
  expect(() => readGeoJson(g("EPSG:3857"))).toThrow("EPSG:3857");
  expect(() => readGeoJson("{")).toThrow("JSON");
  expect(() => readGeoJson('{"type":"Point","coordinates":[0,0]}')).toThrow("沒有面");
});
it("跨地號分配加總等於設施面積，並回報範圍外面積與宗地重疊", () => {
  const c = sample();
  const r = allocate(c);
  expect(r.rows[0].parts.map(p => [p.parcel, Math.round(p.area)])).toEqual([["s1", 20], ["s2", 20]]);
  expect(r.rows[0].outside).toBeCloseTo(0, 6);
  expect(r.overlaps).toEqual([]);
  c.shapes[2] = make("s3", "applied", box(15, 0, 10, 10));
  expect(allocate(c).rows[0].outside).toBeCloseTo(50, 6);
  c.shapes[1] = make("s2", "parcel", box(9, 0, 10, 10));
  expect(allocate(c).overlaps[0]).toMatchObject({ a: "s1", b: "s2" });
});
it("無法轉換的圖形列出原因，不納入量測", () => {
  const c = sample();
  c.shapes.push(make("s4", "applied", "121,24\n121.001,24\n121.001,24.001", "wgs84"));
  expect(shapeOf(c.shapes[3], c.zone as Zone).error).toContain("本地平面");
  expect(allocate(c).rows.map(r => r.id)).toEqual(["s3"]);
});
it("帶入占地試算時保留登記值，圖測另存，分配可平衡", () => {
  const c = sample();
  c.shapes[0].registered = "99";
  const next = toAreaCase(c);
  expect(next.parcels.map(p => [p.registered, p.measured, p.included, p.note])).toEqual([["99", "100", "", "圖形：s1"], ["", "100", "", "圖形：s2"]]);
  expect(next.facilities[0]).toMatchObject({ name: "s3", kind: "applied", area: "40", measured: "40", allocations: [{ parcel: "p1", area: "20" }, { parcel: "p2", area: "20" }] });
  expect(checkArea(next).issues.filter(i => i.path.startsWith("facilities"))).toEqual([]);
});
it("以地段地號搜尋取名的土地，帶入時一併填好地籍", () => {
  const land = { county: "臺中市", town: "虛構區", section: "測試段", parent: "342", child: "1" };
  const next = toAreaCase({ ...sample() }, new Map([["s1", land]]));
  expect(next.parcels[0]).toMatchObject(land);
  expect(next.parcels[1].county).toBe("");
});
it("分配經四捨五入後仍平衡，超出宗地時保留差額供查核", () => {
  const c = sample();
  c.shapes[2] = make("s3", "applied", "9.003,1\n11.007,1\n11.007,2.337\n9.003,2.337");
  expect(checkArea(toAreaCase(c)).issues.filter(i => i.path.startsWith("facilities"))).toEqual([]);
  c.shapes[2] = make("s3", "applied", box(15, 0, 10, 10));
  expect(checkArea(toAreaCase(c)).issues.some(i => i.path === "facilities.f1.allocations" && i.message.includes("少 50"))).toBe(true);
});
it("匯出再匯入一致，格式不符時拒絕", () => {
  const c = sample();
  expect(importOverlay(exportOverlay(c))).toEqual(c);
  const bad = (f: (d: any) => void) => { const d = JSON.parse(exportOverlay(c)); f(d); return () => importOverlay(JSON.stringify(d)); };
  expect(bad(d => { d.format = "agri-area-check"; })).toThrow("格式");
  expect(bad(d => { d.version = 9; })).toThrow("版本");
  expect(bad(d => { d.case.shapes[0].crs = "?"; })).toThrow("crs");
  expect(bad(d => { d.case.shapes[0].coords = [[[["a", 1]]]]; })).toThrow("坐標");
  expect(bad(d => { d.case.shapes[1].id = "s1"; })).toThrow("編號");
  expect(bad(d => { d.case.zone = "120"; })).toThrow("zone");
});
it("線段量長度，至少兩點", () => {
  expect(lengthOf(parseLine("0,0\n3,4\n3,10"))).toBe(11);
  expect(() => parseLine("0,0")).toThrow("2 個");
  expect(() => parseLine("0,0\n0,0")).toThrow("2 個");
});
it("線段隨案件匯出入，舊版檔案補上空清單", () => {
  const c = sample();
  c.lines = [{ ...newLine([], "local", parseLine("0,0\n3,4")), name: "退縮" }];
  expect(importOverlay(exportOverlay(c))).toEqual(c);
  const old = JSON.parse(exportOverlay(sample()));
  old.version = 1; delete old.case.lines;
  expect(importOverlay(JSON.stringify(old))).toEqual(sample());
  const bad = JSON.parse(exportOverlay(c)); bad.case.lines[0].points = [[0, 0]];
  expect(() => importOverlay(JSON.stringify(bad))).toThrow("2 個");
});
it("清除本站紀錄時清除套繪暫存", () => {
  setOverlayCase(sample()); setAreaCase(toAreaCase(sample())); clearApp();
  expect(overlayCase()).toEqual(emptyOverlay());
  expect(areaCase().facilities).toEqual([]);
});
