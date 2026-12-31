import { toWork, type Point, type Zone } from "./crs";

export type View = { x: number; y: number; w: number };
export const RATIO = 0.7;
export const LAYERS = { photo: { name: "航照圖", layer: "PHOTO2", format: "image/jpeg" }, section: { name: "地段界線", layer: "LANDSECT", format: "image/png" } } as const;
export type Layer = keyof typeof LAYERS;
const SRS = { "121": "EPSG:3826", "119": "EPSG:3825" } as const;

/** 內政部國土測繪中心免申請 WMS。直接以量測分帶取圖，不需在瀏覽器變形。 */
export function baseUrl(layer: Layer, zone: Exclude<Zone, "local">, { x, y, w }: View) {
  const h = w * RATIO, l = LAYERS[layer];
  return "https://wms.nlsc.gov.tw/wms?" + new URLSearchParams({
    SERVICE: "WMS", REQUEST: "GetMap", VERSION: "1.1.1", LAYERS: l.layer, STYLES: "", SRS: SRS[zone],
    BBOX: [x - w / 2, y - h / 2, x + w / 2, y + h / 2].map(v => v.toFixed(3)).join(","),
    WIDTH: "1200", HEIGHT: String(1200 * RATIO), FORMAT: l.format, TRANSPARENT: "TRUE",
  });
}

/** 一般網路地圖複製的格式為緯度在前。順序相反時請使用者修正，不代為對調。 */
export function parseLatLon(text: string, zone: Zone): Point {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text.normalize("NFKC"));
  if (!m || Math.abs(Number(m[1])) > 90) throw new Error("請填緯度在前、經度在後的數字，例如 23.7, 120.45");
  return toWork([Number(m[2]), Number(m[1])], "wgs84", zone);
}
