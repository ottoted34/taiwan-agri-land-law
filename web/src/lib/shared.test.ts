import { expect, it } from "vitest";
import { compareShare } from "./shared";

it("面積相等屬未大於，小數不受浮點誤差影響", () => {
  expect(compareShare("0.3", "1", "3", "0.1")).toBe("應有部分面積為 0.1 平方公尺。違規面積等於應有部分面積。");
});
it("循環小數使用原持分比較", () => {
  expect(compareShare("100", "1", "3", "33.333333")).toContain("違規面積小於");
  expect(compareShare("100", "1", "3", "33.333334")).toContain("違規面積大於");
  expect(compareShare("0.000001", "1", "3", "0")).toContain("小於 0.000001");
});
it("不比較缺漏或不合理的數字", () => {
  expect(compareShare("", "1", "2", "1")).toBe("");
  for (const d of ["0", "1", "-1", "1.1", "e"]) expect(compareShare("100","1",d,"2")).toContain("持分");
  expect(compareShare("100","1","3","101")).toContain("超過總面積");
  expect(compareShare("100","1","3","-2")).toContain("非負數");
  expect(compareShare("0","1","3","0")).toContain("須大於");
});
