import { useState } from "react";
import { Link } from "react-router-dom";
import CheckRow from "../components/CheckRow";
import DraftList from "../components/DraftList";
import TaichungPanel from "../components/TaichungPanel";
import { CaseBar, Choice, Memory, Notice, Text, type Message } from "../components/Tool";
import { ErrorBox, ExtLink, Loading, useAsync } from "../components/ui";
import { annexTitle } from "../lib/annex";
import { checkArea, parcelName, parseArea, showArea, showPercent } from "../lib/area";
import { areaCase } from "../lib/areaStore";
import { today } from "../lib/caseFile";
import { getAnnexes, getLaw } from "../lib/data";
import { checkCaseDates, cnDate } from "../lib/gov";
import {
  annexOf, areaFacts, badNumbers, cite, compare, conflicts, drafts, emptyPermit, GROUPS, itemsFor, loadPermit, machineArea, materialLimit, materialNeed, newMachine, newMaterial, passRest, readVersion, REVIEWED, REVIEWED_ON, savePermit, saveVersion, summary, VERDICTS,
  type Entry, type Group, type PermitCase, 
} from "../lib/permit";
import { useShelf } from "../lib/library";
import { rules } from "../lib/review";
import { roc } from "../lib/text";
import { emptySurvey } from "../lib/survey";
import { permitStore as store, surveyStore } from "../lib/toolStores";

const patch = (p: Partial<PermitCase>) => store.set({ ...store.get(), ...p });
const patchEntry = (id: string, p: Partial<Entry>) => patch({ entries: store.get().entries.map(e => e.id === id ? { ...e, ...p } : e) });
const m2 = (n: number) => n.toLocaleString("zh-TW", { maximumFractionDigits: 2 }) + " 平方公尺";

function sample(): PermitCase {
  const c = emptyPermit();
  const set: Record<string, Partial<Entry>> = {
    "plan-1": { verdict: "ok", evidence: "經營計畫第 1 項" }, "doc-4": { verdict: "ok", evidence: "配置圖 1/500" },
    "plan-2": { verdict: "fix", evidence: "計畫僅載確有必要", action: "請說明現有存放處所及不足情形，並附資材清單與分區圖" },
    fact: { verdict: "check", action: "確認現況作物及種植面積" }, scale: { verdict: "check", action: "申請面積大於清單推算，請申請人說明走道與作業空間" },
  };
  return { ...c, title: "虛構案件乙", place: "測試段 0012-0001 地號", annexItem: "1-13", facility: "農業資材室", received: "2026-12-01", land: "3000", existing: "0", applied: "45", height: "3",
    materials: [{ ...newMaterial([]), name: "肥料（虛構）", count: "40", length: "0.8", width: "0.5", layers: "5" }], entries: c.entries.map(e => ({ ...e, ...set[e.id] })) };
}

