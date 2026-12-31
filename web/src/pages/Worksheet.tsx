import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import CheckRow from "../components/CheckRow";
import Exports from "../components/Exports";
import { CaseBar, Memory, Text } from "../components/Tool";
import { CopyButton, ErrorBox, ExtLink, Loading, useAsync } from "../components/ui";
import { today } from "../lib/caseFile";
import { getLaw } from "../lib/data";
import { emptySurvey } from "../lib/survey";
import { roc } from "../lib/text";
import { surveyStore, workStores } from "../lib/toolStores";
import { CHECKED_ON, emptyWork, LAW_NAMES, openWork, packWork, rest, workDrafts, WORKS, workSummary, type WorkCase, type WorkId } from "../lib/worksheets";

export default function Worksheet() {
  const { type = "" } = useParams();
  if (!Object.prototype.hasOwnProperty.call(WORKS, type)) return <div className="card"><h1>找不到工作單</h1><p><Link to="/work">看全部業務</Link></p></div>;
  return <Sheet key={type} id={type as WorkId} />;
}
function Sheet({ id }: { id: WorkId }) {
  const work = WORKS[id], store = workStores[id], w = store.use();
  const d = useAsync(() => Promise.all(Object.keys(work.laws).map(getLaw)), [id]);
  const [only, setOnly] = useState(false);
  if (d.error) return <ErrorBox msg={d.error} />;
  if (!d.data) return <Loading what="法規" />;
  const laws = d.data, sum = workSummary(w), names = work.verdicts, stale = laws.filter(l => l.modified_date !== work.laws[l.id]);
  const patch = (p: Partial<WorkCase>) => store.set({ ...store.get(), ...p });
  const sample = (): WorkCase => {
    const c = emptyWork(id), first = work.items[0].id, second = work.items[1].id;
    return { ...c, title: "虛構案件丙", place: "測試段 0012-0001 地號", received: "2026-12-01", entries: c.entries.map(e => e.id === first ? { ...e, verdict: "ok", evidence: "卷內第 1 頁（虛構）" } : e.id === second ? { ...e, verdict: "check", action: "現場確認並拍照（虛構）" } : e) };
  };
  return <>
    <div className="area-tool intake no-print">
      <h1>{work.title}</h1><p>{work.intro}</p>
      <Memory />
      <CaseBar store={store} file={work.title.replace("工作單", "")} pack={packWork} open={t => openWork(t, id)} sample={sample} print="列印工作單" />
      {stale.map(l => <p key={l.id} role="alert" className="callout danger">{l.name}已於 {roc(l.modified_date)} 修正，檢核項目仍依 {roc(work.laws[l.id])} 版本整理，請核對現行條文。</p>)}
      <section className="card"><div className="area-fields"><Text id="w-title" label="案件代稱" value={w.title} set={title => patch({ title })} placeholder="例 虛構案件丙" /><Text id="w-place" label="土地地段地號" value={w.place} set={place => patch({ place })} placeholder="例 測試段 0012-0001 地號" />
        <Text id="w-received" label={id === "violation" ? "受理日期" : id === "inspect" ? "抽查日期" : "收件日期"} type="date" value={w.received} set={received => patch({ received })} /><Text id="w-visited" label="現勘日期" type="date" value={w.visited} set={visited => patch({ visited })} /></div>
        <Text id="w-note" label="補充說明" value={w.note} set={note => patch({ note })} rows={2} />
        <div className="row"><Link to="/overlay">找土地、量面積</Link><Link to="/survey" onClick={() => { if (surveyStore.isBlank(surveyStore.get())) surveyStore.set({ ...emptySurvey(), title: w.title, place: w.place, date: w.visited }); }}>現勘照片紀錄</Link></div>
        {work.tips && <ul className="small">{work.tips.map(t => <li key={t}>{t}</li>)}</ul>}</section>
      <section className="card research-head"><strong>進度</strong>　{(["ok", "fix", "check", "fail", "na"] as const).map(k => `${names[k]} ${sum[k]}`).join("　")}　{names[""]} {sum.none}
        <label className="area-check progress-only"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} /> 只看需處理的項目</label></section>
      {Object.entries(work.groups).map(([g, name]) => { const items = work.items.filter(i => i.group === g), entry = (i: string) => w.entries.find(e => e.id === i)!; return <section className="card" key={g} id={"g-" + g}>
        <div className="row"><h2>{name}</h2><div className="spacer" />{items.some(i => !entry(i.id).verdict) && <button className="btn ghost small" onClick={() => { if (confirm(`把這一組還沒判定的項目都標為「${names.ok}」？已判定的不會變動，請確認都已看過。`)) store.set(rest(w, g)); }}>其餘都{names.ok}</button>}</div>
        {items.filter(i => !only || !["ok", "na"].includes(entry(i.id).verdict)).map(i => { const law = laws.find(l => l.id === i.law), a = law?.articles.find(x => x.key === i.article); return <CheckRow key={i.id} id={i.id} name={i.name} ask={i.ask} entry={entry(i.id)} names={names}
          onChange={p => patch({ entries: store.get().entries.map(e => e.id === i.id ? { ...e, ...p } : e) })} articles={a ? [{ law: i.law, key: a.key, label: `${LAW_NAMES[i.law]}${a.label}`, text: a.text }] : []} />; })}
      </section>; })}
      <section className="card" id="g-drafts"><h2>文件草稿</h2><p className="small">依上面的紀錄整理，未填處以【】標示。草稿不等於核定，須由承辦人核對後使用。</p>
        {workDrafts(w).map(([name, body]) => <details key={name}><summary>{name}</summary><pre className="doc draft">{body}</pre>{!body.startsWith("尚不產生") && <><Exports entries={[{ title: name, lines: [body] }]} version={laws[0].modified_date || ""} name={name + "草稿"} /><CopyButton text={body} label={"複製" + name} /></>}</details>)}</section>
      <p className="small muted">檢核項目於{roc(CHECKED_ON)}依下列版本核對：{laws.map((l, n) => <span key={l.id}>{n > 0 && "、"}<ExtLink href={l.official_url || "https://law.moj.gov.tw/"}>{l.name}</ExtLink>（{roc(work.laws[l.id])}）</span>)}。縣市另有規定者請併查<Link to="/regions">縣市規定</Link>。</p>
    </div>
    <section className="area-print" aria-hidden><h1>{work.title}</h1><p>案件　{w.title || "—"}　　土地　{w.place || "—"}　　列印日　{roc(today())}<br />{w.note}</p>
      <table className="t"><thead><tr>{["待證事實及要件", "證據與日期", "當事人說明", "理由及判定"].map(x => <th key={x}>{x}</th>)}</tr></thead><tbody>{work.items.map(i => { const e = w.entries.find(x => x.id === i.id)!; return <tr key={i.id}><td>{i.name}<br />{i.cite}</td><td>{e.evidence || "—"}<br />{e.date}</td><td>{e.statement || "—"}</td><td>【{names[e.verdict]}】{e.reason}{e.action && <><br />{e.action}</>}</td></tr>; })}</tbody></table>
      <p>本單為承辦人工作紀錄，不構成准駁或違規認定。</p></section>
  </>;
}
