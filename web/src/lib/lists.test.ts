import { expect, it } from "vitest";
import procedure from "../../../data/laws/A0030055.json";
import statute from "./fixtures/D0060008.txt?raw";
import relief from "./fixtures/M0090019.txt?raw";
import clearance from "./fixtures/lease-clearance.txt?raw";
import city from "./fixtures/GL001108.txt?raw";
import { censusTotals, CENSUS, checkCensus, loadBase } from "./census";
import { checkPlan, ENV, PLAN, planTotals } from "./cropplan";
import { addWorkdays, monthsEnd } from "./days";
import { checkLeases, compensation, decide, LEASE, LEASE_PROOFS, leaseLetters, leaseWindow, rentCap } from "./lease";
import { blankRow, emptyList, headOf, openList, packList, readList, type Cell, type Spec } from "./listcase";

const flat = (s: string) => s.replace(/\s/g, "");
const row = (spec: Spec, p: Cell, id = "r1"): Cell => ({ ...blankRow(spec, []), ...p, id });
const lease = (p: Cell) => row(LEASE, { no: "外1", section: "測試段", landNo: "1", end: "2026-12-31", natural: "是", ...p });

it("引用文字與官方原文相同", () => {
  const src: Record<string, string> = { D0060008: statute, "lease-clearance": clearance, GL001108: city };
  for (const [f, proof] of LEASE_PROOFS) expect(flat(src[f]), proof).toContain(flat(proof));
  for (const proof of ["翌日起十個工作日內填具申請表", "翌日起三十日內完成勘查", "抽樣勘查百分之二十以上之申請案件", "每筆土地申請面積不足零點零一公頃", "相毗鄰土地得合併計算", "申報項目損失率未達百分之二十", "具有種植或養殖客觀證明文件者，得免勘查"]) expect(flat(relief)).toContain(proof);
  expect(procedure.articles.find(a => a.key === "48")!.text).toContain("期間之末日為星期六者，以其次星期一上午為期間末日");
});
it("期限：115 年底期滿受理至 2 月 15 日，工作日與滿月計算正確", () => {
  expect(leaseWindow("2026-12-31")).toEqual({ from: "2027-01-01", raw: "2027-02-14", to: "2027-02-15" });
  expect(addWorkdays("2026-10-02", 10)).toBe("2026-10-16");
  expect(monthsEnd("2027-01-04", 4)).toBe("2027-05-03"); expect(monthsEnd("2027-10-31", 4)).toBe("2028-02-29"); expect(leaseWindow("x")).toBeNull();
});
it("租約期滿依清理要點第 4 至 8 點判斷", () => {
  const T = "2027-01-20", both = { lApply: "收回自耕", tApply: "續訂租約", farming: "是", self: "是", income: "否", livelihood: "否" };
  const say = (p: Cell, day = T) => { const d = decide(lease(p), day); return [d.result, d.cite]; };
  expect(say({ ...both, self: "否" })).toEqual(["准承租人續訂租約", "清理要點第4點第1款"]);
  expect(say({ ...both, income: "是", expand: "否" })[0]).toBe("准承租人續訂租約");
  expect(say({ ...both, livelihood: "是" })).toEqual(["依申請由耕地租佃委員會調處", "清理要點第4點第2款"]);
  expect(say({ ...both, income: "是", expand: "是" })[1]).toBe("清理要點第4點第3款");
  expect(say({ ...both, income: "是", expand: "是", livelihood: "是" })[0]).toBe("准承租人續訂租約");
  expect(say(both)).toEqual(["准出租人收回自耕", "清理要點第4點第4款"]);
  expect(say({ lApply: "未申請", tApply: "續訂租約", farming: "是" })[1]).toBe("清理要點第5點");
  expect(say({ lApply: "收回自耕", tApply: "未申請", self: "是" })[1]).toBe("清理要點第6點第1款");
  expect(say({ lApply: "收回自耕", tApply: "未申請", self: "否" })[1]).toBe("清理要點第6點第2款");
  expect(say({ lApply: "收回自耕", tApply: "續訂租約", farming: "是", natural: "否" })[0]).toContain("不得收回自耕");
  expect(say({ lApply: "未申請", tApply: "未申請" }, "2027-02-16")[0]).toBe("逕為辦理租約註銷登記");
});
it("事實不足、期間未到或未滿時不下結論", () => {
  const t = (p: Cell, day: string) => decide(lease(p), day).tone;
  expect(t({}, "2027-01-20")).toBe("wait"); expect(t({}, "2027-02-16")).toBe("wait"); expect(t({}, "2026-12-31")).toBe("wait");
  expect(t({ lApply: "未申請", tApply: "未申請" }, "2027-02-15")).toBe("wait");
  expect(decide(lease({ lApply: "收回自耕", tApply: "續訂租約" }), "2027-01-20").todo).toHaveLength(4);
  expect(t({ tApply: "續訂租約", farming: "否" }, "2027-01-20")).toBe("wait");
  expect(decide(lease({ lApply: "未申請", tApply: "未申請" }), "2027-02-16", "2027-02-20").tone).toBe("wait");
});
it("租約公文、地租與補償", () => {
  const c = { ...emptyList(LEASE), rows: [] }, l = leaseLetters(c, lease({ lApply: "未申請", tApply: "續訂租約", farming: "是" }), "2027-01-20");
  expect(l.map(x => x[0])).toEqual(["通知他方表示意見", "審查結果簽稿"]); expect(l[1][1]).toContain("「耕地三七五租約清理要點」第5點規定，擬准續訂租約");
  expect(leaseLetters(c, lease({}), "2027-01-20")[0][1]).toContain("116年1月1日起至116年2月15日止");
  expect(rentCap("10000")).toEqual({ cap: 3750, free: false }); expect(rentCap("10000", "29")!.free).toBe(true); expect(rentCap("10000", "30")!.free).toBe(false);
  expect(compensation("3000000", "300000", "", "50000")).toEqual({ third: 900000, total: 950000 }); expect(compensation("100", "200", "", "")).toBeNull();
  expect(checkLeases({ ...c, rows: [lease({}), { ...lease({ no: "外2" }), id: "r2" }] }, "2027-01-20").get("r1")!.join()).toContain("同地號有 2 筆租約");
});
it("清冊匯入：民國日期、母子號、單位換算、姓名不匯入、合計略過", () => {
  const m = readList(LEASE, [["115 年底租約期滿清冊"], ["租約字號", "出租人姓名", "地段", "母號", "子號", "承租面積(平方公尺)", "租期屆滿日", "承租人申請"], ["外字1號", "某甲", "測試段", "12", "3", "1234.5", "115/12/31", "申請續租"], ["合計", "", "", "", "", "1234.5"]], []);
  expect(m.rows[0]).toMatchObject({ no: "外字1號", landNo: "12-3", area: "0.12345", end: "2026-12-31", tApply: "續訂租約" }); expect(m.skipped).toBe(1); expect(m.ignored).toEqual(["出租人姓名"]);
  expect(() => readList(LEASE, [["地段", "地號", "租期屆滿日", "面積"], ["a", "1", "", "1"]], [])).toThrow("面積單位");
  for (const s of [LEASE, PLAN, CENSUS]) { const c = { ...emptyList(s), rows: [blankRow(s, [])] }; expect(openList(s, packList(s, c))).toEqual(c); expect(readList(s, [headOf(s), s.cols.map(() => "1")], [], "ha").ignored).toEqual([]); }
});
it("同時有編號與租約字號時，採用欄名完全相同的那一欄", () => {
  const m = readList(LEASE, [["編號", "租約字號", "段別", "地號", "租期迄日"], ["1", "外字1號", "測試段", "1", "1151231"]], []);
  expect(m.rows[0]).toMatchObject({ no: "外字1號", end: "2026-12-31" }); expect(m.ignored).toEqual(["編號"]);
  expect(readList(LEASE, [["編號", "段別", "地號", "租期迄日"], ["1", "測試段", "1", "1151231"]], []).rows[0].no).toBe("1");
});
it("受理前已填申請情形者先顯示判斷，並註明起始日", () => {
  const d = decide(lease({ lApply: "未申請", tApply: "續訂租約", farming: "是" }), "2026-12-31");
  expect(d.result).toBe("准續訂租約"); expect(d.todo[0]).toContain("116年1月1日起受理");
});
it("轉作申報：四個月、跨年度、次數、重疊、契作主體", () => {
  const p = (x: Cell, id = "r1") => row(PLAN, { applicant: "A", section: "測試段", landNo: "1", farm: "0.5", area: "0.5", kind: "轉（契）作", crop: "硬質玉米", party: "虛構農會", from: "2027-02-01", to: "2027-06-01", ...x }, id);
  const run = (rows: Cell[], s: Cell = {}) => { const e = emptyList(PLAN); return checkPlan({ ...e, settings: { ...e.settings, parties: "虛構農會", ...s }, rows }); };
  expect(run([p({ to: "2027-05-31" })]).size).toBe(0);
  expect(run([p({ to: "2027-05-30" })]).get("r1")).toEqual(["耕作期間未滿連續 4 個月"]);
  expect(run([p({ kind: ENV, crop: "田菁", from: "2027-09-16", to: "2028-01-31" })]).get("r1")).toEqual(["生產環境維護不得跨年度"]);
  expect(run([p({ from: "2027-09-16", to: "2028-04-15" })]).size).toBe(0);
  expect(run([p({ party: "其他" })]).get("r1")).toEqual(["契作主體不在登錄名單"]);
  expect(run([p({}), p({ kind: ENV, crop: "田菁" }, "r2")]).get("r1")!.join()).toMatch(/重疊.*超過可耕面積/);
  expect(run([p({}), p({ landNo: "0001-0000", applicant: "B", from: "2027-07-01", to: "2027-11-30" }, "r2")]).get("r2")).toEqual(["同地號有不同人申報"]);
  expect(planTotals([p({}), p({}, "r2")])[0]).toMatchObject({ count: 2, area: 1 });
});
it("農情：加權平均、變動複查、與官方上年比較", async () => {
  const r = (x: Cell, id: string) => row(CENSUS, { village: "甲里", season: "一期作", crop: "南瓜", ...x }, id), e = emptyList(CENSUS);
  const rows = [r({ planted: "10", harvested: "10", yield: "12000", last: "7" }, "r1"), r({ village: "乙里", planted: "2", harvested: "3", yield: "6000", last: "2" }, "r2")];
  const i = checkCensus({ ...e, rows }); expect(i.get("r1")!.join()).toContain("增加 42.9%"); expect(i.get("r2")).toEqual(["收穫面積大於種植面積"]);
  const base = await loadBase("臺中市外埔區", () => {}, async () => [{ 年度: "114", 期作: "一期作", 縣市: "台中市", 鄉鎮: "外埔區", 作物: "南瓜", "種植面積/栽培量": 24, 每單位收穫量: 12800, 收量單位: "公斤" }]);
  expect(base).toMatchObject({ year: "114", rows: [{ planted: 24 }] });
  expect(censusTotals(rows, base.rows)[0]).toMatchObject({ planted: 12, villages: 2, diff: -50, output: 138000 }); expect(censusTotals(rows)[0].avg).toBeCloseTo(10615.38, 2);
});
