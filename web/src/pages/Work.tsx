import { useState } from "react";
import { Link } from "react-router-dom";
import { ExtLink } from "../components/ui";
import { CountySelect } from "../components/county";
import { useAsync } from "../components/ui";
import { getManifest } from "../lib/data";
import { updateShelf, useShelf } from "../lib/library";
import { BUSINESS, officialUrl, TAICHUNG } from "../lib/business";

export default function Work() {
  const [q, setQ] = useState(""), { county = "" } = useShelf(), man = useAsync(getManifest, []);
  const key = q.trim(), rows = BUSINESS.filter(b => !key || [b.name, b.about, ...b.queries, ...b.tools.map(t => t[0]), ...b.laws.map(l => l[0]), ...b.official.map(o => o[0])].join(" ").includes(key));
  return <>
    <h1>業務總覽</h1>
    <p>選自己承辦的業務，直接找到工具、法規和常用查詢。</p>
    <div className="searchbox"><input type="search" aria-label="找業務" placeholder="例 農舍、違規、農機、農保" value={q} onChange={e => setQ(e.target.value)} /></div>
    {man.data && <div className="row"><strong className="small">我的縣市</strong><CountySelect man={man.data} value={county} onChange={county => updateShelf({ county })} /><span className="small muted">選了會記在這台電腦，工作單與表件會帶出該縣市的規定。目前臺中市的提示最完整。</span></div>}
    {!rows.length && <p>沒有符合的業務。<Link to={"/search?q=" + encodeURIComponent(key)}>改用全站搜尋「{key}」</Link></p>}
    <div className="grid cols-2 work-list">{rows.map(b => <section className="card" key={b.id} aria-label={b.name}>
      <h2>{b.name}</h2><p>{b.about}</p>
      {b.tools.length > 0 && <div className="row">{b.tools.map(([n, to], i) => <Link key={n} className={"btn small" + (i ? " ghost" : "")} to={to}>{n}</Link>)}</div>}
      {b.laws.length > 0 && <p className="small"><strong>站內法規</strong>　{b.laws.map(([n, id], i) => <span key={id}>{i > 0 && "、"}<Link to={"/law/" + id}>{n}</Link></span>)}</p>}
      {county === "臺中市" && TAICHUNG[b.id] && <p className="small"><strong>臺中市規定</strong>　{TAICHUNG[b.id].map(([n, id], i) => <span key={id}>{i > 0 && "、"}<Link to={"/law/" + id}>{n}</Link></span>)}</p>}
      {b.official.length > 0 && <p className="small"><strong>站內未收錄，請查官方</strong>　{b.official.map(([n, code], i) => <span key={code}>{i > 0 && "、"}<ExtLink href={officialUrl(code)}>{n}</ExtLink></span>)}</p>}
      <div className="chips"><span className="small">常查</span>{b.queries.map(x => <Link key={x} className="chip" to={"/search?q=" + encodeURIComponent(x)}>{x}</Link>)}</div>
      {b.note && <p className="small muted">{b.note}</p>}
    </section>)}</div>
  </>;
}
