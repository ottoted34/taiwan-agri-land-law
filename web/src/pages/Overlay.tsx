import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import LandSearch from "../components/LandSearch";
import ParcelMap, { fit, type Base, type Drawn, type DrawnLine } from "../components/ParcelMap";
import { parseArea } from "../lib/area";
import { areaCase, isBlank, setAreaCase } from "../lib/areaStore";
import { LAYERS, parseLatLon, type Layer, type View } from "../lib/basemap";
import { today } from "../lib/caseFile";
import { cnDate } from "../lib/gov";
import { zoneOf } from "../lib/landsearch";
import { CRS, ZONES } from "../lib/crs";
import {
  allocate, areaOf, checkLimits, combine, emptyOverlay, exportOverlay, importOverlay, lengthOf, lineIn, MAX_SHAPES, newLine, newShape, OPS, parseLine, parsePoints, readGeoJson, readKml, ROLES, shapeOf, toAreaCase, TOLERANCE, type Land,
  type Crs, type Multi, type Op, type OverlayCase, type Point, type Reading, type Role, type Shape, type Zone,
} from "../lib/overlay";
import { isOverlayBlank, overlayCase, setOverlayCase, useOverlayCase } from "../lib/overlayStore";

/** 只在分頁內記住搜尋過的地籍，帶入試算時免重打。 */
const lands = new Map<string, Land>();
const patch = (p: Partial<OverlayCase>) => setOverlayCase({ ...overlayCase(), ...p });
const patchShape = (id: string, p: Partial<Shape>) => patch({ shapes: overlayCase().shapes.map(s => s.id === id ? { ...s, ...p } : s) });
const show = (n: number) => n > 0 && n < 0.005 ? "小於 0.01" : n.toLocaleString("zh-TW", { maximumFractionDigits: 2 });
const m2 = (n: number) => show(n) + " 平方公尺";
const workCrs = (z: Zone): Crs => z === "local" ? "local" : `twd97-${z}`;
const label = (s: Shape) => s.name.trim() || "未命名圖形 " + s.id.slice(1);

function example(): OverlayCase {
  const box = (x: number, y: number, w: number, h: number) => parsePoints(`${x},${y}\n${x + w},${y}\n${x + w},${y + h}\n${x},${y + h}`);
  const shapes: Shape[] = [];
  const rows: [string, Role, Multi, string][] = [["測試段 0012-0000", "parcel", box(0, 0, 50, 30), "1500"], ["測試段 0012-0001", "parcel", box(50, 0, 50, 20), "1005"],
    ["既有農機具室", "existing", box(30, 5, 35, 10), ""], ["申請資材室", "applied", box(70, 5, 10, 6), ""]];
  for (const [name, role, coords, registered] of rows) shapes.push({ ...newShape(shapes, role, "local", coords), name, registered, source: "虛構範例", date: "2026-12-31", accuracy: "虛構" });
  return { title: "虛構套繪案", note: "", zone: "local", shapes, lines: [{ ...newLine([], "local", [[0, -3], [50, -3]]), name: "臨路寬度" }] };
}

