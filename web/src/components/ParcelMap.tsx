import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import { baseUrl, RATIO, type Layer, type View } from "../lib/basemap";
import { boundsOf, type Multi, type Point, type Role, type Zone } from "../lib/overlay";

export type Base = { zone: Zone; layers: Layer[]; onError?: () => void };
export type Drawn = { id: string; name: string; role: Role | "result"; geometry: Multi };
export type DrawnLine = { id: string; name: string; points: Point[] };
const meters = (n: number) => n.toLocaleString("zh-TW", { maximumFractionDigits: 2 }) + " m";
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
export default function ParcelMap({ shapes, view, draft = [], closed = true, lines = [], onPick, onPan, base }: { base?: Base; closed?: boolean; lines?: DrawnLine[]; onPan?: (dx: number, dy: number) => void; shapes: Drawn[]; view: View; draft?: Point[]; onPick?: (p: Point) => void }) {
  const { x, y, w } = view, h = w * RATIO, u = w / 100;
  const px = ([a, b]: Point) => `${(a - x).toFixed(3)} ${(y - b).toFixed(3)}`;
  const path = (m: Multi) => m.flat().map(r => "M" + r.map(px).join("L") + "Z").join("");
  const bar = nice(w / 4);
  // 拖曳時只移動畫面，放開才更新範圍，避免底圖反覆取圖。
  const start = useRef<{ x: number; y: number; k: number; id: number } | null>(null);
  const moved = useRef(false);
  const [drag, setDrag] = useState<Point>([0, 0]);
  const down = (e: PointerEvent<SVGSVGElement>) => {
    const m = e.currentTarget.getScreenCTM();
    moved.current = false;
    // 觸控在未點選時保留給頁面捲動。
    if (onPan && m && e.isPrimary && e.button === 0 && (e.pointerType === "mouse" || onPick)) start.current = { x: e.clientX, y: e.clientY, k: 1 / m.a, id: e.pointerId };
  };
  const shift = (e: PointerEvent<SVGSVGElement>): Point => start.current ? [(e.clientX - start.current.x) * start.current.k, (e.clientY - start.current.y) * start.current.k] : [0, 0];
  const over = (e: PointerEvent<SVGSVGElement>) => {
    if (!start.current) return;
    if (!moved.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) < 6) return;
    if (!moved.current) e.currentTarget.setPointerCapture(start.current.id);
    moved.current = true;
    setDrag(shift(e));
  };
  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (start.current && moved.current) { const [dx, dy] = shift(e); onPan!(-dx, dy); }
    start.current = null;
    setDrag([0, 0]);
  };
  const cancel = () => { start.current = null; setDrag([0, 0]); };
  const edges = (pts: Point[], key: string, loop: boolean) => pts.map((p, i) => {
    const q = pts[i + 1] || (loop && pts.length > 2 ? pts[0] : null);
    const d = q && Math.hypot(q[0] - p[0], q[1] - p[1]);
    return q && d! > 4 * u && <text key={key + i} className="t edge" x={(p[0] + q[0]) / 2 - x} y={y - (p[1] + q[1]) / 2} textAnchor="middle" dominantBaseline="middle">{meters(d!)}</text>;
  });
  const pick = (e: MouseEvent<SVGSVGElement>) => {
    const m = e.currentTarget.getScreenCTM();
    if (moved.current) { moved.current = false; return; }
    if (!onPick || !m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    onPick([p.x + x, y - p.y]);
  };
  return <svg className={"parcel-map" + (base?.layers.includes("photo") ? " on-photo" : "") + (onPick ? " drawing" : "")} viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} style={{ "--u": u } as CSSProperties} role="img" aria-label={`套繪圖，共 ${shapes.length} 個圖形`} onClick={pick} onPointerDown={down} onPointerMove={over} onPointerUp={up} onPointerCancel={cancel}>
    <g transform={`translate(${drag[0]} ${drag[1]})`}>
    {base && base.zone !== "local" && base.layers.map(k => { const href = baseUrl(k, base.zone as "121" | "119", view); return <image key={href} href={href} x={-w / 2} y={-h / 2} width={w} height={h} preserveAspectRatio="none" onError={base.onError} />; })}
    {shapes.map(s => <path key={s.id} className={"shape " + s.role} d={path(s.geometry)} fillRule="evenodd" />)}
    {shapes.map(s => {
      const biggest = s.geometry.map(p => [p] as Multi).map(p => ({ p, b: boundsOf([p])! })).sort((a, b) => (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]) - (a.b[2] - a.b[0]) * (a.b[3] - a.b[1]))[0]?.b;
      // 土地名稱靠上緣，設施名稱置中，減少重疊。
      return biggest && s.role !== "result" && <text key={s.id} x={(biggest[0] + biggest[2]) / 2 - x} y={s.role === "parcel" ? y - biggest[3] + 3 * u : y - (biggest[1] + biggest[3]) / 2} className="t" textAnchor="middle" dominantBaseline="middle">{s.name}</text>;
    })}
    {draft.length > 1 && <path className="draft" d={"M" + draft.map(px).join("L") + (closed && draft.length > 2 ? "Z" : "")} style={closed ? undefined : { fill: "none" }} />}
    {lines.map(l => <g key={l.id}><path className="measure" d={"M" + l.points.map(px).join("L")} />{edges(l.points, l.id, false)}</g>)}
    {draft.map((p, i) => <circle key={i} className="draft-point" cx={p[0] - x} cy={y - p[1]} r={0.8 * u} />)}
    {edges(draft, "draft", closed)}
    </g>
    <g transform={`translate(${-w / 2 + 3 * u} ${h / 2 - 3 * u})`} className="map-scale"><path d={`M0 ${-u}V0H${bar}V${-u}`} /><text x={bar / 2} y={-1.6 * u} className="t" textAnchor="middle">{bar >= 1000 ? bar / 1000 + " 公里" : bar + " 公尺"}</text></g>
    <g transform={`translate(${w / 2 - 4 * u} ${-h / 2 + 7 * u})`} className="map-scale"><path d={`M0 ${2 * u}V${-2 * u}L${-u} 0M0 ${-2 * u}L${u} 0`} /><text y={-3.4 * u} className="t" textAnchor="middle">北</text></g>
  </svg>;
}
