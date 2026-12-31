import { expect, it } from "vitest";
import { BUSINESS, findBusiness } from "./business";

it("業務總覽的站內法規皆已收錄，外部連結皆為全國法規資料庫，編號不重複", () => {
  const ids = Object.keys(import.meta.glob("../../../data/laws/*.json")).map(p => p.replace(/^.*\/|\.json$/g, ""));
  expect(ids.length).toBeGreaterThan(40);
  for (const b of BUSINESS) {
    for (const l of b.laws) expect(ids, b.name + l[1]).toContain(l[1]);
    for (const [, code] of b.official) { expect(code).toMatch(/^[A-Z]\d{7}$/); expect(ids).not.toContain(code); }
    expect(b.queries.length).toBeGreaterThan(0);
  }
  expect(new Set(BUSINESS.map(b => b.id)).size).toBe(BUSINESS.length);
});
it("站內未收錄的業務用語指向對應業務，一般農地用語不打擾", () => {
  for (const [q, id] of [["免稅油", "machine"], ["現金救助 損害率", "disaster"], ["老農津貼", "farmer"], ["農保 農地", "farmer"], ["三七五租約", "tenancy"], ["稻穀收購", "crop"], ["畜舍 廢水", "livestock"]]) expect(findBusiness(q)?.id, q).toBe(id);
  for (const q of ["資材室", "農用證明 休耕", "農舍 移轉", ""]) expect(findBusiness(q), q).toBeUndefined();
});
