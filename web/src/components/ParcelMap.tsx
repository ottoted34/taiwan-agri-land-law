import type { CSSProperties, MouseEvent } from "react";
import { baseUrl, RATIO, type Layer, type View } from "../lib/basemap";
import { boundsOf, type Multi, type Point, type Role, type Zone } from "../lib/overlay";

export type Base = { zone: Zone; layers: Layer[]; onError?: () => void };
export type Drawn = { id: string; name: string; role: Role | "result"; geometry: Multi };
export function fit(ms: Multi[], zone: Zone | "" = "local"): View {
  const b = boundsOf(ms);
  if (!b && zone === "121") return { x: 250000, y: 2655000, w: 580000 };
  if (!b && zone === "119") return { x: 300000, y: 2610000, w: 120000 };
  if (!b) return { x: 25, y: 17.5, w: 60 };
  return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, w: Math.max(b[2] - b[0], (b[3] - b[1]) / RATIO, 1) * 1.2 };
}
function nice(n: number) {
  const base = 10 ** Math.floor(Math.log10(n));
  return base * (n / base >= 5 ? 5 : n / base >= 2 ? 2 : 1);
}
/** 以圖面中心為原點繪製，避免大坐標在 SVG 單精度運算下失真。北方朝上。 */
export default function ParcelMap({ shapes, view, draft = [], onPick, base }: { base?: Base; shapes: Drawn[]; view: View; draft?: Point[]; onPick?: (p: Point) => void }) {
  const { x, y, w } = view, h = w * RATIO, u = w / 100;
  const px = ([a, b]: Point) => `${(a - x).toFixed(3)} ${(y - b).toFixed(3)}`;
  const path = (m: Multi) => m.flat().map(r => "M" + r.map(px).join("L") + "Z").join("");
  const bar = nice(w / 4);
  const pick = (e: MouseEvent<SVGSVGElement>) => {
    const m = e.currentTarget.getScreenCTM();
    if (!onPick || !m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    onPick([p.x + x, y - p.y]);
  };
  return <svg className={"parcel-map" + (base?.layers.includes("photo") ? " on-photo" : "") + (onPick ? " drawing" : "")} viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} style={{ "--u": u } as CSSProperties} role="img" aria-label={`套繪圖，共 ${shapes.length} 個圖形`} onClick={pick}>
    {base && base.zone !== "local" && base.layers.map(k => { const href = baseUrl(k, base.zone as "121" | "119", view); return <image key={href} href={href} x={-w / 2} y={-h / 2} width={w} height={h} preserveAspectRatio="none" onError={base.onError} />; })}
    {shapes.map(s => <path key={s.id} className={"shape " + s.role} d={path(s.geometry)} fillRule="evenodd" />)}
    {shapes.map(s => {
      const biggest = s.geometry.map(p => [p] as Multi).map(p => ({ p, b: boundsOf([p])! })).sort((a, b) => (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]) - (a.b[2] - a.b[0]) * (a.b[3] - a.b[1]))[0]?.b;
      // 土地名稱靠上緣，設施名稱置中，減少重疊。
      return biggest && s.role !== "result" && <text key={s.id} x={(biggest[0] + biggest[2]) / 2 - x} y={s.role === "parcel" ? y - biggest[3] + 3 * u : y - (biggest[1] + biggest[3]) / 2} className="t" textAnchor="middle" dominantBaseline="middle">{s.name}</text>;
    })}
    {draft.length > 1 && <path className="draft" d={"M" + draft.map(px).join("L") + (draft.length > 2 ? "Z" : "")} />}
    {draft.map((p, i) => <circle key={i} className="draft-point" cx={p[0] - x} cy={y - p[1]} r={0.8 * u} />)}
    <g transform={`translate(${-w / 2 + 3 * u} ${h / 2 - 3 * u})`} className="map-scale"><path d={`M0 ${-u}V0H${bar}V${-u}`} /><text x={bar / 2} y={-1.6 * u} className="t" textAnchor="middle">{bar >= 1000 ? bar / 1000 + " 公里" : bar + " 公尺"}</text></g>
    <g transform={`translate(${w / 2 - 4 * u} ${-h / 2 + 7 * u})`} className="map-scale"><path d={`M0 ${2 * u}V${-2 * u}L${-u} 0M0 ${-2 * u}L${u} 0`} /><text y={-3.4 * u} className="t" textAnchor="middle">北</text></g>
  </svg>;
}