function Input({ id, text, value, set, placeholder, type, decimal }: { id: string; text: string; value: string; set: (v: string) => void; placeholder?: string; type?: string; decimal?: boolean }) {
  return <div><label htmlFor={id}>{text}</label><input id={id} type={type} value={value} placeholder={placeholder} maxLength={type ? undefined : 2000} inputMode={decimal ? "decimal" : undefined} autoComplete="off" onChange={e => set(e.target.value)} /></div>;
}
function Select({ id, text, value, set, options, empty, disabled }: { id: string; text: string; value: string; set: (v: string) => void; options: [string, string][]; empty?: string; disabled?: boolean }) {
  return <div><label htmlFor={id}>{text}</label><select id={id} value={value} disabled={disabled} onChange={e => set(e.target.value)}>
    {empty && <option value="">{empty}</option>}{options.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></div>;
}
const roles = Object.entries(ROLES);
const missing = (s: Shape) => [!s.source.trim() && "來源", !s.date && "圖資日期", !s.accuracy.trim() && "精度"].filter(Boolean).join("、");

function RegisteredNote({ s, area }: { s: Shape; area: number }) {
  if (!s.registered.trim()) return null;
  const n = parseArea(s.registered);
  if (n === null) return <p className="area-notes"><span className="error">登記面積請填非負數字</span></p>;
  const d = area - Number(n) / 1e6;
  return <p className="small">{Math.abs(d) < 0.005 ? "圖測與登記面積相同。" : `圖測比登記${d > 0 ? "多" : "少"} ${m2(Math.abs(d))}。登記值不變，差異請查明。`}</p>;
}

function Results({ c }: { c: OverlayCase }) {
  const name = (id: string) => label(c.shapes.find(s => s.id === id)!);
  let r;
  try { r = allocate(c); } catch (e) { return <p className="callout danger">{(e as Error).message}</p>; }
  return <>
    {r.rows.length ? <div className="scroll-x" tabIndex={0} role="region" aria-label="設施坐落各筆土地面積"><table className="t"><thead><tr><th>設施</th><th>圖測面積</th><th>坐落土地</th><th>超出土地範圍</th></tr></thead>
      <tbody>{r.rows.map(x => <tr key={x.id}><td>{name(x.id)}</td><td>{m2(x.area)}</td>
        <td>{x.parts.map(p => <div key={p.parcel}>{name(p.parcel)}　{m2(p.area)}</div>)}{!x.parts.length && "未落在任何土地上"}</td>
        <td>{x.outside > TOLERANCE ? <strong>{m2(x.outside)}</strong> : "無"}</td></tr>)}</tbody></table></div>
      : <p className="muted">加入土地與設施圖形後，這裡會列出每棟設施坐落各筆土地的面積。</p>}
    {r.overlaps.map(o => <p key={o.a + o.b} className="callout">「{name(o.a)}」與「{name(o.b)}」重疊 {m2(o.area)}，重疊處的設施會被兩筆土地各算一次，請先查明圖資。</p>)}
  </>;
}

export default function Overlay() {
  const c = useOverlayCase();
  const nav = useNavigate();
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: "" });
  const [reading, setReading] = useState<(Reading & { file: string }) | null>(null);
  const [form, setForm] = useState({ role: "parcel", crs: "", name: "", source: "", date: "", accuracy: "", points: "" });
  const [mode, setMode] = useState<"" | "line" | "area">("");
  const drawing = mode !== "";
  const [custom, setView] = useState<View | null>(null);
  const [layers, setLayers] = useState<Layer[]>([]);
  const [baseFailed, setBaseFailed] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [op, setOp] = useState<Op>("union");
  const [result, setResult] = useState<{ from: OverlayCase["shapes"]; zone: string; op: Op; ids: string[]; geometry: Multi } | null>(null);
  const put = (p: Partial<typeof form>) => setForm(f => ({ ...f, ...p }));
  const fail = (e: unknown) => setMsg({ text: (e as Error).message + "。目前內容未變更。", bad: true });

  const ready = c.zone ? c.shapes.flatMap(s => { const { geometry } = shapeOf(s, c.zone as Zone); return geometry ? [{ s, geometry }] : []; }) : [];
  // 圖形或坐標系改變後，舊的運算結果不再成立。
  const calc = result && result.zone === c.zone && result.ids.every(id => c.shapes.find(s => s.id === id)?.coords === result.from.find(s => s.id === id)?.coords) ? result : null;
  const drawn: Drawn[] = [...ready].sort((a, b) => Number(b.s.role === "parcel") - Number(a.s.role === "parcel")).map(({ s, geometry }) => ({ id: s.id, name: label(s), role: s.role, geometry }));
  if (calc) drawn.push({ id: "result", name: "", role: "result", geometry: calc.geometry });
  const lines: DrawnLine[] = c.zone ? c.lines.flatMap(l => { const { points } = lineIn(l, c.zone as Zone); return points ? [{ id: l.id, name: l.name, points }] : []; }) : [];
  const auto = fit([...ready.map(x => x.geometry), ...lines.map(l => [[l.points]])], c.zone);
  const base: Base | undefined = c.zone && c.zone !== "local" && layers.length ? { zone: c.zone, layers, onError: () => setBaseFailed(true) } : undefined;
  const view = custom || auto;
  const chosen = picked.filter(id => ready.some(x => x.s.id === id));
  const draft: Point[] = form.points.normalize("NFKC").split(/\n/).map(l => l.trim().split(/[\s,]+/)).filter(v => v.length === 2 && v.every(x => /^-?\d+(\.\d+)?$/.test(x))).map(v => [Number(v[0]), Number(v[1])]);
  const replaceOk = () => isOverlayBlank(overlayCase()) || confirm("目前的圖形會被取代，且無法復原。要繼續嗎？");
  const reset = (next: OverlayCase, text: string) => { if (isOverlayBlank(next)) lands.clear(); setOverlayCase(next); setPicked([]); setResult(null); setView(null); setLayers([]); setMode(""); setReading(null); setMsg({ text }); };

  const add = (items: { name: string; coords: Multi; source?: string }[], crs: Crs, keep: View | null = null) => {
    const zone = c.zone as Zone;
    const shapes = [...c.shapes];
    for (const item of items) {
      const s = { ...newShape(shapes, form.role as Role, crs, item.coords), name: item.name, source: item.source ?? form.source, date: form.date, accuracy: form.accuracy };
      const { error } = shapeOf(s, zone);
      if (error) throw new Error((item.name ? `「${item.name}」` : "") + error);
      shapes.push(s);
    }
    checkLimits(shapes);
    patch({ shapes });
    setView(keep);
    setMsg({ text: `已加入 ${items.length} 個圖形。` });
  };
  // 來源、日期與精度屬於該檔案，結束匯入後清空，避免誤記到下一個圖形。
  const closeFile = () => { setReading(null); put({ crs: "", source: "", date: "", accuracy: "" }); };
  const open = async (file: File) => {
    try {
      if (file.size > 10_000_000) throw new Error("檔案超過 10 MB");
      if (/\.kmz$/i.test(file.name)) throw new Error("KMZ 請先解壓縮，再選擇裡面的 KML");
      const text = await file.text();
      const r = /\.kml$/i.test(file.name) ? readKml(text) : readGeoJson(text);
      setReading({ ...r, file: file.name });
      put({ crs: r.declared || "", source: file.name });
      setMsg({ text: "" });
    } catch (e) { setReading(null); setMsg({ text: "無法讀取：" + (e as Error).message + "。", bad: true }); }
  };
  const load = async (file: File) => {
    try {
      if (file.size > 20_000_000) throw new Error("檔案超過 20 MB");
      const next = importOverlay(await file.text());
      if (replaceOk()) reset(next, `已匯入 ${next.shapes.length} 個圖形。`);
    } catch (e) { fail(e); }
  };
  const save = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([exportOverlay(c)], { type: "application/json" }));
    link.download = `地籍套繪_${new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" })}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    setMsg({ text: "已存成案件檔。檔案含圖形位置，請依機關規定保管。" });
  };
  const start = (next: "line" | "area") => { if (!drawing) setView(view); if (mode && mode !== next) put({ points: "" }); setMode(next); setMsg({ text: "" }); };
  const finish = () => {
    try {
      if (mode === "line") {
        if (c.lines.length >= MAX_SHAPES) throw new Error(`最多 ${MAX_SHAPES} 條線段`);
        const line = { ...newLine(c.lines, workCrs(c.zone as Zone), parseLine(form.points)), name: form.name.trim() };
        patch({ lines: [...c.lines, line] });
        setMsg({ text: `已記錄線段，長度 ${show(lengthOf(line.points))} 公尺。` });
      } else add([{ name: form.name.trim(), coords: parsePoints(form.points), source: layers.includes("photo") ? "依國土測繪中心航照圖點選" : "自行繪製或輸入坐標" }], workCrs(c.zone as Zone), view);
      put({ points: "", name: "" });
    } catch (e) { fail(e); }
  };
  // 繪製中即時顯示，邊界交叉等問題在完成前就先提示。
  let live = "";
  if (mode === "line" && draft.length > 1) live = `目前長度　${show(lengthOf(draft))} 公尺`;
  if (mode === "area" && draft.length > 2) try { live = "目前面積　" + m2(areaOf(parsePoints(form.points))); } catch (e) { live = (e as Error).message; }
  const go = (text: string) => {
    const zone = c.zone === "local" ? "" : c.zone;
    if (!zone) return c.zone === "local" ? "目前使用本地平面，沒有實際位置。請先把量測坐標系改為 121 或 119。" : "請先在上面選擇縣市，或在「量測設定」選擇坐標系。";
    try {
      const [x, y] = parseLatLon(text, zone);
      setBaseFailed(false); setView({ x, y, w: 200 }); setLayers(["photo", "section"]);
      document.getElementById("o-map")?.scrollIntoView();
      return "";
    } catch (e) { return (e as Error).message + "。"; }
  };
  const pick = (id: string, on: boolean) => setPicked(on ? [...picked.filter(x => x !== id), id] : picked.filter(x => x !== id));
  const move = (dx: number, dy: number, k = 1) => setView({ x: view.x + dx * view.w / 4, y: view.y + dy * view.w / 4, w: view.w * k });
  const file = (text: string, accept: string, on: (f: File) => void) => <label className="btn ghost small area-file">{text}<input type="file" accept={accept} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) on(f); }} /></label>;
  const meta = <>
    <Input id="o-source" text="圖資來源" value={form.source} set={source => put({ source })} placeholder="例 地籍圖謄本數化" />
    <Input id="o-date" text="圖資日期" type="date" value={form.date} set={date => put({ date })} />
    <Input id="o-accuracy" text="精度" value={form.accuracy} set={accuracy => put({ accuracy })} placeholder="例 1/1200、±0.5 公尺、不明" />
  </>;

  return <>
    <div className="area-tool intake no-print">
      <h1>地籍套繪量測</h1>
      <p>用地段地號找到土地，在航照上畫線量長度、畫圖形量面積，再看設施壓到哪幾筆土地。</p>
      <div className="callout"><strong>試辦階段請用虛構案件。</strong>您畫的圖形只在這個分頁的記憶體運算，不上傳，也不存入瀏覽器。量測結果只供查核，不能取代地政機關的登記或鑑界成果。</div>
      <div className="row research-tools">
        <button className="btn ghost small" onClick={() => { if (replaceOk()) reset(example(), "已載入虛構範例。"); }}>載入虛構範例</button>
        {file("開啟案件檔", ".json,application/json", f => void load(f))}
        <button className="btn ghost small" onClick={save}>存成案件檔</button>
        <button className="btn ghost small" onClick={() => window.print()}>列印圖面</button>
        <button className="btn ghost small" onClick={() => { if (isOverlayBlank(c) || confirm("清除全部圖形？清除後無法復原。")) reset({ ...emptyOverlay(), zone: c.zone }, "已清除暫存。"); }}>清除暫存</button>
      </div>
      <p role={msg.bad ? "alert" : "status"} className={msg.bad ? "callout danger" : "small"}>{msg.text}</p>

      <LandSearch onCounty={k => { if (!c.zone) patch({ zone: zoneOf(k) }); }} onFound={(name, land) => { lands.set(name, land); put({ name, role: "parcel" }); }} onGo={go} />

      <h2 id="o-map" className="anchor">二、畫圖量測</h2>
      <div className="card map-base">
        <div className="area-fields">
          <Select id="o-zone" text="量測坐標系" value={c.zone} empty="請選擇" options={(["121", "119", "local"] as const).map(z => [z, ZONES[z]])} set={v => { patch({ zone: v as Zone | "" }); setView(null); setMode(""); put({ points: "" }); }} />
          <Input id="o-title" text="案件代稱" value={c.title} set={title => patch({ title })} placeholder="例 虛構案件甲" />
          <Input id="o-note" text="備註" value={c.note} set={note => patch({ note })} />
        </div>
        <p className="small">選了縣市會自動帶入坐標系。臺灣本島用 121，澎湖、金門、馬祖用 119。只有尺寸、沒有實際位置時選本地平面。</p>
        {c.zone && c.zone !== "local" && <><div className="row"><strong>官方底圖</strong>{(["photo", "section"] as const).map(k => <label className="area-check" key={k}><input type="checkbox" checked={layers.includes(k)} onChange={e => { setBaseFailed(false); setLayers((["photo", "section"] as const).filter(x => x === k ? e.target.checked : layers.includes(x))); }} /> {LAYERS[k].name}</label>)}</div>
          <p className="small">開啟後，瀏覽器會向內政部國土測繪中心要目前畫面範圍的圖片，該中心會知道您查看的位置。您畫的圖形和案件內容不會送出。</p></>}
        {baseFailed && <p className="callout" role="status">底圖載入失敗，可能是網路受限或官方服務暫停。量測功能不受影響。</p>}
      </div>
      <div className="row map-draw">
        <button className="btn" aria-pressed={mode === "line"} disabled={!c.zone} onClick={() => start("line")}>量長度（畫線段）</button>
        <button className="btn" aria-pressed={mode === "area"} disabled={!c.zone} onClick={() => start("area")}>量面積（畫圖形）</button>
        {drawing && <><button className="btn ghost small" disabled={!form.points.trim()} onClick={() => put({ points: form.points.trimEnd().split("\n").slice(0, -1).join("\n") })}>退回一點</button>
          <button className="btn ghost small" onClick={() => { put({ points: "" }); setMode(""); }}>取消</button></>}
      </div>
      {!c.zone && <p className="small">先選縣市或坐標系，才能開始畫。</p>}
      {drawing && <div className="callout info" role="status">{mode === "line" ? "沿著要量的路線依序點選。" : "沿著邊界依序點選每個轉角，不必點回起點。"}靠近既有轉角會自動對齊，按住拖曳可移動地圖。{live && <strong className="live">{live}</strong>}</div>}
      <ParcelMap shapes={drawn} view={view} base={base} draft={drawing ? draft : []} closed={mode !== "line"} lines={lines} onPan={(dx, dy) => setView({ ...view, x: view.x + dx, y: view.y + dy })} onPick={drawing ? p => {
        const near = [...ready.flatMap(x => x.geometry.flat(2)), ...lines.flatMap(l => l.points)].map(q => ({ q, d: Math.hypot(q[0] - p[0], q[1] - p[1]) })).sort((a, b) => a.d - b.d)[0];
        const [x, y] = near && near.d < view.w * 0.015 ? near.q : p.map(v => Math.round(v * 100) / 100);
        put({ points: (form.points.trimEnd() ? form.points.trimEnd() + "\n" : "") + `${x}, ${y}` });
      } : undefined} />
      {base && <p className="small muted">底圖來源　內政部國土測繪中心國土測繪圖資服務雲。航照年份見圖上浮水印，航照與地籍的位置可能有落差。</p>}
      <div className="row map-tools">{([["放大", () => move(0, 0, 0.7)], ["縮小", () => move(0, 0, 1 / 0.7)], ["←", () => move(-1, 0), "往西移"], ["→", () => move(1, 0), "往東移"], ["↑", () => move(0, 1), "往北移"], ["↓", () => move(0, -1), "往南移"], ["顯示全部", () => setView(drawing ? auto : null)]] as [string, () => void, string?][]).map(([text, go, aria]) =>
        <button key={text} className="btn ghost small" aria-label={aria} onClick={go}>{text}</button>)}</div>
      <div className="chips map-legend">{roles.map(([k, name]) => <span key={k}><i className={"shape " + k} />{name}</span>)}<span><i className="measure-key" />線段</span>{calc && <span><i className="shape result" />運算結果</span>}</div>

      {drawing && <section className="card draw-form"><h3>{mode === "line" ? "記錄這條線段" : "記錄這個圖形"}</h3>
        <div className="area-fields"><Input id="o-name" text="名稱" value={form.name} set={name => put({ name })} placeholder={mode === "line" ? "例 退縮距離" : "例 測試段 200-1、申請資材室"} />
          {mode === "area" && <Select id="o-role" text="類別" value={form.role} options={roles} set={role => put({ role })} />}</div>
        <details><summary>改用輸入坐標，或修正點的位置</summary>
          <label htmlFor="o-points">每行一點，先東西向 X，再南北向 Y，單位公尺</label>
          <textarea id="o-points" rows={5} value={form.points} placeholder={c.zone === "local" ? "0, 0\n10, 0\n10, 10\n0, 10" : "250000, 2655000\n250010, 2655000\n…"} onChange={e => put({ points: e.target.value })} /></details>
        <button className="btn" disabled={draft.length < (mode === "line" ? 2 : 3)} onClick={finish}>{mode === "line" ? "完成線段" : "完成圖形"}</button>
      </section>}

      <details className="card" open={!!reading || undefined}><summary>有圖檔？從 GeoJSON 或 KML 加入圖形</summary>
        {!c.zone ? <p>請先選擇量測坐標系。</p> : <>
          <p>{file("選擇圖檔", ".geojson,.json,.kml,application/geo+json", f => void open(f))}</p>
          {reading && <div className="callout info">
            <p><strong>{reading.file}</strong>　讀到 {reading.items.length} 個面{reading.skipped > 0 && `，另有 ${reading.skipped} 個點、線或空白項目未採用`}。</p>
            <div className="area-fields"><Select id="o-frole" text="圖形類別" value={form.role} options={roles} set={role => put({ role })} />{meta}</div>
            <Select id="o-crs" text={reading.declared ? "檔案坐標系（依檔案標示或格式規範）" : "檔案沒有標示坐標系，請向圖資單位確認後選擇"} value={form.crs} empty="請選擇" disabled={!!reading.declared} options={Object.entries(CRS).map(([k, v]) => [k, v.name])} set={crs => put({ crs })} />
            {form.crs && <p className="small">轉換方法　{CRS[form.crs as Crs].method}</p>}
            <div className="row"><button className="btn small" disabled={!form.crs} onClick={() => { try { add(reading.items, form.crs as Crs); closeFile(); } catch (e) { fail(e); } }}>加入 {reading.items.length} 個圖形</button>
              <button className="btn ghost small" onClick={closeFile}>取消</button></div>
          </div>}
        </>}
      </details>

      {c.lines.length > 0 && <><h2>線段長度</h2><section className="card"><ul className="line-list">{c.lines.map(l => { const { points, error } = c.zone ? lineIn(l, c.zone) : { points: null, error: "尚未選擇量測坐標系" }; return <li key={l.id}>
        <label className="sr-only" htmlFor={"l." + l.id}>線段名稱</label><input id={"l." + l.id} value={l.name} placeholder={"線段 " + l.id.slice(1)} maxLength={2000} onChange={e => patch({ lines: c.lines.map(x => x.id === l.id ? { ...x, name: e.target.value } : x) })} />
        <strong>{points ? show(lengthOf(points)) + " 公尺" : "未量測：" + error}</strong>
        <button className="btn ghost small" aria-label={"刪除" + (l.name || "線段 " + l.id.slice(1))} onClick={() => patch({ lines: c.lines.filter(x => x.id !== l.id) })}>刪除</button></li>; })}</ul></section></>}

      <h2>三、圖形面積</h2>
      {!c.shapes.length && <p className="muted">尚未加入圖形。</p>}
      {c.shapes.map(s => {
        const { geometry, error } = c.zone ? shapeOf(s, c.zone) : { geometry: null, error: "尚未選擇量測坐標系" };
        const at = "s." + s.id;
        return <section className="card overlay-shape" key={s.id} aria-label={label(s)}>
          <div className="row"><label className="area-check"><input type="checkbox" disabled={!geometry} checked={chosen.includes(s.id)} onChange={e => pick(s.id, e.target.checked)} /> 選取運算</label>
            <strong>{geometry ? "圖測 " + m2(areaOf(geometry)) : ""}</strong><div className="spacer" />
            <button className="btn ghost small" aria-label={"刪除" + label(s)} onClick={() => { if (confirm(`刪除「${label(s)}」？`)) patch({ shapes: c.shapes.filter(x => x.id !== s.id) }); }}>刪除</button></div>
          {error && <p className="callout danger">未納入量測：{error}</p>}
          <div className="area-fields"><Input id={at + ".name"} text="名稱" value={s.name} set={name => patchShape(s.id, { name })} />
            <Select id={at + ".role"} text="類別" value={s.role} options={roles} set={role => patchShape(s.id, { role: role as Role })} />
            {s.role === "parcel" && <Input id={at + ".registered"} text="登記面積（平方公尺）" decimal value={s.registered} set={registered => patchShape(s.id, { registered })} />}</div>
          {s.role === "parcel" && geometry && <RegisteredNote s={s} area={areaOf(geometry)} />}
          <details><summary>圖資來源、日期與坐標系{missing(s) && <span className="tag warn">未填{missing(s)}</span>}</summary>
            <div className="area-fields"><Input id={at + ".source"} text="圖資來源" value={s.source} set={source => patchShape(s.id, { source })} />
              <Input id={at + ".date"} text="圖資日期" type="date" value={s.date} set={date => patchShape(s.id, { date })} />
              <Input id={at + ".accuracy"} text="精度" value={s.accuracy} set={accuracy => patchShape(s.id, { accuracy })} /></div>
            <p className="small">原始坐標系　{CRS[s.crs].name}<br />轉換方法　{CRS[s.crs].method}</p></details>
        </section>;
      })}

      {c.shapes.length > 1 && <section className="card"><h2>四、重疊運算</h2>
        <p className="small">先在清單勾選至少兩個圖形。扣除時，最先勾選的圖形是被扣除者。</p>
        <div className="area-fields"><Select id="o-op" text="運算方式" value={op} options={Object.entries(OPS)} set={v => setOp(v as Op)} /></div>
        <p>{chosen.length ? "已選　" + chosen.map(id => label(c.shapes.find(s => s.id === id)!)).join(op === "difference" ? " － " : "、") : "尚未選取圖形"}</p>
        <button className="btn small" disabled={chosen.length < 2} onClick={() => { try {
          setResult({ from: c.shapes, zone: c.zone, op, ids: chosen, geometry: combine(op, chosen.map(id => ready.find(x => x.s.id === id)!.geometry)) }); setMsg({ text: "" });
        } catch (e) { fail(e); } }}>計算</button>
        <div role="status">{calc && <><p className="area-status"><strong>{OPS[calc.op].slice(0, 2)}面積　{m2(areaOf(calc.geometry))}</strong></p>
          <p className="small">{calc.ids.map(id => label(c.shapes.find(s => s.id === id)!)).join(calc.op === "difference" ? " － " : "、")}</p></>}</div>
        {calc && calc.geometry.length > 0 && <button className="btn ghost small" onClick={() => { try {
          const shapes = [...c.shapes, { ...newShape(c.shapes, "other", workCrs(c.zone as Zone), calc.geometry), name: OPS[calc.op].slice(0, 2) + "結果", source: "由圖形運算產生：" + calc.ids.map(id => label(c.shapes.find(s => s.id === id)!)).join("、").slice(0, 1900) }];
          checkLimits(shapes); patch({ shapes }); setResult(null); setMsg({ text: "已把運算結果存成新圖形，類別為其他參考。" });
        } catch (e) { fail(e); } }}>把結果存成新圖形</button>}
      </section>}

      <section className="card research-head"><h2>設施坐落各筆土地面積</h2>
        <Results c={c} />
        <button className="btn small" disabled={!ready.some(x => x.s.role === "parcel")} onClick={() => {
          if (!isBlank(areaCase()) && !confirm("「設施占地比例試算」目前填寫的內容會被取代。要繼續嗎？")) return;
          try { setAreaCase(toAreaCase(c, lands)); nav("/area-check"); } catch (e) { fail(e); }
        }}>帶到設施占地比例試算 →</button>
        <p className="small">帶入後，圖測面積會放在圖測欄，登記面積保留您填的數值，地籍欄位和要計入的面積仍須自行填寫。<Link to="/area-check">直接開啟試算</Link></p>
      </section>
    </div>
    <PrintMap c={c} drawn={drawn} lines={lines} view={auto} base={base} calc={calc && `${OPS[calc.op].slice(0, 2)}　${calc.ids.map(id => label(c.shapes.find(s => s.id === id)!)).join(calc.op === "difference" ? " － " : "、")}　${m2(areaOf(calc.geometry))}`} />
  </>;
}

function PrintMap({ c, drawn, lines, view, calc, base }: { base?: Base; lines: DrawnLine[]; c: OverlayCase; drawn: Drawn[]; view: View; calc: string | null }) {
  const cell = (s: string): ReactNode => s.trim() || "未填";
  return <section className="area-print" aria-hidden>
    <p className="print-title">地籍套繪量測圖</p>
    <p>案件　{cell(c.title)}　　列印日　{cnDate(today())}<br />量測坐標系　{c.zone ? ZONES[c.zone] : "未選擇"}<br />備註　{c.note.trim() || "—"}</p>
    <ParcelMap shapes={drawn} lines={lines} view={view} base={base} />
    <div className="map-legend chips">{roles.map(([k, name]) => <span key={k}><i className={"shape " + k} />{name}</span>)}</div>
    <p>北方為坐標北，圖面未按固定比例尺列印，請依圖上比例尺判讀。{base && "底圖來源為內政部國土測繪中心國土測繪圖資服務雲，僅供對位參考。"}</p>
    <h2>圖形與圖資</h2>
    <table className="t"><thead><tr>{["圖形", "類別", "圖測（平方公尺）", "登記（平方公尺）", "來源", "日期", "精度", "原始坐標系"].map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{c.shapes.map(s => { const g = c.zone && shapeOf(s, c.zone).geometry; return <tr key={s.id}><td>{label(s)}</td><td>{ROLES[s.role]}</td><td>{g ? show(areaOf(g)) : "未量測"}</td><td>{s.role === "parcel" ? cell(s.registered) : "—"}</td>
        <td>{cell(s.source)}</td><td>{cell(cnDate(s.date))}</td><td>{cell(s.accuracy)}</td><td>{CRS[s.crs].name}</td></tr>; })}</tbody></table>
    {lines.length > 0 && <><h2>線段長度</h2><ul>{lines.map(l => <li key={l.id}>{l.name.trim() || "線段 " + l.id.slice(1)}　{show(lengthOf(l.points))} 公尺</li>)}</ul></>}
    <h2>設施坐落各筆土地面積</h2>
    <Results c={c} />
    {calc && <p>圖形運算　{calc}</p>}
    <p>{[...new Set(c.shapes.map(s => s.crs))].map(k => <span key={k}>{CRS[k].name}：{CRS[k].method}<br /></span>)}</p>
    <p>非官方工具，量測結果供承辦人查核，不能取代登記面積、地籍圖謄本或鑑界成果。</p><p className="sign"><span>承辦人</span><span>複核</span><span>主管</span></p>
  </section>;
}
