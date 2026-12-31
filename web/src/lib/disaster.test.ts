import { expect, it } from "vitest";
import { amountOf, checkRows, emptyDisaster, exportDisaster, groupRows, importDisaster, mapRows, merge, newRow, parseTable, totals, type DisasterCase, type Row }  from "./disaster";
import { rejectLetter, rejectReasons, reliefDates, sampleIds } from "./disaster";

const row = (id: string, o: Partial<Row> = {}): Row => ({ ...newRow([]), id, applicant: id, village: "虛構里", section: "測試段", landNo: "0012", landArea: "1000", crop: "水稻", found: "水稻", declared: "500", planted: "500", damaged: "400", loss: "30", photos: "2", visited: "2026-10-05", ...o });
const event = (o = {}): DisasterCase => ({ ...emptyDisaster(), name: "虛構颱風", deadline: "2026-10-20", standards: [{ crop: "水稻", amount: "18000", minLoss: "20" }], verified: true, source: "虛構公告", verifiedOn: "2026-10-01", ...o });

it("驗收：兩人共報 1,100 ㎡、土地 1,000 ㎡，提示差額 100 ㎡並保留兩筆", () => {
  const c = event({ rows: [row("r1", { declared: "600" }), row("r2", { declared: "500", landNo: "12" })] });
  const issues = checkRows(c);
  for (const id of ["r1", "r2"]) {
    expect(issues.get(id)!.some(m => m.includes("差額 100 平方公尺"))).toBe(true);
    expect(issues.get(id)!.some(m => m.includes("多人申報"))).toBe(true);
  }
  expect(c.rows).toHaveLength(2);
});
it("同人同地分報不同作物不列為多人申報，仍核對合計", () => {
  const issues = checkRows(event({ rows: [row("r1", { applicant: "A" }), row("r2", { applicant: "A", crop: "玉米", found: "玉米" })] }));
  expect(issues.get("r1") || []).toEqual([]);
});
it("作物不一致、缺照、逾期、面積矛盾、同地號登記面積不一均列待查", () => {
  const c = event({ rows: [row("r1", { found: "玉米", photos: "", applied: "2026-10-21", planted: "300" }), row("r2", { landArea: "900", declared: "1" })] });
  const m = checkRows(c).get("r1")!.join("；");
  for (const word of ["作物不一致", "缺照片", "逾申請期限", "受災面積大於種植面積", "土地面積不一致"]) expect(m).toContain(word);
});
it("標準未核實時停算，未達損害程度或無標準時不算", () => {
  const c = event();
  expect(amountOf(c, row("r1"))).toEqual({ amount: 720, note: "" });
  expect(amountOf({ ...c, verified: false }, row("r1"))).toEqual({ amount: null, note: "救助標準未核實，停算" });
  expect(amountOf({ ...c, source: "" }, row("r1")).amount).toBeNull();
  expect(amountOf(c, row("r1", { loss: "19.9" }))).toEqual({ amount: 0, note: "未達損害程度 20%" });
  expect(amountOf(c, row("r1", { found: "玉米" })).note).toContain("無對應標準");
  expect(amountOf(c, row("r1", { found: "" })).note).toContain("尚未勘查");
});
it("貼上表格可辨識欄名，缺必要欄位時指出，地號前導零保留", () => {
  const t = parseTable("申請代號\t村里\t地段\t地號\t土地面積\t申報作物\t申報面積\nA1\t虛構里\t測試段\t0012-0001\t1,000\t水稻\t600\n\n");
  const r = mapRows(t, [], "m2");
  expect(r.rows).toHaveLength(1);
  expect(r.rows[0]).toMatchObject({ applicant: "A1", landNo: "0012-0001", landArea: "1000", crop: "水稻", declared: "600", found: "" });
  expect(() => mapRows(parseTable("村里,地段\nx,y"), [], "m2")).toThrow("地號");
  expect(parseTable('a,"b,""c"""\n1,2')).toEqual([["a", 'b,"c"'], ["1", "2"]]);
  expect(mapRows(parseTable("申請代號\t地段\t地號\t申報作物\t申報面積\t電話\nA\t測試段\t1\t水稻\t1\t2"), [], "m2").ignored).toEqual(["電話"]);
});
it("公所常見清冊：標題列、公頃、母子號分欄、民國日期與合計列", () => {
  const t = [["虛構區公所申報清冊"], ["編號", "姓名", "里別", "地段", "小段", "母號", "子號", "土地面積(公頃)", "作物種類", "申報面積(公頃)", "申請日期"],
    ["1", "王虛構", "虛構里", "測試段", "一小段", "12", "0", "0.1", "水稻", "0.06", "115.10.05"], ["2", "李虛構", "虛構里", "測試段", "", "12", "3", "0.1", "水稻", "0.0512", "1151006"], ["合計", "", "", "", "", "", "", "0.2", "", "0.11", ""]];
  const r = mapRows(t, []);
  expect(r.rows.map(x => [x.section, x.landNo, x.landArea, x.declared, x.applied])).toEqual([["測試段一小段", "12", "1000", "600", "2026-10-05"], ["測試段", "12-3", "1000", "512", "2026-10-06"]]);
  expect(r).toMatchObject({ ignored: ["姓名"], skipped: 1, unit: "公頃" });
  expect(JSON.stringify(r.rows)).not.toContain("王虛構");
});
it("面積單位不猜測：表頭上方的單位可用，未標示時須選擇，不支援或混用時拒絕", () => {
  const h = ["地段", "地號", "作物", "申報面積"], row = ["測試段", "1", "水稻", "0.5"];
  expect(mapRows([["", "單位：公頃"], h, row], []).rows[0].declared).toBe("5000");
  expect(() => mapRows([h, row], [])).toThrow("單位");
  expect(mapRows([h, row], [], "ha").rows[0].declared).toBe("5000");
  expect(() => mapRows([["地段", "地號", "作物", "申報面積(甲)"], row], [])).toThrow("甲");
  expect(mapRows([["地段", "地號", "作物", "申報面積(公頃)", "土地面積(㎡)"], [...row, "900"]], []).rows[0]).toMatchObject({ declared: "5000", landArea: "900" });
});
it("分組依村里與地段，統計依作物", () => {
  const c = event({ rows: [row("r1"), row("r2", { section: "他段" }), row("r3", { found: "玉米", crop: "玉米", landNo: "3" })] });
  expect(groupRows(c.rows).map(g => [g.village, g.section, g.rows.length])).toEqual([["虛構里", "他段", 1], ["虛構里", "測試段", 2]]);
  expect(totals(c)).toMatchObject([{ crop: "水稻", count: 2, damaged: 800, amount: 1440 }, { crop: "玉米", count: 1, damaged: 400, amount: null }]);
});
it("合併時相同者略過、新資料加入，內容不同則保留兩個版本", () => {
  const mine = event({ rows: [row("r1"), row("r2")] });
  const other = event({ rows: [row("r1"), row("r2", { damaged: "450" }), row("r3")] });
  const r = merge(mine, other);
  expect(r).toMatchObject({ added: 1, same: 1, conflicts: 1 });
  expect(r.next.rows).toHaveLength(4);
  const both = r.next.rows.filter(x => x.conflict);
  expect(both.map(x => x.damaged).sort()).toEqual(["400", "450"]);
  expect(new Set(r.next.rows.map(x => x.id)).size).toBe(4);
  expect(checkRows(r.next).get(both[0].id)!.join()).toContain("版本衝突");
  expect(merge(r.next, other)).toMatchObject({ added: 0, conflicts: 0 });
  // 同一案件的兩個版本只算一筆，面積待確認
  expect(totals(r.next)[0]).toMatchObject({ count: 3, damaged: 800, pending: 1, amount: null });
  expect(() => merge(mine, { ...other, name: "別的災害" })).toThrow("不同災害");
});
it("匯出再匯入一致", () => { const c = event({ rows: [row("r1")] }); expect(importDisaster(exportDisaster(c))).toEqual(c); });
it("救助期限、抽樣與不符通知", () => {
  expect(reliefDates("2026-10-02")).toEqual({ apply: "2026-10-16", survey: "2026-11-01" }); expect(reliefDates("")).toBeNull();
  const rows = Array.from({ length: 11 }, (_, i) => ({ ...newRow([]), id: "r" + (i + 1), section: "測試段", landNo: String(i + 1) }));
  expect(sampleIds(rows).size).toBe(3); expect([...sampleIds(rows, 2)]).toEqual([...sampleIds(rows, 2)]); expect(sampleIds(rows, 99).size).toBe(3);
  const r = { ...rows[0], crop: "水稻", found: "玉米", visited: "2026-10-08", loss: "15", declared: "99" };
  expect(rejectReasons(r)).toHaveLength(2); expect(rejectReasons({ ...r, found: "水稻", loss: "20" })).toEqual([]);
  expect(rejectLetter({ ...emptyDisaster(), name: "虛構颱風" }, r)).toContain("（二）現勘損失率15%，未達百分之二十（第12條之1第1項第3款）。");
  expect(checkRows({ ...emptyDisaster(), rows: [r] }).get("r1")!.join()).toContain("不足 0.01 公頃");
  const old = JSON.parse(exportDisaster(emptyDisaster())); old.version = 1; delete old.case.announced; expect(importDisaster(JSON.stringify(old)).announced).toBe("");
});
it("第一列是標題而沒有定位字元時，仍依定位字元分欄", () => {
  expect(parseTable("115 年清冊\n地段\t地號\n測試段\t1")).toEqual([["115 年清冊"], ["地段", "地號"], ["測試段", "1"]]);
  expect(parseTable("清冊\na,b")).toEqual([["清冊"], ["a", "b"]]);
});
