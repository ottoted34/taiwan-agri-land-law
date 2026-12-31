import { useState } from "react";
import { Link } from "react-router-dom";
import Exports from "../components/Exports";
import { CaseBar, Choice, Memory, Notice, Text, type Message } from "../components/Tool";
import { CopyButton, ErrorBox, ExtLink, Loading, useAsync } from "../components/ui";
import { annexTitle } from "../lib/annex";
import { checkArea, showArea, showPercent } from "../lib/area";
import { areaCase } from "../lib/areaStore";
import { today } from "../lib/caseFile";
import { getAnnexes, getLaw } from "../lib/data";
import {
  annexOf, compare, drafts, emptyPermit, entryIssues, GROUPS, itemsFor, loadPermit, machineArea, materialLimit, materialNeed, newMachine, newMaterial, readVersion, REVIEWED, REVIEWED_ON, savePermit, saveVersion, summary, VERDICTS,
  type Entry, type Group, type Item, type PermitCase, type Verdict,
} from "../lib/permit";
import { rules } from "../lib/review";
import { articleAnchor, roc } from "../lib/text";
import { permitStore as store } from "../lib/toolStores";
import type { LawDetail } from "../lib/types";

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
  return { ...c, title: "虛構案件乙", annexItem: "1-13", facility: "農業資材室", received: "2026-12-01", land: "3000", existing: "0", applied: "45", height: "3",
    materials: [{ ...newMaterial([]), name: "肥料（虛構）", count: "40", length: "0.8", width: "0.5", layers: "5" }], entries: c.entries.map(e => ({ ...e, ...set[e.id] })) };
}

function Row({ item, entry, law }: { item: Item; entry: Entry; law: LawDetail }) {
  const at = "e." + item.id, wrong = entryIssues(entry), set = (k: keyof Entry) => (v: string) => patchEntry(item.id, { [k]: v });
  const tone = { "": "neutral", ok: "law", fix: "warn", check: "warn", fail: "danger", na: "neutral" }[entry.verdict];
  return <details className="permit-row" open={wrong.length > 0 || undefined}>
    <summary><span className={"tag " + tone}>{VERDICTS[entry.verdict]}</span> {item.name}</summary>
    <p className="small">{item.ask}</p>
    <div className="chips" role="group" aria-label={item.name + "判定"}>{(Object.entries(VERDICTS) as [Verdict, string][]).filter(([k]) => k).map(([k, n]) =>
      <button key={k} className="chip" aria-pressed={entry.verdict === k} onClick={() => patchEntry(item.id, { verdict: entry.verdict === k ? "" : k })}>{n}</button>)}</div>
    <div className="area-fields">
      <Text id={at + ".evidence"} label="證據（文件、頁次、照片編號）" value={entry.evidence} set={set("evidence")} rows={2} />
      <Text id={at + ".date"} label="證據日期" type="date" value={entry.date} set={set("date")} />
      <Text id={at + ".statement"} label="當事人說明" value={entry.statement} set={set("statement")} rows={2} />
      <Text id={at + ".reason"} label="理由" value={entry.reason} set={set("reason")} rows={2} />
      {(entry.verdict === "fix" || entry.verdict === "check") && <Text id={at + ".action"} label={entry.verdict === "fix" ? "請申請人補正的事項" : "要查明的事項"} value={entry.action} set={set("action")} rows={2} />}
    </div>
    {wrong.length > 0 && <p className="area-notes"><span className="error">{entry.verdict === "fail" ? "證據不足不能直接判為不符，請補齊" : "請填"}{wrong.join("、")}{entry.verdict === "fail" && "，或先改列待查"}</span></p>}
    {item.articles.map(k => { const a = law.articles.find(x => x.key === k); return a && <details key={k} className="provision"><summary>{a.label}原文</summary><p>{a.text}</p><Link to={`/law/${rules.permit}#${articleAnchor(k)}`}>看關聯函釋 →</Link></details>; })}
  </details>;
}

