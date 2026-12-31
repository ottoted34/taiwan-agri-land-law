import { expect, it } from "vitest";
import { baseUrl, parseLatLon } from "./basemap";

it("底圖依量測分帶向官方服務取圖，範圍與畫面一致", () => {
  const u = new URL(baseUrl("photo", "121", { x: 194500, y: 2621350, w: 1000 }));
  expect(u.origin + u.pathname).toBe("https://wms.nlsc.gov.tw/wms");
  expect(u.searchParams.get("LAYERS")).toBe("PHOTO2");
  expect(u.searchParams.get("SRS")).toBe("EPSG:3826");
  expect(u.searchParams.get("BBOX")).toBe("194000.000,2621000.000,195000.000,2621700.000");
  expect(Number(u.searchParams.get("HEIGHT")) / Number(u.searchParams.get("WIDTH"))).toBeCloseTo(0.7, 6);
  expect(new URL(baseUrl("section", "119", { x: 0, y: 0, w: 10 })).searchParams.get("SRS")).toBe("EPSG:3825");
});
it("定位接受緯度在前、經度在後，其他內容拒絕", () => {
  const [x, y] = parseLatLon("25.033, 121.5654", "121");
  expect(x).toBeCloseTo(307056.819, 2); expect(y).toBeCloseTo(2769551.837, 2);
  expect(() => parseLatLon("121.5654, 25.033", "121")).toThrow("緯度");
  expect(() => parseLatLon("臺中市", "121")).toThrow("緯度");
  expect(() => parseLatLon("0, 0", "121")).toThrow();
});
