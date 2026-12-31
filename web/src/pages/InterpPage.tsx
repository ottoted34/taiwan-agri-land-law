import Evidence from "../components/Evidence";
import { Timeline } from "../components/Timeline";
import { useTitle } from "../lib/title";
import { useEffect } from "react";
import { visit } from "../lib/library";
import { LetterTools } from "../components/LibraryTools";
import Connections from "../components/Connections";
import { Link, useParams } from "react-router-dom";
import { getInterp, getInterps, getManifest } from "../lib/data";
import { articleAnchor, articleName, dt, letterDate, roc } from "../lib/text";
import { CopyButton, COURSE_FLAG, CourseTag, ErrorBox, ExtLink, Loading, Report, Section, TypeTag, useAsync, ValidityTag } from "../components/ui";

const SOURCE_NAME: Record<string, string> = {
  "rmis-interpretations": "農地及農舍法規檢索系統（函釋明細）", "rmis-lawexp": "農地及農舍法規檢索系統（法規對應解釋函頁）",
  "forest-interpretations": "林業及自然保育署（公文函釋）", "talis-green-energy": "農業綠能發展資訊網（函釋查詢）",
  "course-summaries": "教育訓練資料摘錄（無官方原文連結）",
};

const KIND: Record<string, string> = { official: "官方列示", extracted: "系統比對（演算法建議）", manual: "人工確認" };

