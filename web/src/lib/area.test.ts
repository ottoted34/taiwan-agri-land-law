import { expect, it } from "vitest";
import example from "./area-example.json";
import { checkArea, convertArea, emptyCase, exportCase, importCase, newFacility, newParcel, parcelNo, showArea, showDiff, showPercent, type AreaCase } from "./area";
import { areaCase, setAreaCase } from "./areaStore";
import { clearApp, setShared } from "./library";

const sample = (): AreaCase => importCase(JSON.stringify(example));
const messages = (c: AreaCase, path: string) => checkArea(c).issues.filter(i => i.path === path).map(i => i.level + "：" + i.message);

it("驗收：合計 410 平方公尺，占 16.4%，測試上限 40% 時餘 590 平方公尺", () => {
  const { result, issues } = checkArea(sample());
  expect(issues).toEqual([]);
  expect(showArea(result!.base)).toBe("2,500 平方公尺");
  expect(showArea(result!.existing)).toBe("350 平方公尺");
  expect(showArea(result!.applied)).toBe("60 平方公尺");
  expect(showArea(result!.total)).toBe("410 平方公尺");
  expect(showPercent(result!.total, result!.base)).toBe("16.4%");
  expect(result!.status).toBe("within");
  expect(showDiff(result!.diff!)).toBe("590 平方公尺");
});
it("驗收：本次改為 700 平方公尺時超過 50 平方公尺", () => {
  const c = sample();
  c.facilities[1].area = "700";
  c.facilities[1].allocations[0].area = "700";
  const { result } = checkArea(c);
  expect(result!.status).toBe("over");
  expect(showDiff(result!.diff!)).toBe("50 平方公尺");
});
it("驗收：未選上限仍有合計與占比，基準待確認", () => {
  const c = { ...sample(), limit: "", basis: "" };
  const { result } = checkArea(c);
  expect(showPercent(result!.total, result!.base)).toBe("16.4%");
  expect(result!.status).toBe("pending");
  expect(result!.diff).toBeNull();
});
it("有上限但未填依據時提醒，不當作已確認", () => {
  expect(messages({ ...sample(), basis: " " }, "basis")[0]).toContain("warn：");
});
it("比較時不受浮點與四捨五入影響", () => {
  const c = sample();
  c.facilities[1].area = c.facilities[1].allocations[0].area = "650";
  expect(checkArea(c).result!.status).toBe("equal");
  c.facilities[1].area = c.facilities[1].allocations[0].area = "650.000001";
  const r = checkArea(c).result!;
  expect(r.status).toBe("over");
  expect(showDiff(r.diff!)).toBe("小於 0.01 平方公尺");
  expect(showPercent(r.total, r.base)).toBe("約 40%");
});
it("地號保留前導零，補零、台臺、全形與段字差異仍視為同一筆", () => {
  const c = sample();
  c.parcels[1] = { ...c.parcels[1], county: " 測試市", section: "測試", parent: "１２", child: "" };
  expect(c.parcels[0].parent).toBe("0012");
  expect(parcelNo(c.parcels[0])).toBe("0012-0000");
  expect(messages(c, "parcels.p1.parent")[0]).toContain("第 2 筆");
  expect(messages(c, "parcels.p2.parent")[0]).toContain("第 1 筆");
  expect(checkArea(c).result).toBeNull();
  c.parcels[0].county = "台中市"; c.parcels[1].county = "臺中市";
  expect(messages(c, "parcels.p1.parent")).toHaveLength(1);
});
it("不同鄉鎮、地段或小段的同號土地不算重複", () => {
  for (const [k, v] of [["county", "他市"], ["town", "他區"], ["section", "他段"], ["subsection", "一小段"], ["child", "2"]] as const) {
    const c = sample();
    c.parcels[1] = { ...c.parcels[0], id: "p2", [k]: v };
    expect(messages(c, "parcels.p2.parent"), k).toEqual([]);
  }
});
it("負數、格式錯誤、必填未填均指出欄位且不出結果", () => {
  const c = sample();
  c.parcels[0].included = "-1";
  c.parcels[1].measured = "1e3";
  c.facilities[0].area = "";
  expect(messages(c, "parcels.p1.included")[0]).toContain("負數");
  expect(messages(c, "parcels.p2.measured")[0]).toMatch(/^error/);
  expect(messages(c, "facilities.f1.area")[0]).toMatch(/^missing/);
  expect(checkArea(c).result).toBeNull();
});
it("分母為零與未選計算範圍", () => {
  const c = sample();
  c.parcels.forEach(p => { p.included = "0"; });
  expect(messages(c, "parcels.p1.included")[0]).toContain("分母");
  expect(checkArea(c).result).toBeNull();
  c.parcels.forEach(p => { p.inScope = false; });
  expect(messages(c, "parcels.p1.inScope")[0]).toContain("要計入");
});
it("上限須大於 0 且不超過 100", () => {
  for (const limit of ["0", "-5", "101", "x"]) expect(messages({ ...sample(), limit }, "limit")[0], limit).toMatch(/^error/);
});
it("跨地號設施只計一次，分配不平衡時指出差額", () => {
  const c = sample();
  c.facilities[0].allocations[1].area = "130";
  expect(messages(c, "facilities.f1.allocations")[0]).toMatch(/330 平方公尺.*350 平方公尺.*少 20 平方公尺/);
  expect(checkArea(c).result).toBeNull();
  c.facilities[0].allocations = [];
  expect(messages(c, "facilities.f1.allocations")[0]).toMatch(/^missing/);
});
it("只計範圍內的分配面積，並列出範圍外面積與逐筆明細", () => {
  const c = sample();
  c.parcels[0].inScope = false;
  const { result } = checkArea(c);
  expect(showArea(result!.base)).toBe("1,000 平方公尺");
  expect(showArea(result!.total)).toBe("210 平方公尺");
  expect(showArea(result!.outside)).toBe("200 平方公尺");
  expect(result!.rows.map(r => [r.id, showArea(r.existing), showArea(r.applied)])).toEqual([["p1", "200 平方公尺", "0 平方公尺"], ["p2", "150 平方公尺", "60 平方公尺"]]);
});
it("排除計算須附理由，且不計入合計", () => {
  const c = sample();
  c.facilities[1].kind = "excluded";
  expect(messages(c, "facilities.f2.reason")[0]).toMatch(/^missing/);
  c.facilities[1].reason = "虛構理由";
  const { result } = checkArea(c);
  expect(showArea(result!.total)).toBe("350 平方公尺");
  expect(showArea(result!.excluded)).toBe("60 平方公尺");
});
it("納入大於登記、分配大於土地、疑似重複設施只提醒", () => {
  const c = sample();
  c.parcels[1].registered = "900";
  c.parcels[0].included = "100";
  c.facilities.push({ ...c.facilities[1], id: "f3" });
  const { result, issues } = checkArea(c);
  expect(result).not.toBeNull();
  expect(issues.map(i => i.path + i.level)).toEqual(["parcels.p2.includedwarn", "facilities.f3.namewarn", "parcels.p1.includedwarn"]);
});
it("單位換算以平方公尺為準", () => {
  expect(convertArea("0.25", "ha")).toEqual({ m2: "2,500", ha: "0.25", ping: "756.25" });
  expect(convertArea("121", "ping")!.m2).toBe("400");
  expect(convertArea("-1", "m2")).toBeNull();
  expect(showArea(checkArea(sample()).result!.base, "ha")).toBe("0.25 公頃");
  expect(showArea(checkArea(sample()).result!.base, "ping")).toBe("756.25 坪");
});
it("匯出再匯入完全一致", () => {
  const c = sample();
  c.parcels[0].measured = "1498.25"; c.facilities[0].accepted = "350.5";
  const back = importCase(exportCase(c));
  expect(back).toEqual(c);
  expect(checkArea(back)).toEqual(checkArea(c));
});
it("匯入檔格式、版本、欄位或對應不符時拒絕", () => {
  const bad = (f: (d: any) => void) => { const d = JSON.parse(exportCase(sample())); f(d); return () => importCase(JSON.stringify(d)); };
  expect(() => importCase("{")).toThrow("JSON");
  expect(bad(d => { d.format = "x"; })).toThrow("格式");
  expect(bad(d => { d.version = 2; })).toThrow("版本");
  expect(bad(d => { d.case.parcels[0].parent = 12; })).toThrow("parent");
  expect(bad(d => { d.case.parcels[1].id = "p1"; })).toThrow("編號");
  expect(bad(d => { d.case.facilities[0].kind = "x"; })).toThrow("kind");
  expect(bad(d => { d.case.facilities[0].allocations[0].parcel = "p9"; })).toThrow("p9");
  expect(bad(d => { d.case.facilities[0].allocations[1].parcel = "p1"; })).toThrow("重複");
  expect(bad(d => { d.case.extra = "x"; })).toThrow("extra");
});
it("新增列的編號不與現有列相同", () => {
  const c = sample();
  expect(newParcel(c.parcels).id).toBe("p3");
  expect(newFacility(c.facilities).id).toBe("f3");
  expect(newParcel([]).id).toBe("p1");
});
it("清除本站紀錄或離開共用模式時一併清除暫存案件，開啟共用模式則保留", () => {
  setAreaCase(sample()); clearApp();
  expect(areaCase()).toEqual(emptyCase());
  setAreaCase(sample()); setShared(true);
  expect(areaCase()).toEqual(sample());
  setShared(false);
  expect(areaCase()).toEqual(emptyCase());
});
