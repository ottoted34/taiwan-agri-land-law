import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnnexCard, AnnexNotice } from "../components/Annex";
import { ErrorBox, Loading, useAsync } from "../components/ui";
import { findAnnex, keyLines } from "../lib/annex";
import { getAnnexes } from "../lib/data";
import { hasPrivateData, privateWarning } from "../lib/privacy";
import { contains } from "../lib/research";

const QUICK = ["資材室", "農機具室", "管理室", "溫室", "網室", "集貨場", "加工室", "冷藏庫", "菇寮", "曬場", "農路", "圍牆", "雞舍", "豬舍", "魚塭"];
export default function Annexes() {
  const d = useAsync(getAnnexes, []);
  const [sp, setSp] = useSearchParams();
  const q = sp.get("q") || "", annex = Number(sp.get("annex") || 0);
  const [input, setInput] = useState(q);
  useEffect(() => setInput(q), [q]);
  const set = (next: Record<string, string>) => setSp(Object.fromEntries(Object.entries({ q, annex: annex ? String(annex) : "", ...next }).filter(([, v]) => v)), { replace: true });
  if (d.error) return <ErrorBox msg={d.error} />;
  if (!d.data) return <Loading what="附表" />;
  const data = d.data;
  const scope = { ...data, items: data.items.filter(i => !annex || i.annex === annex) };
  const found = q.trim() ? findAnnex(scope, q, 50) : [];
  // 名稱沒有命中時，改查條件與用地文字
  const hits = found.length ? found : scope.items.filter(i => contains([i.category, i.name, i.rule, i.land].join(" "), q)).map(item => ({ item, word: q, lines: keyLines(item, q) }));
  return <>
    <h1>設施附表速查</h1>
    <p>查面積、高度、條件和可申請用地。</p>
    <div className="searchbox"><input type="search" aria-label="查設施" placeholder="例如　資材室、雞舍、冷藏庫" value={input}
      onChange={e => { setInput(e.target.value); if (!hasPrivateData(e.target.value)) set({ q: e.target.value }); }} /></div>
    {hasPrivateData(input) && <p role="alert" className="callout danger">{privateWarning}</p>}
    {!q && <div className="chips" style={{ margin: "10px 0" }}>{QUICK.map(k => <button key={k} className="chip" aria-pressed={q === k} onClick={() => set({ q: k, annex: "" })}>{k}</button>)}</div>}
    <div className="row search-scope" style={{ margin: "12px 0" }}><label>附表　<select value={annex || ""} onChange={e => set({ annex: e.target.value })}>
      <option value="">全部附表</option>{data.annexes.map(a => <option key={a.annex} value={a.annex}>{a.title.replace(/分類別規定/, "").replace("：", " ")}</option>)}
    </select></label><span role="status">{hits.length} 項</span></div>
    {hits.length === 0 && <p>附表沒有相符的細目。可清除文字後選擇常用設施，或開啟官方附表查閱。</p>}
    <section className="card">{hits.map(h => <AnnexCard key={h.item.id} data={data} hit={h} open={hits.length === 1} />)}</section>
    <AnnexNotice data={data} />
  </>;
}
