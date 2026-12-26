import { useShelf, updateShelf } from "../lib/library";
import { hasPrivateData, privateWarning } from "../lib/privacy";
import { getFocus, titles, type Focus } from "../lib/review";
import Worksheet from "../components/Worksheet";
import { useDeferredValue, useMemo, useState } from "react";
import { facilities } from "../lib/research";
import { Link, useSearchParams } from "react-router-dom";
import { website, getInterps, getLaws, getManifest } from "../lib/data";
import { CountySelect, countyInfo, LocalTag } from "../components/county";
import { buildAssistReport, prepAssistCorpus, type AssistCorpus } from "../lib/assist";
import { articleAnchor, articleName, roc, rocToIso } from "../lib/text";
import type { Manifest } from "../lib/types";
import { CourseTag, ErrorBox, Loading, TypeTag, useAsync, ValidityTag, VALIDITY_SHORT } from "../components/ui";

/** 常見主題：點選後加入事實欄，協助描述；不限定只能選這些 */
const HINTS = ["農用證明", "部分面積", "鋪設水泥", "填土", "貨櫃", "農業資材室", "農機具室", "溫室", "網室", "果樹", "農舍", "畜牧", "養殖", "休閒農業", "與農業經營不可分離", "變更使用", "未依原核定計畫使用", "綠能"];

const uniq = <T,>(xs: T[]) => Array.from(new Set(xs));

export default function Assist() {
  const d = useAsync(() => Promise.all([getManifest(), getLaws(), getInterps()]), []);
  const [params, setParams] = useSearchParams();
  const focus = useMemo(() => getFocus(params.get("issue")), [params]);
  const [facts, setFacts] = useState(() => facilities.find((x) => x.id === params.get("facility"))?.name || "");
  const deferredFacts = useDeferredValue(facts);
  const [caseDate, setCaseDate] = useState("");
  const {county=""}=useShelf();
  const pickCounty=(county:string)=>updateShelf({county});

  const corpus = useMemo(
    () => (d.data ? prepAssistCorpus(d.data[1], d.data[2]) : null),
    [d.data],
  );

  if (d.error) return <ErrorBox msg={d.error} />;
  if (!d.data || !corpus) return <Loading />;
  const [man] = d.data;
  const add = (k: string) => setFacts((f) => (f.includes(k) ? f : (f.trim() ? f.trim() + "，" : "") + k));
  return <>
    <h1>案件審查輔助</h1>
    <div className="callout danger" style={{ marginBottom: 14 }}><strong>重要說明</strong>：本工具依您輸入的案件事實，以「檢索＋規則」列出可能適用的法規與協助判斷之資料，<strong>不是 AI 法律分析，不提供准駁結論</strong>，
      不能取代權責機關之審查，請依現行法規、官方附表及個案事實查證後使用。請勿輸入民眾姓名、身分證字號、地號等個人資料（案件事實僅於瀏覽器內處理，縣市偏好會依模式儲存）。</div>
    <div className="card" style={{ marginBottom: 14 }}>
      {focus ? <p className="row">查核主題　<Link to={"/" + focus.area + "/" + focus.issue.id}>{titles[focus.area]} · {focus.issue.name}</Link>
        <button className="chip" onClick={() => { const next = new URLSearchParams(params); next.delete("issue"); setParams(next); }}>移除主題</button></p> :
        <p className="row">從疑義帶入查核清單　<Link to="/land">農地認定</Link>　<Link to="/permit">設施容許</Link></p>}
      <strong>案件事實</strong>
      <textarea aria-label="案件事實" autoComplete="off" spellCheck={false} className="case" value={facts} onChange={(e) => setFacts(e.target.value)} placeholder="例：申請人於一般農業區農牧用地種植芒果約0.5公頃，申請設置農業資材室，擬存放肥料、套袋及噴藥器具；現場有部分水泥鋪面……（請勿輸入個人資料）" />
      <div className="small muted" style={{ margin: "4px 0 6px" }}>常見主題（點選加入事實欄，也可直接自行描述）：</div>
      <div className="chips">{HINTS.map((k) => <button key={k} className="chip" onClick={() => add(k)}>{k}</button>)}</div>
      <div className="row" style={{ marginTop: 10, gap: 16 }}>
        <span className="row"><strong className="small">案件所在縣市</strong><CountySelect man={man} value={county} onChange={pickCounty} /></span>
        <label className="small">申請或事實發生日期（檢查法規修正前後）：
          <input value={caseDate} onChange={(e) => setCaseDate(e.target.value)} placeholder="例 113/5/1" style={{ marginLeft: 6, border: "1px solid var(--line-strong)", borderRadius: 6, padding: "3px 8px", width: 110 }} /></label>
        {caseDate && !rocToIso(caseDate) && <span className="small" style={{ color: "var(--danger)" }}>日期格式無法辨識</span>}
      </div>
    </div>
    {hasPrivateData(facts) || hasPrivateData(deferredFacts) ? <p className="callout danger" role="alert">{privateWarning} 已暫停產生草稿。</p> : !focus && deferredFacts.trim().length < 2
      ? <p className="muted">請先輸入案件事實，系統會依內容判斷相關主題，列出可能適用的法規條文與協助判斷之資料。</p>
      : <Report facts={deferredFacts} caseDate={rocToIso(caseDate)} county={county} man={man} corpus={corpus} focus={focus} />}
  </>;
}

