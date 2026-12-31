// 臺灣常用坐標系轉換。橫麥卡托採 Krüger 級數（展開至 n 的四次方），對照 PROJ 誤差小於 1 公厘。
export type Point = [number, number];
export type Zone = "121" | "119" | "local";
export const ZONES: Record<Zone, string> = {
  "121": "TWD97 二度分帶 121（臺灣本島）", "119": "TWD97 二度分帶 119（澎湖、金門、馬祖）", local: "本地平面（公尺，無實際位置）",
};
export const CRS = {
  wgs84: { name: "WGS84 經緯度（EPSG:4326）", method: "視同 TWD97 經緯度，以 GRS80 橢球投影到所選二度分帶。兩基準差異通常在 1 公尺內，未另作修正。" },
  "twd97-ll": { name: "TWD97 經緯度（EPSG:3824）", method: "以 GRS80 橢球投影到所選二度分帶。" },
  "twd97-121": { name: "TWD97 二度分帶 121（EPSG:3826）", method: "同分帶直接採用，不同分帶先反算經緯度再投影。" },
  "twd97-119": { name: "TWD97 二度分帶 119（EPSG:3825）", method: "同分帶直接採用，不同分帶先反算經緯度再投影。" },
  "twd67-121": { name: "TWD67 二度分帶 121（EPSG:3828）", method: "以臺灣本島四參數公式轉為 TWD97 二度分帶 121，位置誤差可達數公尺，不宜判定界址。" },
  "twd67-119": { name: "TWD67 二度分帶 119（EPSG:3827）", method: "尚無已核實的轉換參數，本工具不轉換。" },
  local: { name: "本地平面（公尺）", method: "不轉換，只能和其他本地平面圖形一起量測。" },
} as const;
export type Crs = keyof typeof CRS;

const a = 6378137, f = 1 / 298.257222101, k0 = 0.9999, E0 = 250000, rad = Math.PI / 180;
const n = f / (2 - f), n2 = n * n, n3 = n2 * n, n4 = n3 * n;
const A = a / (1 + n) * (1 + n2 / 4 + n4 / 64);
const alpha = [n / 2 - 2 * n2 / 3 + 5 * n3 / 16 + 41 * n4 / 180, 13 * n2 / 48 - 3 * n3 / 5 + 557 * n4 / 1440, 61 * n3 / 240 - 103 * n4 / 140, 49561 * n4 / 161280];
const beta = [n / 2 - 2 * n2 / 3 + 37 * n3 / 96 - n4 / 360, n2 / 48 + n3 / 15 - 437 * n4 / 1440, 17 * n3 / 480 - 37 * n4 / 840, 4397 * n4 / 161280];
const delta = [2 * n - 2 * n2 / 3 - 2 * n3 + 116 * n4 / 45, 7 * n2 / 3 - 8 * n3 / 5 - 227 * n4 / 45, 56 * n3 / 15 - 136 * n4 / 35, 4279 * n4 / 630];

function forward([lon, lat]: Point, zone: number): Point {
  const s = Math.sin(lat * rad), l = (lon - zone) * rad, c = 2 * Math.sqrt(n) / (1 + n);
  const t = Math.sinh(Math.atanh(s) - c * Math.atanh(c * s));
  const xi = Math.atan2(t, Math.cos(l)), eta = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t));
  let x = eta, y = xi;
  alpha.forEach((v, i) => { const j = 2 * (i + 1); x += v * Math.cos(j * xi) * Math.sinh(j * eta); y += v * Math.sin(j * xi) * Math.cosh(j * eta); });
  return [E0 + k0 * A * x, k0 * A * y];
}
function inverse([x, y]: Point, zone: number): Point {
  const xi = y / (k0 * A), eta = (x - E0) / (k0 * A);
  let u = xi, v = eta;
  beta.forEach((b, i) => { const j = 2 * (i + 1); u -= b * Math.sin(j * xi) * Math.cosh(j * eta); v -= b * Math.cos(j * xi) * Math.sinh(j * eta); });
  const chi = Math.asin(Math.sin(u) / Math.cosh(v));
  let lat = chi;
  delta.forEach((d, i) => { lat += d * Math.sin(2 * (i + 1) * chi); });
  return [zone + Math.atan2(Math.sinh(v), Math.cos(u)) / rad, lat / rad];
}

/** 只檢查，不代為對調或改猜其他坐標系。 */
function check([x, y]: Point, crs: Crs) {
  if (crs === "local") return;
  if (crs === "wgs84" || crs === "twd97-ll") {
    if (x >= 20 && x <= 27 && y >= 117 && y <= 123) throw new Error("經緯度順序相反，請改為經度在前、緯度在後");
    if (!(x >= 117 && x <= 123 && y >= 20 && y <= 27)) throw new Error("坐標不在臺灣的經緯度範圍，請確認坐標系");
  } else if (!(x >= -200000 && x <= 700000 && y >= 2200000 && y <= 3000000)) throw new Error("坐標不在臺灣的二度分帶範圍，請確認坐標系");
}
export function toWork(p: Point, crs: Crs, zone: Zone): Point {
  if ((crs === "local") !== (zone === "local")) throw new Error("本地平面沒有實際位置，不能和有坐標的圖形一起量測");
  if (crs === "local") return p;
  check(p, crs);
  if (crs === "twd67-119") throw new Error("TWD67 二度分帶 119 尚無已核實的轉換參數，請先由圖資單位轉為 TWD97");
  let q = p, from = crs.slice(-3);
  if (crs === "twd67-121") {
    const [x, y] = p, s = 0.00001549, r = 0.000006521;
    q = [x + 807.8 + s * x + r * y, y - 248.6 + s * y + r * x];
    from = "121";
  }
  if (from === zone) return q;
  return forward(from === "121" || from === "119" ? inverse(q, Number(from)) : q, Number(zone));
}
