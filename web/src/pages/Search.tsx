import { LetterTools, Choose } from "../components/LibraryTools";
import { articleId, sourceNames, useShelf } from "../lib/library";
import { AnnexCard, AnnexNotice } from "../components/Annex";
import { findAnnex } from "../lib/annex";
import { disputes } from "../lib/review";
import { findBusiness, officialUrl } from "../lib/business";
import { afaEntries, afaQuery, dateWarning } from "../lib/afa";
import { questionWords } from "../lib/research";
import { LocalTag } from "../components/county";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { matchFaq } from "../lib/faq";
import { getAnnexes, getFaq, getInterps, getLaws, getManifest, getTech } from "../lib/data";
import { relaxQuery, splitQuery, groupListings, parseQuery, prepInterps, prepLaws, prepTech, searchArticles, searchInterps, searchTech } from "../lib/search";
import type { ParsedQuery } from "../lib/search";
import { articleAnchor, articleName, dt, letterDate, roc, rocToIso, norm } from "../lib/text";
import type { Manifest } from "../lib/types";
import { CopyButton, CourseTag, ErrorBox, Hl, Loading, Pager, TypeTag, useAsync, VALIDITY_SHORT, ValidityTag } from "../components/ui";

type Tab = "all" | "law" | "interp" | "tech";
const SIZE = 20;
const FACILITY_WORDS = ["資材", "農機具", "溫室", "網室", "集貨", "育苗", "菇", "農路", "灌溉", "倉庫", "冷藏", "乾燥", "畜", "禽", "養殖", "綠能", "管理室", "設施"];
const ALL_AGENCIES_INTERP = ["ardswc", "moa", "afa", "forest"];

let prepared: { laws: ReturnType<typeof prepLaws>; interps: ReturnType<typeof prepInterps>; tech: ReturnType<typeof prepTech>; man: Manifest } | null = null;
async function loadAll(archive: boolean) {
  if (archive) {
    const [man, tech] = await Promise.all([getManifest(), getTech()]);
    return { man, laws: [], interps: [], tech: prepTech(tech) };
  }
  if (prepared) return prepared;
  const [man, laws, interps] = await Promise.all([getManifest(), getLaws(), getInterps()]);
  prepared = { man, laws: prepLaws(laws), interps: prepInterps(interps), tech: [] };
  return prepared;
}

import { hasPrivateData, privateWarning } from "../lib/privacy";

// 清水、太平等有其他意義的地名須帶「區」才算。
const TXG_TOWNS = /(?:外埔|大甲|梧棲|沙鹿|龍井|大肚|后里|神岡|大雅|潭子|豐原|石岡|烏日|霧峰|西屯|南屯|北屯)區?|(?:清水|東勢|新社|太平|大里)區/;