export default function InterpPage() {
  const { id = "" } = useParams();
  const d = useAsync(() => Promise.all([getInterp(id), getManifest()]), [id]);
  const all = useAsync(getInterps, []);
  useTitle(d.data ? [d.data[0].docno, d.data[0].subject.slice(0, 40)].filter(Boolean).join(" ") : "函釋");
  useEffect(()=>{ if (d.data?.[0].id === id) visit(id); },[id,d.data]);
  if (d.error) return <ErrorBox msg={d.error} />;
  if (!d.data) return <Loading what="函釋" />;
  const [r, man] = d.data;
  const indexed = all.data?.find(x=>x.id===r.id);
  const v = r.validity;
  const source = r.sources.find(x => x.url);
  const rels = [...r.relations].sort((a, b) => ["manual", "official", "extracted"].indexOf(a.kind) - ["manual", "official", "extracted"].indexOf(b.kind));
  return <div className="layout-detail">
    <article>
      <div className="row"><TypeTag kind="interp" />{r.category && <span className="tag neutral">{r.category}</span>}<ValidityTag status={v.status} confirmed={v.confirmed} />
        {r.is_historical && <span className="tag neutral">改制前機關</span>}<CourseTag fl={r.flags} /></div>
      <h1 className="letter-title">{r.subject}</h1>
      <p className="row small letter-ref"><span>{letterDate(r.date, r.year_hint)}</span><span>{r.docno}</span><CopyButton text={r.docno} label="複製字號" />
        {source && <ExtLink href={source.url!}>官方原文</ExtLink>}</p>
      {r.flags.includes(COURSE_FLAG) && <div className="callout danger" style={{ marginBottom: 12 }}><strong>本筆為課程摘錄，不是函釋原文。</strong>
        內容摘自農業部所屬機關教育訓練資料（見下方備註），可能是摘要或其他函釋之引述；本站尚未取得官方原文。請勿逕予引用，應先向發文機關取得原文核對字號、日期與全文。</div>}
      {r.source_missing_since && <div className="callout danger" style={{ marginBottom: 12 }}>官方來源自 {dt(r.source_missing_since)} 起已查無此筆，可能已下架、搬移或停止適用，請向主管機關確認。本站保留歷史紀錄供查考。</div>}
      <ValidityBox v={{...v,basis:v.basis.filter(b=>!indexed?.passages?.some(p=>p.source===b.by_id))}} man={man.validity_labels} lawNames={man.law_names} later={!!indexed?.passages?.length} />
      <Section title="內容">
        <div className="doc">{r.content || "（官方系統未提供內容）"}</div>
        {r.memo && <p className="small"><strong>備註：</strong>{r.memo}</p>}
        <p className="small muted">{r.flags.includes(COURSE_FLAG) ? "內容為教育訓練資料之文字轉錄，非函釋原文。" : "內容係官方系統公開文字之轉錄；如原文含附件，請至官方原文頁面查閱。"}</p>
      </Section>
      {indexed && <LetterTools r={indexed}/>}
      <div id="later" className="anchor">{indexed && <Evidence r={indexed} version={man.built_at}/>}</div>
      {indexed && all.data && <Timeline r={r} item={indexed} rows={all.data}/>}
      <p><Report what={"函釋：" + r.docno} path={"/interp/" + r.id} /></p>
      <h2>函釋資料與來源</h2>
      <dl className="kv card" style={{ marginBottom: 16 }}>
        <dt>發文機關</dt><dd>{r.agency_text || "（原始資料未載）"}{r.historical_name && r.agency_name && <div className="small muted">改制前機關：{r.historical_name}；目前業務承接機關（業務對照，非效力認定）：{r.agency_name}</div>}</dd>
        <dt>發文日期</dt><dd>{r.date ? <>{roc(r.date, true)}（{r.date}）</> : <>{letterDate(null, r.year_hint)}<div className="small muted">本筆僅見於官方「法規對應解釋函」頁面，該頁未提供發文日期；推估年度僅供排序，請查官方原文。</div></>}</dd>
        <dt>發文字號</dt><dd>{r.docno}</dd>
        <dt>官方原文</dt><dd>{r.sources.map(s => {
          const label = s.verified_against ? "發文日期來源（官方函釋列表）" : SOURCE_NAME[s.source_id] || s.source_id;
          return <div key={s.source_key}>
            {s.url ? <ExtLink href={s.url}>{label}</ExtLink> : label} <span className="tiny muted">擷取 {dt(s.fetched_at)}</span>
            {s.verified_against && <div className="small muted">明細頁查核時導回列表，已用<ExtLink href={s.verified_against}>法規對應函釋</ExtLink>核對原文。列表頁次可能變動，可用發文字號查找。</div>}
          </div>;
        })}</dd>
        <dt>最後確認</dt><dd>{dt(r.last_synced)}（首次收錄 {dt(r.first_seen)}；內容版本 {r.version}）</dd>
      </dl>
      {all.error && <ErrorBox msg={all.error}/>}
      {r.history && r.history.length > 0 && <Section title="本站偵測之官方內容異動">
        <ul className="small">{r.history.map((h, i) => <li key={i}>{dt(h.at)}：異動欄位 {h.changed_fields.join("、")}</li>)}</ul>
      </Section>}
      {indexed && all.data && <Connections key={r.id} r={indexed} rows={all.data}/> }
    </article>
    <aside>
      {(/行政法院\s*\d+\s*年度?\s*(?:[一-龥]+字)?\s*第|訴願決定/.test(r.subject + r.content)) && <p><Link to={"/remedies?q="+encodeURIComponent(r.docno)}>查本函提及的裁判與訴願</Link></p>}
      {r.flags.includes(COURSE_FLAG) && <p><Link to={"/courses?q="+encodeURIComponent(r.docno)}>查講義來源</Link></p>}
      <div className="card">
        <strong>相關法規及條文</strong>
        {rels.length === 0 && <p className="small muted">尚無關聯資料。</p>}
        <ul className="small" style={{ paddingLeft: 18 }}>{rels.map((x, i) => <li key={i}>
          <Link to={`/law/${x.law_id}${x.article ? "#" + articleAnchor(x.article) : ""}`}>{man.law_names[x.law_id] || x.law_id}{x.article ? " " + articleName(x.article) : ""}</Link>
          <div className="tiny muted">{KIND[x.kind]}{x.evidence && <> ・<a href={x.evidence} target="_blank" rel="noopener noreferrer">依據</a></>}</div></li>)}</ul>
        <p className="tiny muted">「系統比對」係依函釋文字出現之法規名稱與條號自動建立，僅供查找，不代表法律適用關係。</p>
      </div>
      {r.topics.length > 0 && <div className="card" style={{ marginTop: 12 }}><strong>業務主題（系統自動標記）</strong>
        <div className="chips" style={{ marginTop: 6 }}>{r.topics.map((t) => <Link key={t} className="chip" to={`/search?type=interp&topic=${t}`}>{man.topics.legal_topics[t]?.label || t}</Link>)}</div></div>}
    </aside>
  </div>;
}