function Sizes({ c }: { c: PermitCase }) {
  const isMachine = c.annexItem === "1-6", isMaterial = c.annexItem === "1-13", limit = materialLimit(c.land), need = materialNeed(c.materials), machine = machineArea(c.machines);
  const total = (Number(c.existing) || 0) + (Number(c.applied) || 0);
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
  const c = store.use();
  const d = useAsync(() => Promise.all([getLaw(rules.permit), getAnnexes()]), []);
  const [msg, setMsg] = useState<Message>({ text: "" });
  const [label, setLabel] = useState("");
  const [only, setOnly] = useState(false);
  if (d.error) return <ErrorBox msg={d.error} />;
  if (!d.data) return <Loading what="法規與附表" />;
  const [law, annexes] = d.data, annex = annexOf(c), chosen = annexes.items.find(i => i.id === c.annexItem), items = itemsFor(annex), s = summary(c), text = drafts(c);
  const bring = () => {
    const a = areaCase(), r = checkArea(a).result;
    if (!r) return setMsg({ text: "「設施占地比例試算」還沒有完整結果，請先完成試算。", bad: true });
    const plain = (n: bigint) => String(Number(n) / 1e6);
    patch({ title: c.title || a.title, land: plain(r.base), existing: plain(r.existing), applied: plain(r.applied),
      areaNote: `土地 ${showArea(r.base)}，既有 ${showArea(r.existing)}，本次 ${showArea(r.applied)}，合計 ${showArea(r.total)}，占 ${showPercent(r.total, r.base)}。${r.status === "pending" ? "適用基準待確認。" : `所填上限 ${a.limit}%，依據 ${a.basis.trim() || "未填"}。`}` });
    setMsg({ text: "已帶入占地試算結果。" });
  };
  return <>
    <div className="area-tool intake no-print">
      <h1>容許使用審查工作單</h1>
      <p>逐項對照條文、記錄證據與判定，再產生補正通知、現勘單、簽稿和決定理由的草稿。</p>
      <Memory />
      <CaseBar store={store} file="容許審查" pack={savePermit} open={loadPermit} sample={sample} print="列印工作單" />
      <Notice msg={msg} />
      {law.modified_date !== REVIEWED && <p className="callout danger" role="alert">容許辦法已於 {roc(law.modified_date)} 修正，檢核項目仍依 {roc(REVIEWED)} 版本整理，請逐項核對現行條文。</p>}

      <section className="card"><h2>案件資料</h2>
        <div className="area-fields"><Text id="p-title" label="案件代稱" value={c.title} set={title => patch({ title })} placeholder="例 虛構案件乙" />
          <Choice id="p-item" label="附表細目" value={c.annexItem} empty="請選擇" options={annexes.items.map(i => [i.id, `附表${"一二三四五"[i.annex - 1]}　${annexTitle(i).slice(0, 24)}`] as const)} set={v => { const i = annexes.items.find(x => x.id === v); patch({ annexItem: v, facility: i ? annexTitle(i).slice(0, 60) : c.facility }); }} />
          <Text id="p-facility" label="設施名稱" value={c.facility} set={facility => patch({ facility })} />
          <Text id="p-received" label="收件日期" type="date" value={c.received} set={received => patch({ received })} /><Text id="p-visited" label="現勘日期" type="date" value={c.visited} set={visited => patch({ visited })} />
          <Text id="p-land" label="坐落土地面積（平方公尺）" decimal value={c.land} set={land => patch({ land })} /><Text id="p-existing" label="同項目既有面積（平方公尺）" decimal value={c.existing} set={existing => patch({ existing })} />
          <Text id="p-applied" label="申請面積（平方公尺）" decimal value={c.applied} set={applied => patch({ applied })} /><Text id="p-height" label="高度（公尺）" decimal value={c.height} set={height => patch({ height })} /></div>
        <Text id="p-note" label="面積核算說明" value={c.areaNote} set={areaNote => patch({ areaNote })} rows={2} />
        <div className="row"><button className="btn ghost small" onClick={bring}>帶入占地試算結果</button><Link to="/area-check">開啟占地試算</Link><Link to="/survey">現勘照片紀錄</Link></div>
        {chosen && <details><summary>附表基準原文</summary><p className="doc">{chosen.rule}</p><p className="doc small">可申請用地　{chosen.land}</p></details>}
        {annex !== 1 && <p className="callout">這是附表{"一二三四五"[annex - 1]}的設施，經營計畫應敘明事項和農作產銷設施不同，因此不套用第 12 條十項。請依該類條文核對「經營計畫」。</p>}
      </section>

      <section className="card research-head"><strong>進度</strong>　符合 {s.ok}　補正 {s.fix}　待查 {s.check}　不符 {s.fail}　不適用 {s.na}　未判定 {s.none}
        <label className="area-check progress-only"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} /> 只看需處理的項目</label></section>
      {(Object.entries(GROUPS) as [Group, string][]).filter(([g]) => items.some(i => i.group === g)).map(([g, name]) => <section className="card" key={g}><h2>{name}</h2>
        {items.filter(i => i.group === g).map(i => ({ i, e: c.entries.find(e => e.id === i.id)! })).filter(({ e }) => !only || !["ok", "na"].includes(e.verdict)).map(({ i, e }) => <Row key={i.id} item={i} entry={e} law={law} />)}
        {g === "rule" && <details open={["1-6", "1-13"].includes(c.annexItem) || undefined}><summary>尺寸與面積推算</summary><Sizes c={c} /></details>}
      </section>)}

      <section className="card"><h2>另存版本</h2>
        <p className="small">申請人補正或變更前，先把目前內容另存一版，之後可比對差異。</p>
        <div className="row"><label className="sr-only" htmlFor="p-label">版本名稱</label><input id="p-label" className="inline" value={label} placeholder="例 初次送件" maxLength={100} onChange={e => setLabel(e.target.value)} />
          <button className="btn ghost small" onClick={() => { store.set(saveVersion(c, label.trim() || `版本 ${c.versions.length + 1}`, today())); setLabel(""); }}>另存目前版本</button></div>
        {c.versions.map((v, i) => { const diff = compare(c, v); return <details key={i}><summary>{v.label}（{roc(v.date)}）　與目前相差 {diff.length} 處</summary>
          {diff.length ? <ul>{diff.map((x, n) => <li key={n}>{x.name}　{x.from} → {x.to}</li>)}</ul> : <p>內容相同。</p>}
          <button className="btn ghost small" onClick={() => { if (confirm(`改回「${v.label}」的內容？目前未另存的變更會消失。`)) store.set({ ...readVersion(v), versions: c.versions }); }}>改回這個版本</button></details>; })}
      </section>

      <section className="card"><h2>文件草稿</h2>
        <p className="small">依上面的紀錄整理，未填處以【】標示。草稿不等於核定，須由承辦人核對條、項、款與函釋後使用。</p>
        {([["補正通知", text.correction], ["現勘單", text.visit], ["簽稿", text.memo], ["決定理由", text.decision]] as const).map(([name, body]) => <details key={name}><summary>{name}</summary>
          <pre className="doc draft">{body}</pre>{!body.startsWith("尚不產生") && <><Exports entries={[{ title: name, lines: [body] }]} version={law.modified_date || ""} name={name + "草稿"} /><CopyButton text={body} label={"複製" + name} /></>}</details>)}
      </section>
      <p className="small muted">檢核項目依{roc(REVIEWED)}修正之容許辦法整理，{roc(REVIEWED_ON)}查核。引用前請核對<ExtLink href={law.official_url || "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=M0020022"}>官方現行原文</ExtLink>及<Link to="/regions">縣市規定</Link>。</p>
    </div>
    <section className="area-print" aria-hidden><h1>容許使用審查工作單</h1>
      <p>案件　{c.title || "—"}　　設施　{c.facility || "—"}　　列印日　{roc(today())}<br />土地 {c.land || "—"}、既有 {c.existing || "—"}、申請 {c.applied || "—"}（平方公尺）<br />{c.areaNote}</p>
      <table className="t"><thead><tr>{["待證事實及要件", "證據與日期", "當事人說明", "理由及判定"].map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{items.map(i => { const e = c.entries.find(x => x.id === i.id)!; return <tr key={i.id}><td>{i.name}<br />{i.articles.map(a => `第 ${a} 條`).join("、")}</td><td>{e.evidence || "—"}<br />{e.date}</td><td>{e.statement || "—"}</td><td>【{VERDICTS[e.verdict]}】{e.reason}{e.action && <><br />{e.action}</>}</td></tr>; })}</tbody></table>
      <p>法規版本　{roc(law.modified_date)}修正。本單為承辦人工作紀錄，不構成准駁。</p></section>
  </>;
}
