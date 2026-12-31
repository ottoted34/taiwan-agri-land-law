import { expect, it } from "vitest";
import { checkPlan, PLAN } from "./cropplan";
import { CENSUS, censusTotals } from "./census";
import { addDays, monthsEnd, validDate } from "./days";
import { checkRows, declaredTotals, emptyDisaster, mapRows, newRow, parseTable, sampleIds } from "./disaster";
import { advise, letterDocx, parcels } from "./gov";
import { authority } from "./taichung";
import { checkLeases, decide, LEASE, leaseLetters } from "./lease";
import { addRow, blankRow, emptyList, readList, type Cell } from "./listcase";
import { conflicts, drafts, emptyPermit, newMachine, type PermitCase } from "./permit";
import { emptyWork, openWork, packWork, workDrafts, type WorkCase } from "./worksheets";
import { strFromU8, unzipSync } from "fflate";

const claim = (x: Cell, id: string): Cell => ({ ...blankRow(PLAN, []), applicant: "A", section: "測試段", landNo: "1", farm: "1", area: "0.5", kind: "自行復耕", crop: "甘藷", from: "2027-01-10", to: "2027-05-31", ...x, id });
const run = (rows: Cell[]) => checkPlan({ ...emptyList(PLAN), rows });
it("轉作：完全相同的申報列為重複，即使面積沒有超過", () => {
  const i = run([claim({}, "r1"), claim({ landNo: "0001-0000" }, "r2")]); expect(i.get("r1")!.join()).toContain("重複申報"); expect(i.get("r2")!.join()).toContain("重複申報");
});
it("轉作：只加總同一時間存在的申報，不把先後兩期相加", () => {
  const rows = [claim({ to: "2027-12-31" }, "r1"), claim({ to: "2027-05-31" }, "r2"), claim({ from: "2027-06-01", to: "2027-10-31" }, "r3")];
  expect(JSON.stringify([...run(rows).values()])).not.toContain("超過可耕面積");
  expect(run([...rows.slice(0, 2), claim({ area: "0.1", crop: "花生" }, "r4")]).get("r1")!.join()).toContain("合計 1.1 公頃");
});
it("轉作：申報面積空白會提醒", () => { expect(run([claim({ area: "" }, "r1")]).get("r1")).toContain("申報面積未填"); });
it("CSV 引號內有定位字元時仍以逗號分欄", () => {
  expect(parseTable('地段,地號,備註\n測試段,1,"a\tb"')).toEqual([["地段", "地號", "備註"], ["測試段", "1", "a\tb"]]); expect(parseTable("標題\n地段\t地號")).toEqual([["標題"], ["地段", "地號"]]);
});
it("抽樣序號不是正整數時由第 1 筆起算", () => {
  const rows = Array.from({ length: 6 }, (_, i) => ({ ...newRow([]), id: "r" + (i + 1), landNo: String(i + 1) }));
  for (const n of [1.5, Infinity, NaN, -3, 0]) expect([...sampleIds(rows, n)]).toEqual([...sampleIds(rows, 1)]);
});
it("認得現行救助申請表的欄名，兩個面積欄無法分辨時說明改法", () => {
  const m = mapRows([["年度農業天然災害現金救助申請表"], ["地段", "小段", "地號", "本筆面積（公頃）", "作物別（設施）", "面積（公頃）", "受害率（％）"], ["測試段", "", "1", "0.2", "水稻", "0.1", "30"]], []);
  expect(m.rows[0]).toMatchObject({ landArea: "2000", crop: "水稻", declared: "1000", loss: "" }); expect(m.ignored).toEqual(["受害率"]);
  expect(() => readList(PLAN, [["地段", "地號", "項目別", "面積(公頃)", "面積(公頃)"], ["a", "1", "轉作", "1", "1"]], [])).toThrow("2 個「面積」欄");
});
it("多筆地號逐筆列現勘欄位", () => {
  expect(parcels("測試段 100-1、100-2 地號")).toEqual(["測試段 100-1 地號", "測試段 100-2 地號"]); expect(parcels("甲段 1 地號、乙段 2 地號")).toEqual(["甲段 1 地號", "乙段 2 地號"]); expect(parcels("測試段 5 地號")).toEqual(["測試段 5 地號"]); expect(parcels("")).toEqual([]);
  const w: WorkCase = { ...emptyWork("cert"), place: "測試段 100-1、100-2 地號" }; expect(workDrafts(w)[1][1]).toContain("測試段 100-2 地號：現況【待填】");
});
it("簽稿用公文語氣，不列 0 項，未判完會標明", () => {
  const c = emptyPermit(), memo = drafts(c).memo; expect(memo).not.toMatch(/ 0 項/); expect(memo).toContain("【尚有");
  const done: PermitCase = { ...c, entries: c.entries.map(e => ({ ...e, verdict: "ok" })) }; expect(drafts(done).memo).toContain("擬辦：擬同意容許使用"); expect(drafts(done).memo).not.toContain("【尚有");
  expect(advise({ none: 0, fix: 1, check: 0, fail: 0 }, "擬核發")).toContain("通知申請人補正"); expect(advise({ none: 2, fix: 0, check: 0, fail: 0 }, "擬核發")).toBe("【待填】"); expect(advise({ none: 0, fix: 0, check: 0, fail: 1 }, "擬核發")).toBe("【待填】");
});
it("農用證明帶入申請用途與申請日，舊案件檔可開啟", () => {
  const e = emptyWork("cert"), w: WorkCase = { ...e, purpose: "免徵贈與稅", received: "2026-12-01", entries: e.entries.map(x => x.id === "bar-4" ? { ...x, verdict: "fix", action: "請清除磚塊", evidence: "照片 3" } : x) }, d = workDrafts(w);
  expect(d[0][1]).toContain("（一）請清除磚塊（第5條第4款，見照片 3）。"); expect(d[0][1]).toContain("臺端115年12月1日申請書"); expect(d[2][1]).toContain("申請用途為免徵贈與稅");
  const old = JSON.parse(packWork(w)); old.version = 1; delete old.case.purpose; expect(openWork(JSON.stringify(old), "cert").purpose).toBe("");
});
it("核算結果和判定互相矛盾時提醒", () => {
  const c: PermitCase = { ...emptyPermit(), annexItem: "1-6", land: "1200", existing: "40", applied: "100", machines: [{ ...newMachine([]), name: "曳引機", length: "4.5", width: "2.1", permit: true }] };
  expect(conflicts(c).join()).toContain("超過附表換算上限"); expect(conflicts({ ...c, entries: c.entries.map(e => e.id === "annex" ? { ...e, verdict: "fix", action: "x" } : e) })).toEqual([]);
  expect(drafts(c).visit).toContain("曳引機：計畫 4.5×2.1 公尺，1 台"); expect(conflicts(emptyPermit())).toEqual([]);
});
it("租約：申請日檢查、公文語氣、整批通知書一份一頁", () => {
  const r: Cell = { ...blankRow(LEASE, []), id: "r1", no: "1", section: "測試段", landNo: "1", end: "2026-12-31", natural: "是", lApply: "收回自耕", tApply: "續訂租約", lDate: "2026-12-30", farming: "是", self: "否", income: "否", livelihood: "否" }, c = { ...emptyList(LEASE), rows: [r] };
  expect(checkLeases(c, "2027-01-20").get("r1")!.join()).toContain("出租人申請日不在受理期間");
  const memo = leaseLetters(c, r, "2027-01-20").slice(-1)[0][1]; expect(memo).toContain("承租人仍繼續耕作，出租人不能自任耕作"); expect(memo).not.toMatch(/：[是否]/);
  const xml = strFromU8(unzipSync(letterDocx(["主旨：甲。", "主旨：乙。"]))["word/document.xml"]); expect(xml.match(/w:type="page"/g)).toHaveLength(1);
  void emptyDisaster;
});
it("否定的申請情形不會被當成申請，語意不明者列為待核對", () => {
  const head = ["租約字號", "地段", "地號", "租期屆滿日", "出租人申請", "承租人申請"], one = (l: string, t: string) => { const m = readList(LEASE, [head, ["1", "a", "1", "115/12/31", l, t]], []); return [m.rows[0].lApply, m.rows[0].tApply, m.bad.length]; };
  expect(one("未申請收回自耕", "未申請續租")).toEqual(["未申請", "未申請", 0]); expect(one("不收回", "無意願續訂")).toEqual(["未申請", "未申請", 0]);
  expect(one("收回自耕", "申請續租")).toEqual(["收回自耕", "續訂租約", 0]); expect(one("", "放棄耕作權")).toEqual(["", "放棄耕作權", 0]); expect(one("尚未收回", "放棄續租")).toEqual(["", "", 1]);
});
it("不存在的日期不接受也不自動進位", () => {
  expect(validDate("2027-02-28")).toBe(true); expect(validDate("2027-02-30")).toBe(false); expect(monthsEnd("2027-02-30", 4)).toBe(""); expect(addDays("2026-13-01", 1)).toBe("");
  expect(run([claim({ from: "2027-02-30", to: "2027-07-01" }, "r1")]).get("r1")!.join()).toContain("耕作起日不是有效日期");
  expect(checkRows({ ...emptyDisaster(), rows: [{ ...newRow([]), id: "r1", section: "a", landNo: "1", applied: "2026-02-31" }] }).get("r1")!.join()).toContain("申請日期不是有效日期");
});
it("同地號 3,000 筆重疊申報仍能在數秒內檢查完", () => {
  const rows = Array.from({ length: 3000 }, (_, i) => claim({ applicant: "A" + i, from: `2027-01-${String(i % 28 + 1).padStart(2, "0")}` }, "r" + (i + 1))), t = Date.now();
  expect(run(rows).get("r1")!.join()).toContain("合計 1,500 公頃"); expect(Date.now() - t).toBeLessThan(3000);
});
it("農情：有收穫但缺單位收量時不顯示看似完整的總收量", () => {
  const r = (x: Cell, id: string): Cell => ({ ...blankRow(CENSUS, []), season: "一期作", crop: "南瓜", planted: "10", harvested: "10", ...x, id }), t = censusTotals([r({ village: "甲", yield: "1000" }, "r1"), r({ village: "乙" }, "r2")])[0];
  expect(t).toMatchObject({ output: null, missing: 1, avg: 1000 }); expect(censusTotals([r({ village: "甲", yield: "1000" }, "r1")])[0]).toMatchObject({ output: 10000, missing: 0 });
});
it("災害與租約清冊重複匯入會提醒", () => {
  const a = { ...newRow([]), section: "測試段", landNo: "1", applicant: "A", crop: "水稻", declared: "100", landArea: "1000" };
  expect(checkRows({ ...emptyDisaster(), rows: [{ ...a, id: "r1" }, { ...a, id: "r2", landNo: "0001" }] }).get("r2")!.join()).toContain("重複");
  expect([...checkRows({ ...emptyDisaster(), rows: [{ ...a, id: "r1", conflict: "r2" }, { ...a, id: "r2", conflict: "r1" }] }).values()].flat().join()).not.toContain("重複申報");
  const l: Cell = { ...blankRow(LEASE, []), no: "1", section: "測試段", landNo: "1", end: "2026-12-31" }; expect(checkLeases({ ...emptyList(LEASE), rows: [{ ...l, id: "r1" }, { ...l, id: "r2" }] }, "2027-01-20").get("r1")!.join()).toContain("重複匯入");
});
/** 有空白欄位時若仍給出確定結論，則不論空白補上什麼，結論都不得改變。 */
function* combos(keys: [string, string[]][]): Generator<Cell> { if (!keys.length) { yield {}; return; } const [[k, vs], ...rest] = keys; for (const more of combos(rest)) for (const v of vs) yield { [k]: v, ...more }; }
it("租約：窮舉所有填答組合，未填的事實可能改變結論時一律待查", () => {
  const yn = ["", "是", "否"], keys: [string, string[]][] = [["lApply", ["", "收回自耕", "未申請"]], ["tApply", ["", "續訂租約", "放棄耕作權", "未申請"]], ...["farming", "natural", "self", "income", "livelihood", "expand"].map((k): [string, string[]] => [k, yn])];
  const base = { ...blankRow(LEASE, []), id: "r1", no: "1", section: "a", landNo: "1", end: "2026-12-31" }, bad: string[] = [];
  for (const day of ["2027-01-20", "2027-02-20"]) { const memo = new Map<string, ReturnType<typeof decide>>(), at = (c: Cell) => { const k = keys.map(([n]) => c[n]).join(); let d = memo.get(k); if (!d) memo.set(k, d = decide({ ...base, ...c }, day)); return d; };
    for (const c of combos(keys)) { const d = at(c); if (d.tone === "wait") continue; for (const [k, vs] of keys) if (!c[k]) for (const v of vs) if (v && at({ ...c, [k]: v }).result !== d.result) bad.push(`${day} ${JSON.stringify(c)} ${k}=${v}`); } }
  expect(bad.slice(0, 3)).toEqual([]);
});
it("核定權限：窮舉組合，未填的欄位可能改變結論時不下結論", () => {
  const keys: [string, string[]][] = [["annexItem", ["", "1-5", "1-13", "2-2", "4-3", "5-1"]], ["special", ["", "yes", "no"]], ["applied", ["", "45", "331", "500"]], ["existing", ["", "0", "390"]], ["kind", ["new", "change"]]], bad: string[] = [];
  const at = (c: Cell) => authority({ ...emptyPermit(), county: "臺中市", ...c } as PermitCase)!;
  for (const c of combos(keys)) { const d = at(c); if (!d.who) continue; for (const [k, vs] of keys) if (!c[k]) for (const v of vs) if (v && at({ ...c, [k]: v }).who !== d.who) bad.push(`${JSON.stringify(c)} ${k}=${v}`); }
  expect(bad.slice(0, 3)).toEqual([]);
});
it("容許：權限未定或核算矛盾時不預擬同意，標不適用可解除 40% 提醒", () => {
  const all = (p: Partial<PermitCase>): PermitCase => { const e = emptyPermit(); return { ...e, county: "臺中市", annexItem: "1-13", land: "3000", applied: "20", existing: "0", ...p, entries: e.entries.map(x => ({ ...x, verdict: "ok" })) }; };
  expect(drafts(all({})).memo).toContain("擬辦：【待填】"); expect(drafts(all({ special: "no" })).memo).toContain("擬同意容許使用"); expect(drafts(all({ special: "yes" })).memo).toContain("擬檢送市府核定"); expect(drafts(all({ special: "no", applied: "100" })).memo).toContain("擬辦：【待填】");
  const c = all({ annexItem: "1-1", special: "no", land: "500", applied: "300" }); expect(conflicts(c).join()).toContain("40%"); expect(conflicts({ ...c, entries: c.entries.map(e => e.id === "total" ? { ...e, verdict: "na" } : e) })).toEqual([]);
});
it("災害衝突版本只計一次，清單達上限不能再加", () => {
  const a = { ...newRow([]), village: "甲里", crop: "水稻", declared: "6000" }; expect(declaredTotals([{ ...a, id: "r1", conflict: "r2" }, { ...a, id: "r2", conflict: "r1", declared: "5000" }, { ...a, id: "r3" }]).get("甲里|水稻")).toBe(12_000_000_000n);
  const rows = Array.from({ length: 3000 }, (_, i) => ({ ...blankRow(LEASE, []), id: "r" + (i + 1) })); expect(() => addRow(LEASE, rows)).toThrow("3,000"); expect(addRow(LEASE, rows.slice(1))).toHaveLength(3000);
});
