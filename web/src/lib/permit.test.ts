import { expect, it } from "vitest";
import annexes from "../../../config/facilities/annexes.json";
import law from "../../../data/laws/M0020022.json";
import { areaFacts, badNumbers, savePermit as save, compare, drafts, emptyPermit, entryIssues, ITEMS, itemsFor, loadPermit, machineArea, materialLimit, materialNeed, newMachine, newMaterial, REVIEWED, savePermit, saveVersion, passRest, summary, type PermitCase } from "./permit";

const text = (key: string) => law.articles.find(a => a.key === key)!.text;
const set = (c: PermitCase, id: string, e: object): PermitCase => ({ ...c, entries: c.entries.map(x => x.id === id ? { ...x, ...e } : x) });

it("檢核項目的依據條號存在，且以查核過的條文版本為準", () => {
  expect(law.modified_date).toBe(REVIEWED);
  for (const i of ITEMS) for (const k of i.articles) expect(law.articles.some(a => a.key === k), i.id + k).toBe(true);
});
it("經營計畫十項與第 12 條逐字相同，檢附文件六款齊備", () => {
  const ten = [...text("12").matchAll(/^[一二三四五六七八九十]+、(.+)。$/gm)].map(m => m[1]);
  expect(ITEMS.filter(i => i.group === "plan").map(i => i.name)).toEqual(ten);
  expect(ITEMS.filter(i => i.group === "docs")).toHaveLength(6);
});
it("附表引用文字與官方附表一致", () => {
  const rule = (n: string) => annexes.annexes[0].items.find(i => i.name.startsWith(n))!.rule;
  expect(rule("農業資材室")).toContain("每○．一公頃得興建樓地板二十平方公尺，樓地板最大興建面積以二百平方公尺為限");
  expect(rule("農機具室")).toContain("垂直投影面積二．五倍");
});
it("非農作產銷設施不套用第 12 條十項", () => {
  expect(itemsFor(1).some(i => i.group === "plan")).toBe(true);
  expect(itemsFor(5).some(i => i.group === "plan")).toBe(false);
});
it("判定不符須有證據、日期、當事人說明與理由，補正須有應補事項", () => {
  const e = { id: "fact", verdict: "fail" as const, evidence: "", date: "", statement: "", reason: "", action: "" };
  expect(entryIssues(e)).toEqual(["證據", "證據日期", "當事人說明或通知情形", "理由"]);
  expect(entryIssues({ ...e, evidence: "a", date: "2026-01-01", statement: "b", reason: "c" })).toEqual([]);
  expect(entryIssues({ ...e, verdict: "fix" })).toEqual(["應補正事項"]);
  expect(entryIssues({ ...e, verdict: "check" })).toEqual(["待查事項"]);
  expect(entryIssues({ ...e, verdict: "ok" })).toEqual([]);
});
it("資材室上限依附表文字換算，未達 0.1 公頃不得興建，上限 200", () => {
  expect(materialLimit("3000")).toEqual({ area: 60, note: "" });
  expect(materialLimit("999")!.area).toBe(0);
  expect(materialLimit("20000")!.area).toBe(200);
  expect(materialLimit("2648.88")!.area).toBeCloseTo(52.98, 2);
  expect(materialLimit("2648.88")!.note).toContain("零數");
  expect(materialLimit("")).toBeNull();
});
it("農機具室以投影面積合計 2.5 倍換算，非自有或無使用證者不計", () => {
  const m = (o: object) => ({ ...newMachine([]), name: "曳引機", length: "4", width: "2", count: "1", own: true, permit: true, ...o });
  expect(machineArea([m({}), m({ count: "2", length: "1", width: "1" })])).toEqual({ projected: 10, base: 25, skipped: 0 });
  expect(machineArea([m({}), m({ own: false }), m({ permit: false })])).toEqual({ projected: 8, base: 20, skipped: 2 });
});
it("資材占地依數量與堆疊層數換算，缺尺寸者列為未計", () => {
  const m = (o: object) => ({ ...newMaterial([]), name: "肥料", count: "10", length: "1", width: "0.5", layers: "5", ...o });
  expect(materialNeed([m({}), m({ length: "" })])).toEqual({ area: 1, skipped: 1 });
  expect(materialNeed([m({ count: "11" })]).area).toBeCloseTo(1.5);
});
it("尚有待查或未判定時不產生決定理由，不符也不自動作成准駁", () => {
  let c: PermitCase = { ...emptyPermit(), title: "虛構案" };
  expect(drafts(c).decision).toContain("尚有");
  c = { ...c, entries: c.entries.map(e => ({ ...e, verdict: "ok" })) };
  c = set(c, "fact", { verdict: "fail", evidence: "現勘照片 3 張", date: "2026-10-01", statement: "申請人稱休耕", reason: "計畫載 4,000 平方公尺，現況 300 平方公尺" });
  const d = drafts(c).decision;
  expect(d).toContain("【待核定】"); expect(d).toContain("計畫載 4,000 平方公尺"); expect(d).toContain("申請人稱休耕"); expect(d).toContain("第6條第1項第2款"); expect(d).toContain("115年10月1日");
  c = set(c, "fact", { reason: "" });
  expect(drafts(c).decision).toContain("尚有");
});
it("補正通知一次列齊，現勘單列出待查事項", () => {
  let c = set(emptyPermit(), "plan-2", { verdict: "fix", action: "請說明現有存放處所不足情形" });
  c = set(c, "fact", { verdict: "check", action: "確認現況作物及面積" });
  const d = drafts(c);
  expect(d.correction).toContain("設置目的"); expect(d.correction).toContain("請說明現有存放處所不足情形"); expect(d.correction).toContain("第12條");
  expect(d.correction).not.toContain("確認現況作物"); expect(d.visit).toContain("確認現況作物及面積");
  expect(summary(c)).toMatchObject({ fix: 1, check: 1 });
});
it("變更後另存版本，可列出差異且不改動舊版", () => {
  let c = saveVersion({ ...emptyPermit(), applied: "45" }, "初次送件", "2026-12-01");
  c = { ...c, applied: "30" };
  expect(compare(c, c.versions[0])).toEqual([{ name: "申請面積", from: "45", to: "30" }]);
  c = saveVersion(c, "補正版", "2026-12-20");
  expect(c.versions).toHaveLength(2);
  expect(JSON.parse(c.versions[0].data).applied).toBe("45");
  expect(loadPermit(savePermit(c))).toEqual(c);
});
it("補正通知載明土地及款次", () => {
  const c = { ...set(emptyPermit(), "plan-2", { verdict: "fix", action: "請附資材清單" }), place: "測試段 12 地號" };
  expect(drafts(c).correction).toContain("坐落測試段 12 地號");
  const letter = drafts({ ...c, received: "2026-12-01" }).correction;
  expect(letter).toContain("（一）設置目的（第12條第2款）：請附資材清單。");
  expect(letter).toContain("「申請農業用地作農業設施容許使用審查辦法」"); expect(letter).toContain("115年12月1日申請書"); expect(letter).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  expect(letter).toContain("第6條第1項第1款規定不予同意");
  expect(drafts(set(c, "doc-4", { verdict: "fix", action: "x" })).correction).toContain("第4條第4款");
});
it("整組標為符合時只動未判定的項目", () => {
  const c = passRest(set(emptyPermit(), "doc-2", { verdict: "fix", action: "x" }), "docs");
  expect(c.entries.filter(e => e.id.startsWith("doc-")).map(e => e.verdict)).toEqual(["ok", "fix", "ok", "ok", "ok", "ok"]);
  expect(c.entries.find(e => e.id === "plan-1")!.verdict).toBe("");
});
it("第一版案件檔仍可開啟", () => {
  const c = saveVersion(emptyPermit(), "舊", "2026-12-31"), old = JSON.parse(save(c));
  old.version = 1; delete old.case.place;
  const v = JSON.parse(old.case.versions[0].data); delete v.place; old.case.versions[0].data = JSON.stringify(v);
  const back = loadPermit(JSON.stringify(old));
  expect(back.place).toBe(""); expect(compare(back, back.versions[0])).toEqual([]);
});
it("第 6 條各項目引用的款次與原文相符", () => {
  const items = ITEMS.filter(i => i.clause?.startsWith("第6條")), lines = text("6").split("\n");
  expect(items.length).toBeGreaterThanOrEqual(8);
  for (const i of items) { const n = "一二三四五六七八九".charAt(Number(/第(\d)款/.exec(i.clause!)![1]) - 1); expect(lines.find(l => l.startsWith(n + "、")), i.id).toContain(i.proof!); }
});
it("面積核算自動列出已填數字，錯誤格式指出欄位", () => {
  const c = { ...emptyPermit(), annexItem: "1-13", land: "2648.88", existing: "20", applied: "45" };
  expect(areaFacts(c)).toContain("合計 65 平方公尺"); expect(areaFacts(c)).toContain("52.98 平方公尺");
  expect(badNumbers({ ...c, applied: "四十五", height: "-1" })).toEqual(["applied", "height"]);
  expect(badNumbers({ ...c, applied: "1e3" })).toEqual(["applied"]);
  expect(areaFacts({ ...c, applied: "1e3" })).not.toContain("1,020");
});
