import { useCallback, useMemo, useState } from "react";
import ListTool, { Table } from "../components/ListTool";
import { Choice, Notice, Text, type Message } from "../components/Tool";
import { ExtLink } from "../components/ui";
import { CENSUS, censusTotals, checkCensus, loadBase, pctText, type Base } from "../lib/census";
import { clean, micro } from "../lib/disaster";
import { COUNTIES } from "../lib/landsearch";
import { useShelf } from "../lib/library";
import { blankRow, emptyList, ha, type Cell, type ListCase } from "../lib/listcase";
import { censusStore as store, disasterStore } from "../lib/toolStores";

const n0 = (n: number) => Math.round(n).toLocaleString("zh-TW");
function sample(): ListCase {
  const c = emptyList(CENSUS), rows: Cell[] = [{ village: "虛構一里", season: "一期作", crop: "南瓜", planted: "12", harvested: "11.5", yield: "12500", last: "11" }, { village: "虛構二里", season: "一期作", crop: "南瓜", planted: "9", harvested: "9.5", yield: "12000", last: "5" }, { village: "虛構一里", season: "一期作", crop: "苦瓜", planted: "0", last: "3" }];
  return { ...c, title: "虛構農情調查", settings: { ...c.settings, period: "虛構年期" }, rows: rows.map((r, i) => ({ ...blankRow(CENSUS, []), ...r, id: "r" + (i + 1) })) };
}
export default function Census() {
  const disaster = disasterStore.use(), { county: mine = "" } = useShelf();
  const [county, setCounty] = useState(mine), [town, setTown] = useState(""), [base, setBase] = useState<{ year: string; name: string; rows: Base[] } | null>(null), [msg, setMsg] = useState<Message>({ text: "" }), [busy, setBusy] = useState(false);
  const damaged = useMemo(() => { const m = new Map<string, bigint>(); for (const r of disaster.rows) { const k = clean(r.village) + "|" + clean(r.found || r.crop); m.set(k, (m.get(k) || 0n) + (micro(r.declared) || 0n)); } return m; }, [disaster]);
  const check = useCallback((x: ListCase) => {
    const out = checkCensus(x);
    for (const r of x.rows) { const d = damaged.get(clean(r.village) + "|" + clean(r.crop)), p = micro(r.planted); if (d && p !== null && d > p * 10_000n) out.set(r.id, [...(out.get(r.id) || []), `災害申報 ${ha(Number(d) / 1e10)} 公頃，大於農情種植面積`]); }
    return out;
  }, [damaged]);
  const load = async () => {
    const name = clean(county + town); setBusy(true); setMsg({ text: "讀取官方資料中，約需半分鐘…" });
    try { const r = await loadBase(name, n => setMsg({ text: `讀取官方資料中，已看過約 ${n.toLocaleString("zh-TW")} 筆…` })); setBase(r.rows.length ? { ...r, name } : null); setMsg(r.rows.length ? { text: `已帶入 ${name} ${r.year} 年資料 ${r.rows.length} 筆。` } : { text: `官方資料找不到「${name}」，請核對鄉鎮市區全名。`, bad: true }); }
    catch { setMsg({ text: "無法讀取官方資料，可能是網路受限。可改用清冊的「上期種植面積」比對。", bad: true }); }
    setBusy(false);
  };
  return <><ListTool spec={CENSUS} store={store} check={check} sample={sample} printCols={["village", "season", "crop", "planted", "harvested", "yield", "last"]} summary={r => `${r.village || "未填村里"}　${r.crop || "未填作物"}　${r.season}`} status={r => <span className="tag neutral">{r.planted || "—"} 公頃</span>}
    top={<details><summary>帶入農業部去年的鄉鎮統計來比對</summary><div className="area-fields"><Choice id="n-county" label="縣市" value={county} empty="請選擇" options={COUNTIES.map(c => [c[1], c[1]] as const)} set={setCounty} /><Text id="n-town" label="鄉鎮市區" value={town} set={setTown} placeholder="例 外埔區" /></div>
      <button className="btn small" disabled={busy || !county || !town.trim()} onClick={() => void load()}>讀取官方統計</button><Notice msg={msg} /><p className="small muted">資料來自農業部<ExtLink href="https://data.gov.tw/dataset/7302">農情調查開放資料</ExtLink>，由瀏覽器直接下載後在本機比對，不會送出您填的內容。這份資料不含水稻。</p></details>}
    bottom={x => { const t = censusTotals(x.rows, base?.rows); return t.length > 0 && <section className="card research-head"><h2>四、全區統計</h2><Table label="全區統計" head={["期作", "作物", "里數", "種植（公頃）", "收穫（公頃）", "平均每公頃收量（公斤）", "總收量（公斤）", ...(base ? [`${base.year} 年種植`, "增減"] : [])]}
      rows={t.map(r => [r.season || "—", r.crop, r.villages, ha(r.planted), ha(r.harvested), r.avg === null ? "—" : n0(r.avg), r.output === null ? `尚缺 ${r.missing} 筆單位收量` : r.output ? n0(r.output) : "—", ...(base ? [r.base ? ha(r.base.planted) : "—", pctText(r.diff)] : [])])} />
      {[...checkCensus(x).values()].some(m => m.some(t => t.startsWith("同里同期作"))) && <p className="area-notes"><span className="warn">清冊有同里、同期作、同作物的重複回報，上表會重複加總。請先核對並刪除多餘的一筆。</span></p>}
      <p className="small">平均收量以收穫面積加權計算。{base && `比較基準為 ${base.name} ${base.year} 年官方統計。`}</p></section>; }} />
    <div className="area-tool intake no-print"><p className="small muted">這裡只整理數字和找出疑點。作物代碼、調查時間與上傳仍依農情報告資源網及當期公文辦理。災害發生時，可和<a href="#/disaster">災害勘查</a>的申報面積交叉核對。</p></div></>;
}