export default function SearchPage() {
  const [sp, setSp] = useSearchParams();
  const showTech = sp.get("type") === "tech";
  const d = useAsync(() => loadAll(showTech), [showTech]);
  const annexes = useAsync(() => showTech ? Promise.resolve(null) : getAnnexes(), [showTech]);
  const faq = useAsync(() => showTech ? Promise.resolve(null) : getFaq(), [showTech]);
  const q = sp.get("q") || "";
  const tab = (sp.get("type") as Tab) || "all";
  const page = Number(sp.get("page") || 1);
  const sort = sp.get("sort") || "relevance";
  const set = (k: string, v: string | null) => { const n = new URLSearchParams(sp);
    if (k==="type" && v!=="interp") {n.delete("source"); n.delete("field");} if (v) n.set(k, v); else n.delete(k); if (k !== "page") n.delete("page"); setSp(n); };
  const [input, setInput] = useState(q);
  useEffect(() => setInput(q), [q]);
  const wide = typeof window === "undefined" || window.matchMedia("(min-width: 861px)").matches;
  function scope(key:string,value:string) {
    const n = new URLSearchParams(sp);
    if (value) n.set(key,value); else n.delete(key);
    n.set("type","interp"); n.delete("page"); setSp(n);
  }
  const activeFilters = ["field","source","law", "agency", "from", "to", "topic", "validity", "hist", "ttopic"].filter((k) => sp.get(k)).length;

  const { county } = useShelf();
  const res = useMemo(() => {
    if (!d.data) return null;
    const { man, laws, interps, tech } = d.data;
    const key = afaQuery(q);
    const isAfaNo = /^(?:農(?:授糧|糧[一-龥]{0,3})字第)?[0-9]{7,12}[A-Z]?號?$/.test(key);
    const field = sp.get("field");
    let pq = field === "number"
      ? parseQuery(isAfaNo ? key : q, [], {})
      : parseQuery(isAfaNo ? key : q, man.synonyms, man.law_names, man.law_aliases, man.related);
    const cited = isAfaNo && !field ? afaEntries(interps.map(p=>p.r)).filter(e => e.group === "cited" &&
      (e.no === key || e.no.endsWith("第"+key+"號"))) : [];
    const from = rocToIso(sp.get("from") || "") || (sp.get("from") ? undefined : undefined);
    const to = rocToIso(sp.get("to") || "") || undefined;
    const candidates = sp.get("source") ? interps.filter(x=>x.r.kind===sp.get("source")) : interps;
    const filter = { field:sp.get("field") || undefined, agency: sp.get("agency") || undefined, from: from || undefined, to, topic: sp.get("topic") || undefined,
      validity: sp.get("validity") || undefined, law: sp.get("law") || undefined, historical: (sp.get("hist") as "only" | "exclude") || undefined };
    const find = (query: ParsedQuery) => groupListings(searchInterps(candidates, query, filter).sort((a,b)=>b.score-a.score));
    let iHits = find(pq), split: ReturnType<typeof splitQuery> = null;
    if (!showTech && field !== "number" && !iHits.length && !searchArticles(laws, pq, sp.get("law") || undefined).length
        && (split = splitQuery(pq, man.synonyms, man.related))) { pq = split.pq; iHits = find(pq); }
    let eased: ReturnType<typeof relaxQuery> = null;
    if (!showTech && field !== "number" && !iHits.length && !searchArticles(laws, pq, sp.get("law") || undefined).length) {
      const vocab = new Set([...man.synonyms.flat(), ...Object.keys(man.related || {})].map(norm));
      const total = (x: ParsedQuery) => searchInterps(candidates, x, filter).length + searchArticles(laws, x, sp.get("law") || undefined).length;
      if ((eased = relaxQuery(pq, total, w => vocab.has(w)))) { pq = eased.pq; iHits = find(pq); }
    }
    const relaxed = !showTech && !eased && !iHits.length && pq.terms.length>1
      ? pq.terms.map(g=>({term:g[0], count:groupListings(searchInterps(candidates,parseQuery(g[0],man.synonyms,man.law_names,man.law_aliases,man.related),filter)).length})).filter(x=>x.count>0) : [];
    const aHits = (field || sp.get("source") || sp.get("topic") || sp.get("validity") || sp.get("agency") || sp.get("hist") || sp.get("from") || sp.get("to")) && tab !== "law" ? [] :
      searchArticles(laws, pq, sp.get("law") || undefined, county);
    const tHits = !showTech ? [] : searchTech(tech, pq, { agency: sp.get("agency") || undefined, topic: sp.get("ttopic") || undefined });
    const byDate = <T,>(arr: T[], get: (x: T) => string | null) => [...arr].sort((a, b) => (get(b) || "").localeCompare(get(a) || ""));
    const bySc = <T extends { score: number },>(arr: T[], get: (x: T) => string | null) => [...arr].sort((a, b) => b.score - a.score || (get(b) || "").localeCompare(get(a) || ""));
    return {
      pq, man, cited, relaxed, split, eased,
      interps: sort === "seen" ? byDate(iHits, x=>x.r.seen || null) : sort === "date" || !q ? byDate(iHits, (x) => x.r.d || (x.r.yh ? `${x.r.yh}-00` : null)) : bySc(iHits, (x) => x.r.d || (x.r.yh ? `${x.r.yh}-00` : null)),
      arts: bySc(aHits, (x) => x.a.law.md),
      tech: sort === "date" || !q ? byDate(tHits, (x) => x.r.d) : bySc(tHits, (x) => x.r.d),
    };
  }, [d.data, q, sp, tab, sort, county]);

  if (d.error) return <ErrorBox msg={d.error} />;
  if (!d.data || !res) return <Loading what="搜尋索引" />;
  const { man, pq } = res;
  const suggested = disputes.map(p=>({p, n:pq.terms.filter(g=>g.some(t=>p.words.includes(t))).length}))
    .filter(x=>x.n).sort((a,b)=>b.n-a.n).slice(0,4);
  const counts = { law: res.arts.length, interp: res.interps.length, tech: res.tech.length };
  const annexHits = annexes.data && tab !== "interp" && !activeFilters ? findAnnex(annexes.data, q) : [];
  const outside = findBusiness(q);
  const showLaw = tab === "all" || tab === "law", showInterp = tab === "all" || tab === "interp";

  return <>
    {showTech ? <><h1>技術書目備查</h1><p>此處僅查詢手動更新的出版品書目。<Link to="/search">返回法規與函釋搜尋</Link></p></> :
      <><h1 className="sr-only">搜尋法規與函釋</h1><p className="row quick-links"><Link to="/land">農地農用認定</Link> · <Link to="/permit">農業設施容許使用</Link> · <Link to="/facilities">按設施分類查詢</Link></p></>}
    <form role="search" onSubmit={(e) => { e.preventDefault(); if(hasPrivateData(input))return; set("q", input.trim() || null); }} style={{ marginBottom: 12 }}>
      <div className="searchbox">
        <label htmlFor="sq" className="sr-only">搜尋</label>
        <input id="sq" value={input} onChange={(e) => setInput(e.target.value)} placeholder="關鍵字、發文字號、法規名稱＋條號、日期（115/7/28）" />
        <button className="btn">搜尋</button>
      </div>
    </form>
      {hasPrivateData(input) && <p role="alert" className="callout danger">{privateWarning}</p>}
    {!showTech && /分管|切結|共有農地|共有土地|持分|違規面積/.test(q) && <p className="callout">
      <Link to="/land/shared">共有農地農用證明 · 分管契約書圖與違規切結書範本 →</Link>　Word、PDF 及持分面積試算
    </p>}
    {!showTech && tab!=="law" && <div className="row search-scope">
      <label>函釋範圍　<select value={sp.get("field") || ""} onChange={e=>scope("field",e.target.value)}>
        <option value="">全文</option><option value="subject">只查主旨</option><option value="body">只查說明</option><option value="number">只查文號</option>
      </select></label>
      <label>收錄來源　<select value={sp.get("source") || ""} onChange={e=>scope("source",e.target.value)}>
        <option value="">不限</option>{Object.entries(sourceNames).map(([v,name])=><option value={v} key={v}>{name}</option>)}
      </select></label>
      <Link to="/disputes">實務爭點庫 →</Link>
    </div>}
    {!showTech && res.split ? <p className="small">沒有資料完整包含「{q}」，已拆成主題詞查詢。{res.split.ignored.length>0 && <>「{res.split.ignored.join("」「")}」未納入比對。</>}</p>
      : !showTech && questionWords(q).length>0 && <p className="small">已將提問拆成主題詞，請核對原文及個案條件。</p>}
    {!showTech && res.eased && <div className="callout" role="status">沒有資料同時提到所有的詞。以下是只查「{res.eased.kept.join("」「")}」的結果，沒有比對「{res.eased.dropped.join("」「")}」。
      {res.eased.options.length>0 && <div className="chips">{res.eased.options.map(x=><button key={x.word} className="chip" onClick={()=>set("q",x.word)}>改查 {x.word}（{x.count} 筆）</button>)}</div>}</div>}
    {!showTech && TXG_TOWNS.test(q) && <p className="callout info">{q.match(TXG_TOWNS)![0].replace(/區$/, "")}區屬臺中市。函釋很少寫到鄉鎮名稱，請查<Link to="/laws?county=臺中市">臺中市規定</Link>，或到<Link to="/overlay">地籍套繪</Link>找地段地號。</p>}
    {!showTech && suggested.length>0 && <div className="chips research-tools"><strong>相關爭點</strong>{suggested.map(({p})=>
      <Link className="chip" to={p.url} key={p.label}>{p.label}</Link>)}</div>}
    {showInterp && res.relaxed.length>0 && <div className="callout">沒有同時符合所有主題的函釋，以下可放寬為單一主題查詢。
      <div className="chips">{res.relaxed.map(x=><button key={x.term} className="chip" onClick={()=>set("q",x.term)}>{x.term}（{x.count} 筆參考）</button>)}</div></div>}
    {!showTech && outside && <div className="callout info"><strong>{outside.name}</strong>的部分規定不在本站收錄範圍。{outside.note}
      <div className="chips">{outside.official.map(([n, code]) => <a className="chip" key={code} href={officialUrl(code)} target="_blank" rel="noopener noreferrer">{n} ↗</a>)}{outside.tools.slice(0, 2).map(([n, to]) => <Link className="chip" key={n} to={to}>{n}</Link>)}<Link className="chip" to="/work">業務總覽</Link></div></div>}
    {faq.data && matchFaq(faq.data.items, q).map(x => <p className="callout info" key={x.id}><strong>常見問題　</strong><Link to={"/faq?id=" + x.id}>{x.q}</Link></p>)}
    <QueryInfo pq={pq} man={man} />
    {showInterp && res.cited.map(e => <section className="callout" key={e.no}>
      <strong>{e.no}　僅見引用</strong>
      <p>本站尚未收錄原函。以下來源頁列有此文號，供追查使用，未套用其他篩選。</p>
      <ul>{e.citations.map(({source, date, alternates}) => <li key={source.id}>
        <Link to={"/interp/" + source.id}>{source.no}　{source.s}</Link>
        {alternates.map((r,i) => <Link key={r.id} to={"/interp/" + r.id}>　同文另頁 {i+1}</Link>)}
        {dateWarning(source, date) && <p>{dateWarning(source, date)}</p>}
      </li>)}</ul>
      <Link to={"/afa?group=cited&q=" + encodeURIComponent(e.no)}>查看引文日期、摘錄及洽詢範本 →</Link>
    </section>)}
    {showInterp && !res.cited.length && /農糧|農授糧|^\d{7,}/.test(q) && <p><Link to={`/afa?q=${encodeURIComponent(q === "農糧署" ? "" : q)}`}>農糧署函釋與引文追查 → 含農授糧字及僅見引用的文號</Link></p>}
    <div className="layout-search">
      <aside className="card filters" aria-label="篩選條件">
        <details open={wide}><summary><strong>篩選條件</strong>{activeFilters > 0 && <span className="tag neutral" style={{ marginLeft: 6 }}>已套用 {activeFilters}</span>}</summary>
        {!showTech && <>
        <label htmlFor="f-law">相關法規</label>
        <select id="f-law" value={sp.get("law") || ""} onChange={(e) => set("law", e.target.value || null)}>
          <option value="">不限</option>{Object.entries(man.law_names).map(([id, n]) => <option key={id} value={id}>{n}</option>)}
        </select>
        </>}
        <label htmlFor="f-ag">來源機關</label>
        <select id="f-ag" value={sp.get("agency") || ""} onChange={(e) => set("agency", e.target.value || null)}>
          <option value="">不限</option>{Object.entries(man.agency_names).map(([id, n]) => <option key={id} value={id}>{n}{ALL_AGENCIES_INTERP.includes(id) ? "" : ""}</option>)}
        </select>
        {!showTech ? <>
        <label htmlFor="f-from">發布期間（民國或西元）</label>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input id="f-from" aria-label="起日" key={"from" + (sp.get("from") || "")} placeholder="105/1/1" defaultValue={sp.get("from") || ""} onBlur={(e) => set("from", e.target.value.trim() || null)} />
          <input aria-label="迄日" key={"to" + (sp.get("to") || "")} placeholder="115/12/31" defaultValue={sp.get("to") || ""} onBlur={(e) => set("to", e.target.value.trim() || null)} />
        </div>
        {["from", "to"].some(k => sp.get(k) && !rocToIso(sp.get(k)!)) && <p role="alert" className="area-notes"><span className="error">日期要填完整年月日，例如 105/1/1。填錯的日期沒有套用。</span></p>}
        <label htmlFor="f-tp">函釋業務主題（系統自動標記）</label>
        <select id="f-tp" value={sp.get("topic") || ""} onChange={(e) => set("topic", e.target.value || null)}>
          <option value="">不限</option>{Object.entries(man.topics.legal_topics).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <label htmlFor="f-v">函釋效力查核資訊</label>
        <select id="f-v" value={sp.get("validity") || ""} onChange={(e) => set("validity", e.target.value || null)}>
          <option value="">不限</option>{Object.entries(VALIDITY_SHORT).map(([k, v]) => <option key={k} value={k}>{v}（{man.validity_counts[k] || 0}）</option>)}
        </select>
        <label htmlFor="f-h">改制前（112/8/1 前）文件</label>
        <select id="f-h" value={sp.get("hist") || ""} onChange={(e) => set("hist", e.target.value || null)}>
          <option value="">不限</option><option value="only">僅改制前機關</option><option value="exclude">排除改制前機關</option>
        </select>
        </> : <>
        <label htmlFor="f-tt">技術主題（系統自動標記）</label>
        <select id="f-tt" value={sp.get("ttopic") || ""} onChange={(e) => set("ttopic", e.target.value || null)}>
          <option value="">不限</option>{Object.entries(man.topics.technical_topics).map(([k, v]) => <option key={k} value={k}>{v.group}－{v.label}</option>)}
        </select>
        </>}
        <label htmlFor="f-s">排序</label>
        <select id="f-s" value={sort} onChange={(e) => set("sort", e.target.value === "relevance" ? null : e.target.value)}>
          <option value="relevance">相關性</option><option value="date">日期（新到舊）</option>{!showTech && <option value="seen">函釋首次收錄時間</option>}
        </select>
        <p style={{ marginTop: 12 }}><Link to={showTech ? "/search?type=tech" : "/search"} className="small">清除所有條件</Link></p>
        </details>
      </aside>
      <section>
        {!showTech && <div className="tabs" role="tablist">
          {([["all", "全部"], ["law", `法規條文 ${counts.law}`], ["interp", `函釋 ${counts.interp}`]] as [Tab, string][]).map(([k, l]) =>
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => set("type", k === "all" ? null : k)}>{l}</button>)}
        </div>}
        {showTech && !counts.tech && <p>查無相符書目。</p>}
        {!showTech && (showLaw ? counts.law : 0) + (showInterp ? counts.interp : 0) === 0 && !annexHits.length && !(showInterp && res.cited.length) && <NoResults q={q} />}
        {annexHits.length > 0 && page === 1 && <ResultBlock title="設施附表" total={annexHits.length}>
          <AnnexNotice data={annexes.data!} />
          {annexHits.map(h => <AnnexCard key={h.item.id} data={annexes.data!} hit={h} />)}
          <Link to={"/annex?q=" + encodeURIComponent(q)}>在附表速查中看全部 →</Link>
        </ResultBlock>}
        {showLaw && !annexHits.length && res.arts.length === 0 && pq.terms.length > 0 && FACILITY_WORDS.some((w) => q.includes(w)) && <div className="callout info small" style={{ marginBottom: 10 }}>
          農業設施之種類、名稱、面積與條件多規定於「申請農業用地作農業設施容許使用審查辦法」<strong>附表一至附表五</strong>（官方 PDF），條文本文不一定出現設施名稱。
          請至 <Link to="/law/M0020022">審查辦法</Link> 頁面下方「附表／附件」開啟官方附表查閱。</div>}
        {tab === "all" && <p className="small muted">主題與法規關聯含系統比對，請核對原文、修法及適用條件。</p>}
        {showLaw && res.arts.length > 0 && <ResultBlock title="法規條文" total={res.arts.length} more={tab === "all" ? () => set("type", "law") : undefined}>
          {(tab === "all" ? res.arts.slice(0, 5) : res.arts.slice((page - 1) * SIZE, page * SIZE)).map(({ a }) =>
            <div key={a.law.id + a.key} className="result">
              <div className="meta"><TypeTag kind={a.law.lv === "行政規則" ? "rule" : "law"} /><span>{a.law.n}</span>{a.law.cty && <LocalTag county={a.law.cty} />}{a.chapter && <span>{a.chapter}</span>}<span>修正 {roc(a.law.md)}</span></div>
              <h3><Link to={`/law/${a.law.id}#${articleAnchor(a.key)}`}>{a.law.n} {a.label}</Link></h3>
              <div className="snip"><Hl text={a.text} terms={pq.terms} /></div>
              <Choose id={articleId(a.law.id,a.key)} />
            </div>)}
          {tab === "law" && <Pager page={page} total={res.arts.length} size={SIZE} onPage={(p) => set("page", String(p))} />}
        </ResultBlock>}
        {showInterp && res.interps.length > 0 && <ResultBlock title="函釋" total={res.interps.length} more={tab === "all" ? () => set("type", "interp") : undefined}>
          {(tab === "all" ? res.interps.slice(0, 8) : res.interps.slice((page - 1) * SIZE, page * SIZE)).map(({ r,other }) =>
            <div key={r.id} className="result">
              <div className="meta"><TypeTag kind="interp" /><span>{letterDate(r.d, r.yh)}</span><span>{r.ag || "（未載機關）"}</span>{r.h && <span className="tag neutral">改制前</span>}<CourseTag fl={r.fl} /><ValidityTag status={r.v} />
                {r.cat && r.cat !== "解釋函" && <span className="tag neutral">{r.cat}</span>}</div>
              <h3><Link to={`/interp/${r.id}`}><Hl text={r.s || "（無主旨）"} terms={pq.terms} max={300} /></Link></h3>
              <div className="row tiny muted"><span>{r.no}</span><CopyButton text={r.no} label="複製字號" />{other.map((x,i)=><Link key={x.id} to={"/interp/"+x.id}>同文另頁 {i+1}</Link>)}</div>
              {r.c && <div className="snip"><strong>{r.kind==="excerpt"?"講義摘錄":"內文摘錄"}　</strong><Hl text={r.c} terms={pq.terms} max={176} /></div>}
              <div className="row small">
                {r.tp.slice(0,2).map(t=><Link key={t} className="chip" to={"/search?type=interp&topic="+t}>{man.topics.legal_topics[t]?.label || t}</Link>)}
                {r.rel.slice().sort((a,b)=>Number(!!b[1])-Number(!!a[1])).slice(0,2).map(([l,k],i)=>
                  <Link key={i} to={"/law/"+l+(k?"#"+articleAnchor(k):"")}>{man.law_names[l] || l} {k && articleName(k)}</Link>)}
              </div>
              {sort==="seen" && r.seen && <div className="tiny muted">首次收錄 {dt(r.seen)}</div>}
              <LetterTools r={r}/>
            </div>)}
          {tab === "interp" && <Pager page={page} total={res.interps.length} size={SIZE} onPage={(p) => set("page", String(p))} />}
        </ResultBlock>}
        {showTech && res.tech.length > 0 && <ResultBlock title="農業技術參考資料" total={res.tech.length}>
          <div className="callout tech small">技術參考資料僅供農業經營合理性與設施需求之專業參考，<strong>不具法規或函釋效力</strong>，不能據以推論准駁。</div>
          {(res.tech.slice((page - 1) * SIZE, page * SIZE)).map(({ r }) =>
            <div key={r.id} className="result">
              <div className="meta"><TypeTag kind="tech" /><span>{man.agency_names[r.ag] || r.ag}</span><span>{r.se} {r.is}</span>{r.d && <span>{roc(r.d)}</span>}</div>
              <h3><Link to={`/tech/${r.id}`}><Hl text={r.t} terms={pq.terms} max={200} /></Link></h3>
              {r.au && <div className="tiny muted">{r.au}</div>}
            </div>)}
          {tab === "tech" && <Pager page={page} total={res.tech.length} size={SIZE} onPage={(p) => set("page", String(p))} />}
        </ResultBlock>}
      </section>
    </div>
  </>;
}

