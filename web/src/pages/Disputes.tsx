import { Link, useSearchParams } from "react-router-dom";
import { disputes, issues, titles, type Area } from "../lib/review";
import { contains } from "../lib/research";

export default function Disputes() {
  const [sp, set] = useSearchParams();
  const q = sp.get("q") || "";
  const hits = disputes.filter(p => contains([p.label, p.issue.name, ...p.words, titles[p.area]].join(" "), q));
  return <>
    <h1>實務爭點庫</h1>
    <p>從常見疑義查函釋、法條及地方規定。分類用於檢索，請再核對個案條件。</p>
    <div className="searchbox"><input type="search" aria-label="找爭點" placeholder="例如　圍籬、農機具、展延" value={q}
      onChange={e => set(e.target.value ? {q:e.target.value} : {}, {replace:true})} /></div>
    <p aria-live="polite">找到 {hits.length} 個爭點　<Link to={"/search?type=interp&q="+encodeURIComponent(q)}>改搜函釋全文 →</Link></p>
    <div className="grid cols-2">{(["land","permit"] as Area[]).map(area =>
      <section key={area}><h2>{titles[area]}</h2>
        {issues[area].map(issue => {
          const points = hits.filter(p => p.issue === issue);
          return points.length > 0 && <div className="card research-head" key={issue.id}>
            <h3><Link to={"/"+area+"/"+issue.id}>{issue.name}</Link></h3>
            <div className="chips">{points.map(p => <Link className="chip" key={p.label} to={p.url}>{p.label}</Link>)}</div>
          </div>;
        })}
      </section>)}</div>
  </>;
}
