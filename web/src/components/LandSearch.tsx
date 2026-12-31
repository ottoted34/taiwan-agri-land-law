import { useEffect, useRef, useState } from "react";
import type { Land } from "../lib/overlay";
import { updateShelf, useShelf } from "../lib/library";
import { COUNTIES, landNo8, listSections, listTowns, officialUrl, type Option } from "../lib/landsearch";

/** 地段清單取自官方開放代碼。地號只會寫進使用者自行點開的官方網址。 */
export default function LandSearch({ onCounty, onFound, onGo }: { onCounty: (county: string) => void; onFound: (name: string, land: Land) => void; onGo: (text: string) => string }) {
  // 記住上次的縣市與鄉鎮。沒有紀錄時用常用縣市。地段與地號不保存。
  const shelf = useShelf(), last = useRef(shelf.area || [COUNTIES.find(c => c[1] === shelf.county)?.[0] || "", ""]).current;
  const [county, setCounty] = useState(last[0]);
  const [town, setTown] = useState(last[1]);
  const [section, setSection] = useState("");
  const [no, setNo] = useState("");
  const [towns, setTowns] = useState<Option[]>([]);
  const [sections, setSections] = useState<Option[]>([]);
  const [state, setState] = useState("");
  const [place, setPlace] = useState("");
  const [error, setError] = useState("");
  // 快速改選時，較晚回來的舊清單不得覆蓋新選擇。
  const turn = useRef(0);
  useEffect(() => () => { turn.current++; }, []);
  const load = async (get: () => Promise<Option[]>, put: (rows: Option[]) => void) => {
    const mine = ++turn.current;
    setState("讀取官方清單中…");
    try { const rows = await get(); if (mine === turn.current) { put(rows); setState(""); } }
    catch { if (mine === turn.current) setState("無法讀取官方清單，可能是網路受限。請重新選擇，或直接到官方地圖查詢後貼回經緯度。"); }
  };
  useEffect(() => {
    if (!last[0]) return;
    onCounty(last[0]);
    void load(() => listTowns(last[0]), setTowns).then(() => { if (last[1]) void load(() => listSections(last[0], last[1]), setSections); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  let url = "", wrong = "";
  if (no.trim()) try { url = officialUrl(county, section, no); } catch (e) { wrong = (e as Error).message; }
  // 地段地號一填好就帶到圖形名稱，不必等開啟官方地圖。
  const found = useRef(onFound);
  found.current = onFound;
  useEffect(() => {
    if (!url) return;
    const name = sections.find(s => s[0] === section)?.[1] || "", n8 = landNo8(no);
    found.current(`${name} ${no.trim()}`, { county: COUNTIES.find(c => c[0] === county)![1], town: towns.find(t => t[0] === town)?.[1] || "", section: name, parent: n8.slice(0, 4), child: n8.slice(4) === "0000" ? "" : n8.slice(4) });
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  const select = (id: string, text: string, value: string, options: Option[], on: (v: string) => void, code = false) => <div><label htmlFor={id}>{text}</label>
    <select id={id} value={value} disabled={!options.length} onChange={e => on(e.target.value)}><option value="">請選擇</option>{options.map(([k, n]) => <option key={k} value={k}>{code ? `${n}（${k}）` : n}</option>)}</select></div>;
  return <section className="card"><h2>一、用地段地號找土地</h2>
    <div className="area-fields four">
      {select("l-county", "縣市", county, COUNTIES, v => { setCounty(v); setTown(""); setSection(""); setTowns([]); setSections([]); turn.current++; setState(""); updateShelf({ area: v ? [v, ""] : undefined }); if (v) { onCounty(v); void load(() => listTowns(v), setTowns); } })}
      {select("l-town", "鄉鎮市區", town, towns, v => { setTown(v); setSection(""); setSections([]); updateShelf({ area: [county, v] }); if (v) void load(() => listSections(county, v), setSections); })}
      {select("l-section", "地段", section, sections, setSection, true)}
      <div><label htmlFor="l-no">地號</label><input id="l-no" value={no} autoComplete="off" placeholder="例 200 或 200-1" onChange={e => setNo(e.target.value)} /></div>
    </div>
    <p role="status" className="small">{state || wrong}</p>
    <div className="row">{url ? <a className="btn" href={url} target="_blank" rel="noopener noreferrer">在官方地圖標出這筆土地 ↗</a>
      : <button className="btn" disabled>在官方地圖標出這筆土地 ↗</button>}</div>
    <ol className="land-steps">
      <li>按上面的按鈕，官方地圖會用紅色標出這筆土地，並顯示周圍的地號界線。</li>
      <li>在官方地圖的土地上按<strong>滑鼠右鍵</strong>，選「點查詢」，複製「經緯度WGS84」那一行。這一步建議用電腦操作。</li>
      <li>貼到下面，這裡的套繪圖就會跳到同一個位置。</li>
    </ol>
    <div className="row land-go"><label htmlFor="o-go">貼上經緯度</label><input id="o-go" value={place} placeholder="例 120.634131,24.153282" autoComplete="off" onChange={e => { setPlace(e.target.value); setError(""); }} onKeyDown={e => { if (e.key === "Enter" && place.trim()) setError(onGo(place)); }} />
      <button className="btn" disabled={!place.trim()} onClick={() => setError(onGo(place))}>到這個位置並開啟航照</button></div>
    {error && <p role="alert" className="callout danger">{error}</p>}
    <p className="small muted">選擇縣市、鄉鎮時，會向內政部國土測繪中心讀取清單。地號只有在您按下按鈕開啟官方網站時才會送給該中心。官方地籍圖僅供位置示意，界址以地政事務所鑑界為準。</p>
  </section>;
}
