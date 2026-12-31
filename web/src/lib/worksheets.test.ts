import { expect, it } from "vitest";
import land from "../../../data/laws/M0020015.json";
import house from "../../../data/laws/M0110013.json";
import permit from "../../../data/laws/M0020022.json";
import act from "../../../data/laws/M0020001.json";
import reward from "../../../data/laws/M0020016.json";
import region from "../../../data/laws/D0070030.json";
import urban from "../../../data/laws/D0070001.json";
import procedure from "../../../data/laws/A0030055.json";
import penalty from "../../../data/laws/A0030210.json";
import { emptyWork, openWork, packWork, rest, workDrafts, workIssues, workSummary, WORKS, type WorkCase, type WorkId } from "./worksheets";

const laws = Object.fromEntries([land, house, permit, act, reward, region, urban, procedure, penalty].map(l => [l.id, l as { id: string; modified_date: string; articles: { key: string; text: string }[] }]));
const set = (c: WorkCase, id: string, e: object): WorkCase => ({ ...c, entries: c.entries.map(x => x.id === id ? { ...x, ...e } : x) });
const ids = Object.keys(WORKS) as WorkId[];

it("每個項目的條文存在、含關鍵文字，且為查核過的版本", () => {
  for (const w of ids) {
    for (const [id, date] of Object.entries(WORKS[w].laws)) expect(laws[id].modified_date, w + id).toBe(date);
    const seen = new Set<string>();
    for (const i of WORKS[w].items) {
      expect(seen.has(i.id), i.id).toBe(false); seen.add(i.id);
      expect(WORKS[w].laws[i.law], i.id).toBeTruthy();
      const text = laws[i.law].articles.find(a => a.key === i.article)?.text || "";
      expect(text.includes(i.proof), `${w} ${i.id}「${i.proof}」`).toBe(true);
    }
  }
});
it("農用證明涵蓋第 4 條、第 5 條各款", () => {
  const cite = WORKS.cert.items.map(i => i.cite);
  for (const c of ["第4條第1款", "第4條第2款", "第4條第3款", "第5條第1款", "第5條第2款", "第5條第3款", "第5條第4款"]) expect(cite).toContain(c);
});
it("農舍資格涵蓋第 2 條第 1 項五款", () => {
  for (const n of [1, 2, 3, 4, 5]) expect(WORKS.house.items.some(i => i.cite === `第2條第1項第${n}款`)).toBe(true);
});
it("不利判定須有證據、日期、當事人說明與理由", () => {
  const e = { id: "x", verdict: "fail" as const, evidence: "a", date: "2026-01-01", statement: "", reason: "b", action: "" };
  expect(workIssues(e)).toEqual(["當事人說明或通知情形"]);
});
it("草稿依業務用語產生，尚有待查時不產生理由", () => {
  let c = set({ ...emptyWork("cert"), place: "測試段 12 地號" }, "doc-1", { verdict: "fix", action: "請補附地籍圖謄本" });
  const d = Object.fromEntries(workDrafts(c));
  expect(d["補正通知"]).toContain("坐落測試段 12 地號"); expect(d["補正通知"]).toContain("第7條第1項第1款"); expect(d["補正通知"]).toContain("請補附地籍圖謄本");
  expect(d["補正通知"]).toContain("主旨：臺端申請坐落測試段 12 地號農業用地作農業使用證明書案"); expect(d["補正通知"]).toContain("第12條規定駁回"); expect(d["補正通知"]).toContain("（一）土地登記謄本");
  expect(d["駁回理由"]).toContain("尚不產生");
  c = { ...emptyWork("violation"), entries: emptyWork("violation").entries.map(e => ({ ...e, verdict: "ok" as const })) };
  c = set(c, "use", { verdict: "fail", evidence: "照片 1 至 3", date: "2026-10-01", statement: "使用人稱堆置中", reason: "現況堆置營建剩餘土石方約 200 平方公尺" });
  const v = Object.fromEntries(workDrafts(c));
  expect(v["移送查處意見"]).toContain("現況堆置營建剩餘土石方"); expect(v["移送查處意見"]).toContain("【待核定】"); expect(v["移送查處意見"]).toContain("115年10月1日");
  expect(workDrafts(c).map(x => x[0]).join()).not.toContain("補正通知");
});
it("檢舉人資料不列入任何草稿", () => {
  const text = workDrafts({ ...emptyWork("violation"), entries: emptyWork("violation").entries.map(e => ({ ...e, verdict: "check" as const, action: "查" })) }).map(x => x[1]).join();
  expect(text).not.toMatch(/檢舉人姓名　|檢舉人　/);
});
it("其餘符合只動同組未判定項目，匯出入一致，業務不同時拒絕", () => {
  const c = rest(set(emptyWork("cert"), "doc-1", { verdict: "fix", action: "x" }), "docs");
  expect(workSummary(c)).toMatchObject({ fix: 1, ok: WORKS.cert.items.filter(i => i.group === "docs").length - 1 });
  expect(openWork(packWork(c), "cert")).toEqual(c);
  expect(() => openWork(packWork(c), "house")).toThrow("農用證明");
});
