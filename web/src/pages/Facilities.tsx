import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CourseTag, ErrorBox, Loading, Pager, useAsync, ValidityTag } from "../components/ui";
import { getInterps, getLaw, getLaws, getTech } from "../lib/data";
import { articleAnchor, letterDate } from "../lib/text";
import { contains, excerpt, facilities } from "../lib/research";

const rule = "M0020022";
const size = 10;
export default function Facilities() {
  const { id } = useParams();
  const d = useAsync(() => Promise.all([getLaws(), getInterps(), getTech(), getLaw(rule)]), []);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("相關函釋");
  const [page, setPage] = useState(1);
  if (d.error) return <ErrorBox msg={d.error} />;
  if (!d.data) return <Loading />;
  const [laws, interps, technical, detail] = d.data;
  const f = facilities.find(x => x.id === id);
  if (!f) return <>
    <h1>按農業設施查資料</h1>
    <p>選一類設施，從審查問題查到法條、函釋和栽培技術。數量依主旨或內文比對，一份公文可能涉及多種設施。</p>
    <div className="grid cols-3">{facilities.map(x =>
      <Link className="card facility" key={x.id} to={"/facilities/" + x.id}>
        <h2>{x.name}</h2><p>{x.question}</p>
        <strong>{interps.filter(r => x.match.test(r.s + r.c)).length} 筆相關函釋與摘錄 →</strong>
      </Link>)}</div>
  </>;
  const hits = interps.filter(r => f.match.test(r.s + r.c) && contains([r.no, r.s, r.c, r.ag].join(" "), q))
    .sort((a,b) => Number(f.match.test(b.s)) - Number(f.match.test(a.s)));
  const articles = laws.flatMap(l => l.a.filter(a => (f.match.test(a[3]) || (l.id === rule &&
    (f.id === "energy" ? /綠能設施/ : /農作產銷設施/).test(a[3]))) &&
    contains(l.n + a[3], q)).map(a => ({ l, a })));
  const tech = technical.filter(t => f.tech.test(t.t + (t.ab || "")) && contains([t.t,t.ab,t.au].join(" "), q));
  const tabs = { "相關函釋": hits.length, "法規條文": articles.length, "技術書目": tech.length };
  const total = tabs[tab as keyof typeof tabs];
  const start = (page-1)*size;
  const attachment = detail.attachments?.find(a => a.name.includes("農作產銷"));
  return <>
    <Link to="/facilities">← 全部設施</Link>
    <h1>{f.name}</h1>
    <section className="card research-head"><h2>{f.question}</h2><p>{f.check} 以下供查核使用，實際條件以現行法規及適用附表為準。</p>
      <div className="chips"><Link className="chip" to={"/law/" + rule}>容許使用審查辦法</Link>
        {attachment?.url && f.id !== "energy" && <a className="chip" href={attachment.url} target="_blank" rel="noreferrer">農作產銷設施附表 ↗</a>}
        <Link className="chip" to="/regions">查地方規定</Link>
        <Link className="chip" to={"/assist?facility=" + f.id}>帶入案件審查</Link>
      </div>
    </section>
    <div className="searchbox"><input type="search" aria-label="篩選本類資料" placeholder="在這類設施中找關鍵字或文號" value={q} onChange={e => {setQ(e.target.value); setPage(1);}} /></div>
    <div className="chips research-tools">{Object.entries(tabs).map(([t,n]) =>
      <button className={t===tab ? "btn" : "chip"} key={t} aria-pressed={t===tab} onClick={() => {setTab(t);setPage(1);}}>{t} {n}</button>)}</div>
    {!total && <p>沒有符合資料。請改用其他關鍵字，或核對審查辦法的附表。</p>}
    {tab==="技術書目" && <p>技術書目供查找生產條件，不具法規效力。</p>}
    <div className="grid">
      {tab==="相關函釋" && hits.slice(start,start+size).map(r => <article className="card" key={r.id}>
        <div className="meta">{r.no} · {letterDate(r.d,r.yh)} <CourseTag fl={r.fl}/><ValidityTag status={r.v}/></div>
        <Link to={"/interp/"+r.id}><strong>{r.s || r.no}</strong></Link><div className="small">{excerpt(r.c || "",f.match)}</div>
      </article>)}
      {tab==="法規條文" && articles.slice(start,start+size).map(({l,a}) => <article className="card" key={l.id+a[0]}>
        <Link to={"/law/"+l.id+"#"+articleAnchor(a[0])}>{l.n}　{a[1]}</Link><div>{excerpt(a[3],f.match)}</div>
      </article>)}
      {tab==="技術書目" && tech.slice(start,start+size).map(t => <Link key={t.id} className="card" to={"/tech/"+t.id}>{t.t}</Link>)}
    </div>
    <Pager page={page} total={total} size={size} onPage={p=>{setPage(p);window.scrollTo(0,0);}}/>
  </>;
}