function Sizes({ c }: { c: PermitCase }) {
  const isMachine = c.annexItem === "1-6", isMaterial = c.annexItem === "1-13", limit = materialLimit(c.land), need = materialNeed(c.materials), machine = machineArea(c.machines);
  const val = (t: string) => { const n = parseArea(t); return n === null ? 0 : Number(n) / 1e6; }, total = badNumbers(c).length ? 0 : val(c.existing) + val(c.applied);
  return <>
    <div className="area-fields"><Text id="p-zones" label="分區長寬及作業空間" value={c.zones} set={zones => patch({ zones })} rows={3} placeholder="例 肥料區 3×2、走道 1×5" />
      <Text id="p-capacity" label="既有可用容量" value={c.capacity} set={capacity => patch({ capacity })} rows={3} placeholder="例 現有倉庫可放多少、為何不足" /></div>
    {isMaterial && <>
      <h3>資材清單（以高峰期一次存放量填寫）</h3>
      {c.materials.map(r => { const set = (p: object) => patch({ materials: c.materials.map(x => x.id === r.id ? { ...x, ...p } : x) }); return <div className="area-fields list-row" key={r.id}>
        <Text id={r.id + "n"} label="品名" value={r.name} set={name => set({ name })} /><Text id={r.id + "c"} label="數量" decimal value={r.count} set={count => set({ count })} />
        <Text id={r.id + "l"} label="每件長（公尺）" decimal value={r.length} set={length => set({ length })} /><Text id={r.id + "w"} label="每件寬（公尺）" decimal value={r.width} set={width => set({ width })} />
        <Text id={r.id + "h"} label="堆疊層數" decimal value={r.layers} set={layers => set({ layers })} /><button className="btn ghost small" aria-label={"刪除" + (r.name || "這一項資材")} onClick={() => patch({ materials: c.materials.filter(x => x.id !== r.id) })}>刪除</button></div>; })}
      <button className="btn ghost small" onClick={() => patch({ materials: [...c.materials, newMaterial(c.materials)] })}>＋ 新增資材</button>
      <p role="status">清單占地合計 {m2(need.area)}，未含走道及作業空間{need.skipped > 0 && `，另有 ${need.skipped} 項資料不全未計`}。{limit && <>附表換算上限 {m2(limit.area)}。{limit.note}</>}{limit && total > limit.area && <strong>既有加申請 {m2(total)}，超過換算上限，請核對。</strong>}</p></>}
    {isMachine && <>
      <h3>農機具清單（含附掛犁具邊緣）</h3>
      {c.machines.map(r => { const set = (p: object) => patch({ machines: c.machines.map(x => x.id === r.id ? { ...x, ...p } : x) }); return <div className="area-fields list-row" key={r.id}>
        <Text id={r.id + "n"} label="名稱" value={r.name} set={name => set({ name })} /><Text id={r.id + "c"} label="數量" decimal value={r.count} set={count => set({ count })} />
        <Text id={r.id + "l"} label="長（公尺）" decimal value={r.length} set={length => set({ length })} /><Text id={r.id + "w"} label="寬（公尺）" decimal value={r.width} set={width => set({ width })} />
        <div><label className="area-check"><input type="checkbox" checked={r.own} onChange={e => set({ own: e.target.checked })} /> 自有</label><label className="area-check"><input type="checkbox" checked={r.permit} onChange={e => set({ permit: e.target.checked })} /> 有使用證</label></div>
        <button className="btn ghost small" aria-label={"刪除" + (r.name || "這一項農機具")} onClick={() => patch({ machines: c.machines.filter(x => x.id !== r.id) })}>刪除</button></div>; })}
      <button className="btn ghost small" onClick={() => patch({ machines: [...c.machines, newMachine(c.machines)] })}>＋ 新增農機具</button>
      <p role="status">投影面積合計 {m2(machine.projected)} × 2.5 ＝ {m2(machine.base)}{machine.skipped > 0 && `。另有 ${machine.skipped} 項非自有、無使用證或尺寸不全，未計入`}。{machine.base > 0 && total > machine.base && <strong>既有加申請 {m2(total)}，超過換算面積，請核對。</strong>}</p></>}
    {!isMachine && !isMaterial && <p className="muted">選「農業資材室」或「農機具室」時，這裡可列清單換算面積。</p>}
    <p className="small muted">推算值只供向申請人追問，不會更改申請面積，也不能單獨作為否准理由。</p>
  </>;
}

