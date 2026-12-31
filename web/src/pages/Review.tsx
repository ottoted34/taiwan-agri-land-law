import { evidence } from "../lib/forms";
import SharedLand from "../components/SharedLand";
import { LetterTools } from "../components/LibraryTools";
import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { CopyButton, ErrorBox, Loading, Pager, useAsync, ValidityTag } from "../components/ui";
import { getInterps, getLaw } from "../lib/data";
import { excerpt } from "../lib/research";
import { disputes, type Dispute, issues, relatedLetters, rules, titles, type Area, type Issue } from "../lib/review";
import { articleAnchor, articleName, letterDate, roc } from "../lib/text";
import type { InterpIdx, LawDetail } from "../lib/types";

const size = 8;
export default function Review({ area }: { area: Area }) {
  const { id } = useParams();
  const issue = issues[area].find(i => i.id === id) || issues[area][0];
  const [sp] = useSearchParams();
  const choices = disputes.filter(p => p.issue === issue);
  const point = choices.find(p => p.label === sp.get("point"));
  const other = area === "land" ? "permit" : "land";
  const d = useAsync(() => Promise.all(Object.values(rules).map(getLaw)), []);
  const letters = useAsync(getInterps, []);
  return <>
    <div className="row">
      <h1>{issue.id === "shared" ? "共有農地農用證明審查" : titles[area]}</h1><div className="spacer" />
      <Link to={"/" + other}>查{titles[other]} →</Link>
    </div>
    <nav className="issue-links" aria-label="按疑義查詢">
      {issues[area].map(i => <Link key={i.id} to={"/" + area + "/" + i.id}
        aria-current={issue === i ? "page" : undefined}>{i.name}</Link>)}
    </nav>
    <div className="chips research-tools">
      <Link className={point ? "chip" : "chip on"} to={"/"+area+"/"+issue.id}>本類全部</Link>
      {choices.map(p => <Link className={point === p ? "chip on" : "chip"} key={p.label} to={p.url}>{p.label}</Link>)}
      <Link to="/disputes" className="chip">所有爭點 →</Link>
    </div>
    {issue.id === "shared" && <SharedLand/>}
    <div className="grid review-grid" key={area + issue.id}>
      <section className="card research-head">
        <h2>{point && <>{point.label} · </>}{issue.question}</h2>
        <div className="callout info small"><strong>建議比對</strong>　{evidence[issue.id][0]}<br/>{evidence[issue.id][1]}</div>
        <ol>{issue.checks.map(check => <li key={check}>{check}</li>)}</ol>
        <div className="row">
          <Link className="btn small" to={"/assist?issue=" + issue.id}>帶入案件審查</Link>
          {area === "permit" && issue.id === "plan" && <Link className="btn small" to="/area-check">設施占地比例試算</Link>}
          {area === "permit" && issue.id === "plan" && <Link className="btn small" to="/overlay">地籍套繪量測</Link>}
          {area === "permit" && <Link className="btn small" to="/permit-review">審查工作單</Link>}
          {area === "land" && <Link className="btn small" to="/worksheet/cert">審查工作單</Link>}
          <CopyButton label="複製查核清單" text={[point?.label || issue.name, issue.question, ...issue.checks.map(c => "□ " + c), location.href].join("\n")} />
          <Link className="small" to={"/forms?area="+area}>查表件</Link>
          <Link className="small" to="/regions">查縣市規定</Link>
        </div>
      </section>
      <section className="card">
        <h2>核對條文</h2>
        {d.error ? <ErrorBox msg={d.error} /> : d.data ? <Provisions laws={d.data} issue={issue} area={area} /> : <Loading />}
      </section>
    </div>
    {letters.error ? <ErrorBox msg={letters.error} /> : letters.data ?
      <Letters rows={letters.data} area={area} issue={issue} point={point} key={point?.label || issue.id} /> : <Loading what="函釋" />}
  </>;
}

function Provisions({ laws, issue, area }: { laws: LawDetail[]; issue: Issue; area: Area }) {
  const permit = laws.find(l => l.id === rules.permit);
  return <>
    {Object.entries(issue.refs).map(([code, keys]) => {
      const law = laws.find(l => l.id === rules[code as keyof typeof rules]);
      if (!law) return null;
      return <div key={code}>
        <div><Link to={"/law/" + law.id}>{law.name}</Link> <span className="tiny muted">修正 {roc(law.modified_date)}</span></div>
        {keys.map(key => {
          const a = law.articles.find(a => a.key === key);
          return <details className="provision" key={key}>
            <summary>{a?.label || articleName(key)}　{a ? "查看原文" : "請查核條次"}</summary>
            {a && <><p>{a.text}</p><Link to={"/law/" + law.id + "#" + articleAnchor(key)}>查看上下文與關聯函釋 →</Link></>}
          </details>;
        })}
      </div>;
    })}
    {area === "permit" && <div className="chips">
      <Link className="chip on" to="/facilities">按設施種類查詢</Link>
      {permit?.attachments.filter(a => a.url && /\.pdf$/i.test(a.name)).map(a =>
        <a className="chip" href={a.url!} key={a.name} target="_blank" rel="noreferrer">{a.name.replace(/分類別規定\.pdf$/i,"")} ↗</a>)}
    </div>}
  </>;
}

function Letters({ rows, area, issue, point }: { point?: Dispute; rows: InterpIdx[]; area: Area; issue: Issue }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const hits = useMemo(() => relatedLetters(rows, area, issue, q, point), [rows, area, issue, q, point]);
  return <section className="card">
    <div className="row"><h2>相關函釋 · {hits.length} 筆</h2><div className="spacer" />
      <Link to={"/search?type=interp&law=" + rules[area]}>查{area === "land" ? "認定辦法" : "容許審查辦法"}全部關聯函釋 →</Link>
    </div>
    <p className="small muted">按法規關聯及主旨、內文關鍵字篩選，主旨符合者優先。已排除課程摘錄，仍須核對原函、當時法規及適用前提。</p>
    <div className="searchbox"><input type="search" aria-label="篩選相關函釋" placeholder="輸入文號、機關或關鍵字縮小範圍"
      value={q} onChange={e => { setQ(e.target.value); setPage(1); }} /></div>
    {point && <p className="small">本爭點比對「{point.words.join("、")}」。<Link to={"/search?type=interp&q="+encodeURIComponent(point.words[0])}>跨法規搜尋「{point.words[0]}」</Link></p>}
    {!hits.length && <p>查無相符函釋。<Link to={"/"+area+"/"+issue.id}>查看本類全部</Link>。可減少關鍵字，或到<Link to="/afa">農糧署函釋專區</Link>追查引文。</p>}
    {hits.slice((page-1)*size, page*size).map(r => <article className="result" key={r.id}>
      <div className="meta">{letterDate(r.d,r.yh)}　{r.ag}　{r.no} <ValidityTag status={r.v} /><CopyButton text={r.no} label="複製字號" /></div>
      <h3><Link to={"/interp/" + r.id}>{r.s || r.no}</Link></h3>
      <LetterTools r={r}/>
      <div className="snip">{excerpt(r.c, point ? new RegExp(point.words.join("|")) : issue.match)}</div>
    </article>)}
    <Pager total={hits.length} page={page} size={size} onPage={n => {
      setPage(n);
      document.querySelector(".review-grid + section")?.scrollIntoView();
    }} />
  </section>;
}
