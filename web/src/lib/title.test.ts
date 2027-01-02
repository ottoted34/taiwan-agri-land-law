import { expect, it } from "vitest";
import { fullTitle, routeTitle } from "./title";

it("各頁有可辨識的標題", () => {
  expect(fullTitle(routeTitle("/")!)).toBe("公所農業業務工具箱");
  expect(routeTitle("/quality")).toBe("函釋查核清單");
  expect(routeTitle("/permit-review")).toBe("容許使用審查工作單");
  expect(routeTitle("/worksheet/cert")).toBe("農用證明審查工作單");
  expect(routeTitle("/worksheet/x")).toBe("找不到工作單");
  expect(routeTitle("/overlay")).toBe("地籍套繪量測");
  expect(routeTitle("/area-check")).toBe("設施占地比例試算");
  expect(routeTitle("/land")).toBe("農地農用認定");
  expect(routeTitle("/land/shared")).toContain("｜農地農用認定");
  expect(routeTitle("/search", "?q=%E8%B3%87%E6%9D%90%E5%AE%A4")).toBe("資材室｜搜尋");
  expect(routeTitle("/search", "?type=tech")).toBe("技術書目備查");
  expect(routeTitle("/nope")).toBe("找不到頁面");
});

it("法規與函釋由頁面載入後設定標題", () => {
  for (const path of ["/law/M0020001", "/law/M0020001/compare", "/interp/itp-1", "/tech/t-1"]) expect(routeTitle(path)).toBeNull();
});
