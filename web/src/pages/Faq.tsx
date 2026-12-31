import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ErrorBox, Loading, Report, useAsync, ValidityTag } from "../components/ui";
import { getFaq } from "../lib/data";
import { contains } from "../lib/research";
import { articleAnchor, articleName, roc } from "../lib/text";
import type { FaqItem } from "../lib/types";

export default function FaqPage() {
  const d = useAsync(getFaq, []);
  const [sp, set] = useSearchParams();
  const id = sp.get("id"), q = sp.get("q") || "";
  useEffect(() => { if (d.data && id) document.getElementById("faq-" + id)?.scrollIntoView(); }, [d.data, id]);
  if (d.error) return <ErrorBox msg={d.error} />;
  if (!d.data) return <Loading what="常見問題" />;
  const hits = d.data.items.filter(x => contains([x.q, x.point, x.group].join(" "), q));
  return <>
    <h1>常見問題</h1>
    <p>點開看重點和原文。重點是白話整理，准駁請以原文、縣市規定及個案審認為準。</p>
    <div className="chips" role="group" aria-label="分類">{["", ...new Set(d.data.items.map(x => x.group))].map(g =>
      <button key={g} className="chip" aria-pressed={q === g} onClick={() => set(g ? { q: g } : {}, { replace: true })}>{g || "全部"}</button>)}</div>
    <section className="faq">{hits.map(x => <Item key={x.id} x={x} open={x.id === id} />)}</section>
    <p className="small muted">條文與函釋引文由系統逐字比對站內原文。法規修正後，相關題目會標示待更新。找不到答案可<Link to="/search">搜尋全文</Link>或看<Link to="/disputes">實務爭點庫</Link>。</p>
    <p><Report what="希望新增的常見問題" path="/faq" label="建議新增題目" /></p>
  </>;
}

function Item({ x, open }: { x: FaqItem; open: boolean }) {
  return <details className="card anchor" id={"faq-" + x.id} open={open}>
    <summary>{x.q}{x.stale.length > 0 && <span className="tag warn">待更新</span>}</summary>
    {x.stale.length > 0 && <p role="alert" className="callout small">{x.stale.join("；")}。以下整理可能是舊內容，請先看現行原文。</p>}
    <p className="faq-point">{x.point}</p>
    <h3>規定原文</h3>
    {x.quotes.map((t, i) => <blockquote key={i}><p>{t.text}</p><cite>{t.law
      ? <Link to={`/law/${t.law}#${articleAnchor(t.key!)}`}>{t.name} {articleName(t.key!)}</Link>
      : <Link to={"/annex?annex=" + t.annex}>容許使用審查辦法附表{"一二三四五"[t.annex! - 1]}（{t.name}）</Link>}</cite></blockquote>)}
    {x.letters.length > 0 && <><h3>相關函釋</h3>{x.letters.map(l => <blockquote key={l.id}><p><strong>{l.about}：</strong>{l.text}</p>
      <cite><Link to={"/interp/" + l.id}>{roc(l.d)}　{l.no}</Link> <ValidityTag status={l.v} /></cite></blockquote>)}</>}
    <p className="row small">{x.link && <Link to={x.link[0]}>{x.link[1]} →</Link>}<Link to={"/search?q=" + encodeURIComponent(x.search)}>找更多相關資料 →</Link><Report what={"常見問題：" + x.q} path={"/faq?id=" + x.id} /></p>
  </details>;
}
