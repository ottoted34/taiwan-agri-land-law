import { expect, it } from "vitest";
import { reportUrl } from "./report";

it("帶入題目與站內連結，並選好不需填法規資料的選項", () => {
  const p = new URL(reportUrl("常見問題：農舍可以賣嗎？", "/faq?id=farmhouse-sell")).searchParams;
  expect(p.get("entry.1360726801")).toBe("只分享網站使用心得或改進建議");
  expect(p.get("entry.1787477529")).toContain("農舍可以賣嗎？\nhttps://ottoted34.github.io/taiwan-agri-land-law/#/faq?id=farmhouse-sell");
  expect(p.get("entry.1787477529")).toContain("請勿填姓名");
});