function ValidityBox({ v, man, lawNames, later }: { v: { status: string; confirmed: boolean; basis: Record<string, unknown>[]; notes?: string[] }; man: Record<string, string>; lawNames: Record<string, string>; later: boolean }) {
  const cls = v.status === "no_known_cessation" ? "info" : v.status === "ceased" || v.status === "revoked" ? "danger" : "";
  const amended = v.basis.filter(b => b.type === "law_amendment"), signals = v.basis.filter(b => b.type !== "law_amendment");
  const item = (b: Record<string, unknown>, i: number) => <li key={i}>
      {b.type === "law_amendment" && <>所涉 <Link to={`/law/${b.law_id}${b.article ? "#" + articleAnchor(String(b.article)) : ""}`}>{lawNames[String(b.law_id)] || String(b.law_name)}{b.article ? " " + articleName(String(b.article)) : ""}</Link> 於 {roc(String(b.amended_on), true)} 修正（{String(b.history)}），晚於本函發文日，適用前請確認修正內容。 <Link to={`/law/${b.law_id}/compare`}>查看可比對版本</Link></>}
      {b.type === "cessation_signal" && <>後續文件 <Link to={`/interp/${b.by_id}`}>{String(b.by_docno)}（{letterDate(b.by_date as string | null)}）</Link> 同段出現停止適用等字樣，請確認指涉對象：「{String(b.phrase).slice(0, 120)}」{b.cited_as ? `（文中字號寫作 ${b.cited_as}，字頭與本函不同，請核對原函）` : ""}</>}
      {b.type === "amend_signal" && <>後續文件 <Link to={`/interp/${b.by_id}`}>{String(b.by_docno)}（{letterDate(b.by_date as string | null)}）</Link> 同段出現補充或變更字樣，請確認指涉對象：「{String(b.phrase).slice(0, 120)}」</>}
      {b.type === "manual" && <>初核 {String(b.by)}（{String(b.at)}）及複核 {String(b.reviewed_by)}（{String(b.reviewed_at)}） · {String(b.text || "")}{b.date_basis ? `（原函日期 ${roc(String(b.original_date), true)}，依據：${b.date_basis}）` : ""} {b.evidence ? <a href={String(b.evidence)} target="_blank" rel="noopener noreferrer">依據</a> : null}</>}
    </li>;
  return <div className={`callout ${cls}`} style={{ marginBottom: 16 }}>
    <strong>效力查核資訊：{man[v.status] || v.status}</strong>{v.confirmed ? "（人工確認）" : "（系統依已收錄資料比對，未經人工確認）"}
    {v.status === "no_known_cessation" && <p className="small" style={{ margin: "4px 0 0" }}>僅指本站收錄的官方資料中尚未查得停止適用或變更。<strong>不代表目前仍有效</strong>，引用前請查證。</p>}
    {later && <p className="small" style={{ margin: "4px 0 0" }}>後續公文有停止適用的相關文字。<button className="linklike" onClick={() => document.getElementById("later")?.scrollIntoView()}>看引文 ↓</button></p>}
    {signals.length > 0 && <ul className="small" style={{ margin: "6px 0 0" }}>{signals.map(item)}</ul>}
    {amended.length > 0 && <details className="small" style={{ marginTop: 6 }} open={amended.length === 1 && !signals.length}>
      <summary>所涉法規在本函之後有修正（{amended.length} 筆），適用前請確認</summary>
      <ul style={{ margin: "6px 0 0" }}>{amended.map(item)}</ul></details>}
    {v.notes?.map((n) => <p key={n} className="small" style={{ margin: "4px 0 0" }}>{n}</p>)}
  </div>;
}