function Report({ facts, caseDate, county, man, corpus, focus }: { facts: string; caseDate: string | null; county: string; man: Manifest; corpus: AssistCorpus; focus: Focus }) {
  const r = useMemo(() => buildAssistReport(facts, man, corpus, [], caseDate, county, focus), [facts, man, corpus, caseDate, county, focus]);
  const ci = countyInfo(man, county);
  return <div className="draft-box">
    <p className="small muted" style={{ marginTop: 0 }}>{focus && <strong>{focus.issue.question}　</strong>}辨識到的主題：{r.matched.length ? r.matched.map((s) => <span key={s.id} className="tag neutral" style={{ marginRight: 4 }}>{s.title}</span>) : focus ? "可再補充現場事實" : "（未辨識到特定主題，以下依事實文字檢索；可補充設施名稱、使用情形等描述）"}
      {r.factKeywords.length > 0 && <> ｜ 關鍵詞：{r.factKeywords.join("、")}</>}｜資料版本 {man.built_at.slice(0, 10)}</p>

    <p className="row"><Link to="/forms">查表件及參考工作紙</Link><Link to="/regions">查地方規定</Link></p>
    <Worksheet version={man.built_at} caseDate={caseDate} facts={facts} county={county} questions={r.openQuestions} citations={uniq([
      ...r.articles.flatMap(({ law, items }) => items.map((a) => law.n + " " + (a[1] || articleName(a[0]))+" · 修正 "+roc(law.md)+" "+(law.u || website+"#/law/"+law.id))),
      ...r.interps.filter(({ x }) => x.no && x.d && x.c && !x.fl.includes("source_missing") && !x.fl.includes("course_summary") && x.v === "no_known_cessation")
        .map(({ x }) => [x.ag?.includes("推定") ? "機關待核" : x.ag, roc(x.d, true), x.no, website+"#/interp/"+x.id].join(" ")),
    ])} />
    <h2>一、可能適用的法規條文 <TypeTag kind="law" /></h2>
    {!county && <p className="small muted">未選擇縣市：僅列出全國性法規。選擇縣市可一併列出該縣市地方規定。</p>}
    {county && !ci.checked && <div className="callout small" style={{ margin: "4px 0 8px" }}><strong>{county}：尚未查核</strong>。本站尚未收錄{county}之地方規定，請至<Link to={"/regions?area=" + encodeURIComponent(county)}>縣市專區</Link>查詢；歡迎 <Link to="/sources#local">提供地方規定</Link>。</div>}
    {r.articles.length === 0 && <p className="muted small">未檢索到相關條文，請補充事實描述，或至 <Link to="/laws">法規</Link> 查詢。</p>}
    {r.articles.map(({ law, items, amendments }) => <div key={law.id} style={{ marginBottom: 10 }}>
      <strong><Link to={`/law/${law.id}`}>{law.n}</Link></strong> {law.cty && <LocalTag county={law.cty} />} <span className="small muted">（最新修正 {roc(law.md)}）</span>
      {amendments.length > 0 && <div className="callout small" style={{ margin: "4px 0" }}>案件日期 {roc(caseDate)} 之後，本法規曾修正 {amendments.length} 次：{amendments.slice(0, 4).map((a) => roc(a.date)).join("、")}。請確認案件適用之法規版本（施行日期以官方公告為準）。</div>}
      {items.length > 0
        ? <ul className="small">{items.map(([k, label, , t]) => <li key={k}><Link to={`/law/${law.id}#${articleAnchor(k)}`}>{label || articleName(k)}</Link>：{t.replace(/\s+/g, "").slice(0, 120)}…</li>)}</ul>
        : <p className="small muted">（未檢索到特定條文，請至法規頁查閱全文）</p>}
    </div>)}
    <p className="tiny muted">條文係依事實內容自收錄之官方條文檢索，可能有遺漏或不相關條文，請逐條確認適用條件；設施分類與面積請查官方附表。</p>

    <h2>二、協助判斷</h2>
    <h3>（一）待釐清事項</h3>
    <ul className="small">{r.openQuestions.map((f) => <li key={f}>{f}</li>)}</ul>

    <h3>（二）相關函釋 <TypeTag kind="interp" /></h3>
    {r.interps.length === 0 && <p className="muted small">未檢索到。可至 <Link to="/search?type=interp">函釋搜尋</Link> 調整關鍵字。</p>}
    <ol className="small">{r.interps.map(({ x, why }) => <li key={x.id} style={{ marginBottom: 6 }}>
      <Link to={`/interp/${x.id}`}>{x.ag || "（機關未載）"} {roc(x.d, true)} {x.no}</Link> <CourseTag fl={x.fl} /><ValidityTag status={x.v} />
      <div>{x.s}</div><div className="tiny muted">檢索理由：{why}。請比對函釋前提事實（設施種類、經營內容、程序階段）是否與本案相同。</div></li>)}</ol>
    {r.interpTotal > r.interps.length && <p className="small muted">另有 {r.interpTotal - r.interps.length} 件相關性較低之函釋，可至 <Link to="/search?type=interp">函釋搜尋</Link> 查詢。</p>}

    <h3>（三）注意事項</h3>
    <ul className="small">
      {r.cautions.map((c) => <li key={c}>{c}</li>)}
      <li>上列待釐清事項未查明前，無法確定是否符合法定要件，<strong>不宜作成准駁結論</strong>；有疑義時得函請上級主管機關釋示。</li>
      {r.interps.some((i) => i.x.v !== "no_known_cessation") && <li>部分函釋標示「{Array.from(new Set(r.interps.filter((i) => i.x.v !== "no_known_cessation").map((i) => VALIDITY_SHORT[i.x.v]))).join("、")}」，引用前應確認是否仍可援用。</li>}
      {r.interps.some((i) => i.x.fl.includes("course_summary")) && <li>標示「課程摘錄・非原文」之函釋僅為教育訓練資料之文字，引用前須先取得官方原文。</li>}
    </ul>
  </div>;
}
