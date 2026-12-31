import { expect, it } from "vitest";
import { COUNTIES, landNo8, officialUrl, zoneOf } from "./landsearch";

it("地號轉為官方八碼，接受母號、母子號與補零寫法", () => {
  for (const [text, want] of [["200", "02000000"], ["200-1", "02000001"], ["0220-0001", "02200001"], ["２００之１", "02000001"], [" 12 - 3 ", "00120003"]]) expect(landNo8(text), text).toBe(want);
  for (const text of ["", "0", "0-1", "12345", "1-12345", "1-2-3", "abc", "02000001"]) expect(() => landNo8(text), text).toThrow("地號");
});
it("官方圖臺網址符合官方範例格式", () => {
  expect(officialUrl("B", "2013", "342")).toBe("https://maps.nlsc.gov.tw/goland/B/201303420000/PHOTO2_B/DMAPS");
  expect(() => officialUrl("B", "20", "342")).toThrow("地段");
});
it("澎湖、金門、連江採 119 分帶，其餘採 121", () => {
  expect(COUNTIES).toHaveLength(22);
  expect(COUNTIES.filter(([k]) => zoneOf(k) === "119").map(c => c[1]).sort()).toEqual(["澎湖縣", "連江縣", "金門縣"].sort());
});