function ResultBlock({ title, total, more, children }: { title: string; total: number; more?: () => void; children: React.ReactNode }) {
  return <div className="card" style={{ marginBottom: 14 }}>
    <div className="row"><h2 style={{ margin: 0 }}>{title}</h2><span className="muted small">共 {total.toLocaleString()} 筆</span><div className="spacer" />
      {more && total > 0 && <button className="btn ghost small" onClick={more}>只看{title} →</button>}</div>
    {children}
  </div>;
}

function QueryInfo({ pq, man }: { pq: ParsedQuery; man: Manifest }) {
  const bits: string[] = [];
  if (pq.docno) bits.push(`發文字號：${pq.docno}`);
  if (pq.date) bits.push(`日期：${roc(pq.date, true)}（${pq.date}）`);
  if (pq.lawHint) bits.push(`法規：${man.law_names[pq.lawHint]}`);
  if (pq.article) bits.push(`條號：${pq.article.startsWith("P") ? pq.article : "第 " + pq.article + " 條"}`);
  pq.terms.forEach((g) => bits.push(g.length > 1 ? `「${g[0]}」（延伸詞：${g.slice(1).join("、")}）` : `「${g[0]}」`));
  if (!bits.length) return null;
  return <p className="small muted">查詢解析：{bits.join("；")}</p>;
}

function NoResults({ q }: { q: string }) {
  return <div className="card"><h2>查無符合資料</h2>
    <ul className="small">
      <li>改用較短或較通用的詞，例如「資材」而非「農業資材室申請」。</li>
      <li>多個詞以空白分隔時，除「農地」「申請」等通用字外須全部符合，可刪減詞彙。</li>
      <li>發文字號請輸入完整字號，如「農保規字第1150230515號」，或僅輸入數字部分。</li>
      <li>條號查詢請同時輸入法規名稱，如「農業發展條例第8條之1」。</li>
      <li>查無資料不代表官方無相關規定；本站收錄範圍見 <Link to="/sources">資料來源</Link>。</li>
    </ul>
    {q && <p className="small">也可至官方系統查詢：<a href="https://rmis.ardswc.gov.tw/Web/Search.aspx" target="_blank" rel="noopener noreferrer">農地及農舍法規檢索系統</a>、<a href="https://law.moj.gov.tw/" target="_blank" rel="noopener noreferrer">全國法規資料庫</a>。</p>}
  </div>;
}