export default function PermitReview() {
  const raw = store.use(), preferred = useShelf().county;
  // 沒有指定時沿用本機的常用縣市。
  const c = { ...raw, county: raw.county || (preferred === "臺中市" ? preferred : "") };
  const d = useAsync(() => Promise.all([getLaw(rules.permit), getAnnexes()]), []);
  const [msg, setMsg] = useState<Message>({ text: "" });
  const [label, setLabel] = useState("");
  const [only, setOnly] = useState(false);
  if (d.error) return <ErrorBox msg={d.error} />;
  if (!d.data) return <Loading what="法規與附表" />;
  const [law, annexes] = d.data, annex = annexOf(c), chosen = annexes.items.find(i => i.id === c.annexItem), items = itemsFor(annex), s = summary(c), text = drafts(c), bad = badNumbers(c) as string[], dates = checkCaseDates(c.received, c.visited, today());
  const bring = () => {
    const a = areaCase(), r = checkArea(a).result;
    if (!r) return setMsg({ text: "「設施占地比例試算」還沒有完整結果，請先完成試算。", bad: true });
    const plain = (n: bigint) => String(Number(n) / 1e6);
    const place = a.parcels.filter(p => p.inScope).map(parcelName).join("、");
    // 試算的既有設施含所有項目，不能當成同項目既有面積。
    patch({ title: c.title || a.title, place: c.place || place, land: plain(r.base), applied: plain(r.applied),
      areaNote: `土地 ${showArea(r.base)}，既有 ${showArea(r.existing)}，本次 ${showArea(r.applied)}，合計 ${showArea(r.total)}，占 ${showPercent(r.total, r.base)}。${r.status === "pending" ? "適用基準待確認。" : `所填上限 ${a.limit}%，依據 ${a.basis.trim() || "未填"}。`}` });
    setMsg({ text: r.existing > 0n ? "已帶入土地、申請面積與核算說明。試算的既有設施包含所有項目，「同項目既有面積」請依附表細目自行填寫。" : "已帶入占地試算結果。" });
  };
  return <>
    <div className="area-tool intake no-print">
      <h1>容許使用審查工作單</h1>
      <p>逐項對照條文、記錄證據與判定，再產生補正通知、現勘單、簽稿和決定理由的草稿。</p>
      <Memory />
      <CaseBar store={store} file="容許審查" pack={x => savePermit({ ...x, county: x.county || c.county })} open={loadPermit} sample={sample} print="列印工作單" />
      <Notice msg={msg} />
      {law.modified_date !== REVIEWED && <p className="callout danger" role="alert">容許辦法已於 {roc(law.modified_date)} 修正，檢核項目仍依 {roc(REVIEWED)} 版本整理，請逐項核對現行條文。</p>}

      <section className="card"><h2>案件資料</h2>
        <div className="area-fields"><Text id="p-title" label="案件代稱" value={c.title} set={title => patch({ title })} placeholder="例 虛構案件乙" /><Text id="p-place" label="土地地段地號" value={c.place} set={place => patch({ place })} placeholder="例 測試段 0012-0001 地號" />
          <Choice id="p-county" label="適用的縣市規定" value={c.county || "其他"} set={county => patch({ county })} options={[["臺中市", "臺中市"], ["其他", "其他縣市（只用中央規定）"]]} />
          <Choice id="p-item" label="附表細目" value={c.annexItem} empty="請選擇" options={annexes.items.map(i => [i.id, `附表${"一二三四五"[i.annex - 1]}　${annexTitle(i).slice(0, 24)}`] as const)} set={v => { const i = annexes.items.find(x => x.id === v); patch({ annexItem: v, facility: i ? annexTitle(i).slice(0, 60) : c.facility }); }} />
          <Text id="p-facility" label="設施名稱" value={c.facility} set={facility => patch({ facility })} />
          <Text id="p-received" label="收件日期" type="date" value={c.received} set={received => patch({ received })} /><Text id="p-visited" label="現勘日期" type="date" value={c.visited} set={visited => patch({ visited })} />
          <Text id="p-land" label="坐落土地面積（平方公尺）" decimal bad={bad.includes("land")} value={c.land} set={land => patch({ land })} /><Text id="p-existing" label="同項目既有面積（平方公尺）" decimal bad={bad.includes("existing")} value={c.existing} set={existing => patch({ existing })} />
          <Text id="p-applied" label="申請面積（平方公尺）" decimal bad={bad.includes("applied")} value={c.applied} set={applied => patch({ applied })} /><Text id="p-height" label="高度（公尺）" decimal bad={bad.includes("height")} value={c.height} set={height => patch({ height })} /></div>
        {bad.length > 0 && <p role="alert" className="area-notes"><span className="error">紅框欄位請填數字，不可為負數，也不要加單位。修正前不會納入核算。</span></p>}
        {dates.map(d => <p key={d} className="area-notes"><span className="warn">{d}</span></p>)}
        {areaFacts(c) && <p className="small" role="status">核算　{areaFacts(c)}</p>}
        <Text id="p-note" label="面積核算補充說明" value={c.areaNote} set={areaNote => patch({ areaNote })} rows={2} />
        <div className="row"><button className="btn ghost small" onClick={bring}>帶入占地試算結果</button><Link to="/area-check">開啟占地試算</Link><Link to="/survey" onClick={() => { if (surveyStore.isBlank(surveyStore.get())) surveyStore.set({ ...emptySurvey(), title: c.title, place: c.place, date: c.visited }); }}>現勘照片紀錄</Link></div>
        {chosen && <details><summary>附表基準原文</summary><p className="doc">{chosen.rule}</p><p className="doc small">可申請用地　{chosen.land}</p></details>}
        {annex !== 1 && <p className="callout">這是附表{"一二三四五"[annex - 1]}的設施，經營計畫應敘明事項和農作產銷設施不同，因此不套用第 12 條十項。請依該類條文核對「經營計畫」。</p>}
      </section>

      {c.county === "臺中市" && <TaichungPanel c={c} patch={patch} />}

      <section className="card research-head"><strong>進度</strong>　符合 {s.ok}　補正 {s.fix}　待查 {s.check}　不符 {s.fail}　不適用 {s.na}　未判定 {s.none}
        <label className="area-check progress-only"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} /> 只看需處理的項目</label>
        <div className="chips">{[...(Object.entries(GROUPS)).filter(([g]) => items.some(i => i.group === g)).map(([g, n]) => ["g-" + g, n.replace(/（.*/, "")]), ["g-drafts", "文件草稿"]].map(([k, n]) => <button key={k} className="chip" onClick={() => document.getElementById(k)?.scrollIntoView()}>{n}</button>)}</div></section>
      {(Object.entries(GROUPS) as [Group, string][]).filter(([g]) => items.some(i => i.group === g)).map(([g, name]) => <section className="card" key={g} id={"g-" + g}><div className="row"><h2>{name}</h2><div className="spacer" />{(g === "docs" || g === "plan") && items.some(i => i.group === g && !c.entries.find(e => e.id === i.id)!.verdict) && <button className="btn ghost small" onClick={() => { if (confirm("把這一組還沒判定的項目都標為符合？已判定的不會變動，請確認都已看過。")) store.set(passRest(c, g)); }}>其餘都符合</button>}</div>
        {items.filter(i => i.group === g).map(i => ({ i, e: c.entries.find(e => e.id === i.id)! })).filter(({ e }) => !only || !["ok", "na"].includes(e.verdict)).map(({ i, e }) => <CheckRow key={i.id} id={i.id} name={i.name} ask={i.ask} entry={e} names={VERDICTS} onChange={p => patchEntry(i.id, p)} articles={i.articles.flatMap(k => { const a = law.articles.find(x => x.key === k); return a ? [{ law: rules.permit, key: k, label: a.label, text: a.text }] : []; })} />)}
        {g === "rule" && <details open={["1-6", "1-13"].includes(c.annexItem) || undefined}><summary>尺寸與面積推算</summary><Sizes c={c} /></details>}
      </section>)}

      <section className="card"><h2>另存版本</h2>
        <p className="small">申請人補正或變更前，先把目前內容另存一版，之後可比對差異。</p>
        <div className="row"><label className="sr-only" htmlFor="p-label">版本名稱</label><input id="p-label" className="inline" value={label} placeholder="例 初次送件" maxLength={100} onChange={e => setLabel(e.target.value)} />
          <button className="btn ghost small" onClick={() => { store.set(saveVersion(raw, label.trim() || `版本 ${c.versions.length + 1}`, today())); setLabel(""); }}>另存目前版本</button></div>
        {c.versions.map((v, i) => { const diff = compare(raw, v); return <details key={i}><summary>{v.label}（{roc(v.date)}）　與目前相差 {diff.length} 處</summary>
          {diff.length ? <ul>{diff.map((x, n) => <li key={n}>{x.name}　{x.from} → {x.to}</li>)}</ul> : <p>內容相同。</p>}
          <button className="btn ghost small" onClick={() => { if (confirm(`改回「${v.label}」的內容？目前未另存的變更會消失。`)) store.set({ ...readVersion(v), versions: c.versions }); }}>改回這個版本</button></details>; })}
      </section>

      {conflicts(c).length > 0 && <div className="callout danger" role="alert"><strong>核算和判定不一致</strong><ul>{conflicts(c).map(x => <li key={x}>{x}。</li>)}</ul></div>}
      <DraftList drafts={[["補正通知", text.correction], ["現勘單", text.visit], ["簽稿", text.memo], ["決定理由", text.decision], ...(text.forward ? [["送市府函", text.forward] as const] : [])]} />
      <p className="small muted">檢核項目依{roc(REVIEWED)}修正之容許辦法整理，{roc(REVIEWED_ON)}查核。引用前請核對<ExtLink href={law.official_url || "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=M0020022"}>官方現行原文</ExtLink>及<Link to="/regions">縣市規定</Link>。</p>
    </div>
    <section className="area-print" aria-hidden><p className="print-title">容許使用審查工作單</p>
      <p>案件　{c.title || "—"}　　土地　{c.place || "—"}　　設施　{c.facility || "—"}　　列印日　{cnDate(today())}<br />土地 {c.land || "—"}、既有 {c.existing || "—"}、申請 {c.applied || "—"}（平方公尺）<br />{areaFacts(c)}{c.areaNote}</p>
      <table className="t"><thead><tr>{["待證事實及要件", "證據與日期", "當事人說明", "理由及判定"].map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{items.map(i => { const e = c.entries.find(x => x.id === i.id)!; return <tr key={i.id}><td>{i.name}<br />{cite(i)}</td><td>{e.evidence || "—"}<br />{cnDate(e.date)}</td><td>{e.statement || "—"}</td><td>【{VERDICTS[e.verdict]}】{e.reason}{e.action && <><br />{e.action}</>}</td></tr>; })}</tbody></table>
      <p>法規版本　{roc(law.modified_date)}修正。本單為承辦人工作紀錄，不構成准駁。</p><p className="sign"><span>承辦人</span><span>複核</span><span>主管</span></p></section>
  </>;
}
