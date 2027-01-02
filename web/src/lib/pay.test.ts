import { expect, it } from "vitest";
import { checkPlan, classOf, payOf, PLAN, RATES } from "./cropplan";
import { householdBalance } from "./lease";
import { blankRow, emptyList, openList, packList, type Cell } from "./listcase";

const c = emptyList(PLAN), row = (x: Cell): Cell => ({ ...blankRow(PLAN, []), id: "r1", kind: "轉（契）作", crop: "硬質玉米", area: "0.5", real: "0.5", pass: "是", pro: "否", bonus: "否", party: "虛構農會", from: "2027-02-15", ...x });
it("116 年獎勵依核定面積試算，未勘查、類別不明或有待查事項時不算", () => {
  expect(payOf(c, row({}), [])).toEqual({ amount: 35000, note: "硬質玉米、非基改大豆 70,000 元／公頃" });
  expect(payOf(c, row({ pro: "是" }), []).amount).toBe(40000); expect(payOf(c, row({ bonus: "是", from: "2027-07-10" }), []).amount).toBe(42500);
  expect(payOf(c, row({ kind: "生產環境維護", crop: "", class: "翻耕、蓄水", pro: "", bonus: "" }), []).amount).toBe(22000);
  expect(payOf(c, row({ pro: "" }), []).amount).toBeNull(); expect(payOf(c, row({ pass: "" }), []).amount).toBeNull(); expect(payOf(c, row({}), ["x"]).amount).toBeNull(); expect(payOf(c, row({ real: "" }), []).amount).toBeNull();
  expect(payOf(c, row({ crop: "花生" }), []).note).toContain("獎勵類別"); expect(payOf(c, row({ kind: "繳售公糧" }), []).amount).toBeNull();
  expect(payOf({ ...c, settings: { ...c.settings, year: "117" } }, row({}), []).note).toContain("116 年");
  expect(payOf(c, row({ class: "綠肥、景觀" }), []).note).toContain("不符");
});
it("加碼未填、一期作加碼、契作作物沒有主體時不算", () => {
  expect(payOf(c, row({ bonus: "" }), []).note).toContain("加碼"); expect(payOf(c, row({ bonus: "是" }), []).amount).toBeNull(); expect(payOf(c, row({ bonus: "是", from: "" }), []).amount).toBeNull();
  for (const crop of ["牧草", "青割玉米", "小麥"]) { expect(payOf(c, row({ crop, party: "" }), []).note).toContain("契作主體"); expect(payOf(c, row({ crop, party: "虛構農會" }), []).amount).toBeGreaterThan(0); }
  expect(checkPlan({ ...c, rows: [row({ crop: "牧草", party: "" })] }).get("r1")!.join()).toContain("須有契作主體");
});
it("契作類別一律核對登錄名單，不受舊案件檔的作物設定影響", () => {
  const old = (x: Cell, parties = "") => { const l = { ...c, settings: { ...c.settings, contract: "硬質玉米、非基改大豆、洋蔥、青花菜", parties }, rows: [row({ section: "測試段", landNo: "0012", area: "0.5", to: "2027-06-30", party: "虛構農會", ...x })] }, bad = checkPlan(l).get("r1") || []; return { bad: bad.join(), pay: payOf(l, l.rows[0], bad).amount }; };
  for (const x of <Cell[]>[{ crop: "牧草" }, { crop: "小麥" }, { crop: "薏苡", class: "契作戰略作物" }]) { expect(old(x).bad).toContain("登錄名單"); expect(old(x).pay).toBeNull(); expect(old(x, "其他農會").pay).toBeNull(); expect(old(x, "虛構農會").pay).toBeGreaterThan(0); }
});
it("可自動辨識的契作作物，不論寫法都要有已登錄主體", () => {
  const rows = ["硬質玉米", "飼料用硬質玉米", "非基改大豆", "非基改黃豆", "非基改黑豆", "小麥", "蕎麥", "高粱", "牧草", "青割玉米"].map((crop, i) => row({ id: "r" + (i + 1), section: "測試段", landNo: "00" + (i + 10), area: "0.5", to: "2027-06-30", crop }));
  for (const contract of [c.settings.contract, ""]) for (const party of ["", "虛構農會"]) { const l = { ...c, settings: { ...c.settings, contract }, rows: rows.map((r): Cell => ({ ...r, party })) }, bad = checkPlan(l); for (const r of l.rows) { expect(bad.get(r.id)?.join(), r.crop).toContain("契作主體"); expect(payOf(l, r, bad.get(r.id) || []).amount, r.crop).toBeNull(); } }
});
it("請確認的提醒查明後可試算，錯誤仍不行", () => {
  const ask = "這筆地有三七五租約，請確認申報人是實際耕作人";
  expect(payOf(c, row({}), [ask]).note).toContain("已查明"); expect(payOf(c, row({ checked: "是" }), [ask]).amount).toBe(35000); expect(payOf(c, row({ checked: "否" }), [ask]).amount).toBeNull(); expect(payOf(c, row({ checked: "是" }), [ask, "核定面積大於申報面積"]).amount).toBeNull();
});
it("只自動辨識公告明列的作物，其餘請承辦人選", () => {
  expect(classOf(row({ crop: "非基改大豆" }))).toBe("硬質玉米、非基改大豆"); expect(classOf(row({ crop: "基改大豆" }))).toBe(""); expect(classOf(row({ crop: "青割玉米" }))).toBe("牧草、青割玉米"); expect(classOf(row({ crop: "蕎麥" }))).toBe("契作戰略作物"); expect(classOf(row({ crop: "南瓜" }))).toBe("");
  expect(RATES.map(r => r.name)).toHaveLength(6);
});
it("舊版轉作案件檔可以開啟", () => {
  const x = { ...c, rows: [blankRow(PLAN, [])] }, old = JSON.parse(packList(PLAN, x)); old.version = 1; for (const k of ["class", "pro", "bonus", "checked"]) delete old.case.rows[0][k];
  expect(openList(PLAN, JSON.stringify(old))).toEqual(x);
});
it("租約收支：收入減生活費用，欄位有誤時不算", () => {
  const v = { self: "300000", family: "0", leased: "0", people: "2", month: "16077", rent: "0", medical: "0", insurance: "20000", loss: "0" };
  expect(householdBalance(v)).toEqual({ income: 300000, living: 385848, spend: 405848, left: -105848, open: false });
  expect(householdBalance({ ...v, self: "" })).toBeNull(); expect(householdBalance({ ...v, family: "" })).toBeNull();
  expect(householdBalance({ ...v, self: "500000", rent: "" })!.open).toBe(true); expect(householdBalance({ ...v, rent: "" })!.open).toBe(false);
  expect(householdBalance({ ...v, self: "500000", leased: "50000" })!.left).toBe(44152); expect(householdBalance({ ...v, people: "" })).toBeNull(); expect(householdBalance({ ...v, people: "1.5" })).toBeNull(); expect(householdBalance({ ...v, self: "x" })).toBeNull();
});
