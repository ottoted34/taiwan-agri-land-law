import { SITE } from "../lib/title";
import { useShelf, sourceName } from "../lib/library";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getInterpList, getInterps, getLaws, getManifest } from "../lib/data";
import { dt, roc, letterDate } from "../lib/text";
import { ErrorBox, Loading, TypeTag, useAsync, ValidityTag } from "../components/ui";

import { hasPrivateData, privateWarning } from "../lib/privacy";

/** 依承辦最常辦的業務排列，第二欄對應版面位置。 */
const DUTIES = [["/worksheet/cert", "cert", "農用證明", "受理、會勘、補正、核發"], ["/permit-review", "permit", "設施容許", "面積、高度、核定權限"], ["/worksheet/house", "house", "農舍資格", "資格與農地條件"], ["/worksheet/violation", "violation", "違規查報", "查證、移送、複查"], ["/disaster", "disaster", "天然災害", "清冊、勘查、抽樣"], ["/crop-plan", "crop", "轉作休耕", "申報檢核與獎勵試算"], ["/lease", "lease", "三七五租約", "續訂、收回、調處、註銷"], ["/census", "census", "農情調查", "各里彙整與比對"], ["/worksheet/inspect", "inspect", "設施抽查", "完工、改善、廢止"]] as const;

export default function Home() {
  const nav = useNavigate();
  const [feed, setFeed] = useState("最新函釋");
  const {saved,county} = useShelf();
  const [q, setQ] = useState("");
  const m = useAsync(getManifest, []);
  const extra = useAsync(() => Promise.all([getInterpList(), getLaws()]), []);
  const go = (s: string) => nav(`/search?${/[嗎？?]|怎麼|能不能|一小塊/.test(s) ? "type=interp&" : ""}q=${encodeURIComponent(s)}`);
  const man = m.data;
  return <>
    <section className="hero">
      <h1>{SITE}</h1>
      <p className="muted">協助辦業務、查資料的輔助網站。</p>
      <form role="search" onSubmit={(e) => { e.preventDefault(); if(hasPrivateData(q))return; go(q); }}>
        <label htmlFor="q" className="sr-only">搜尋</label>
        <div className="searchbox">
          <input id="q" value={q} onChange={(e) => { setQ(e.target.value); getInterps().catch(() => {}); /* 開始輸入時才預載全文索引 */ }} placeholder="輸入問題、關鍵字或函釋文號" autoFocus />
          <button className="btn" type="submit">搜尋</button>
        </div>
      </form>
      {hasPrivateData(q) && <p role="alert" className="callout danger">{privateWarning}</p>}
      <div className="row examples"><span>試試看</span>{["農地鋪水泥能不能核發農證","資材室可以裝廁所嗎","容許過期怎麼辦"].map(t=><button key={t} onClick={()=>go(t)}>{t}？</button>)}</div>
      <nav aria-label="辦業務" className="field-map">{DUTIES.map(([path, id, label, hint]) => <Link key={path} to={path} className={"f-" + id}><strong>{label}</strong><span>{hint}</span></Link>)}</nav>
      <p className="row home-links"><Link to="/work">全部 18 項業務</Link><Link to="/faq">常見問題</Link><Link to="/annex">設施附表</Link><Link to="/forms">表單下載</Link><Link to="/updates">最近更新的法規與函釋</Link>{county&&<Link to="/regions">{county}規定</Link>}<a href="./guides/overview.pdf" target="_blank" rel="noreferrer">一頁使用說明（PDF）</a></p>
    </section>

    {m.error && <ErrorBox msg={m.error} />}
    {!man && !m.error && <Loading />}
    {man && <>
      {Object.entries(man.source_checks || {}).some(([key, check]) => key !== "datamoa-publications" && check.last_status !== "ok") &&
        <p className="callout small">部分來源未完成更新，已保留先前收錄的資料。<Link to="/sources">查看各來源的同步狀態</Link></p>}
      {extra.data && (() => {
        const [its, laws] = extra.data;
        const ib = new Map(its.map((i) => [i.id, i]));
        const lb = new Map(laws.map((l) => [l.id, l]));
        const list = (feed==="我的收藏" ? Object.keys(saved).reverse().slice(0,8) : man.latest.interps).flatMap(id=>ib.get(id) || []);
        return <section className="card" aria-labelledby="feed"><h2 id="feed" className="sr-only">最新資料</h2>
          <div className="tabs">{["最新函釋","法規異動","我的收藏"].map(f=>
            <button key={f} className={f===feed?"on":""} aria-pressed={f===feed} onClick={()=>setFeed(f)}>{f}</button>)}</div>
          {feed==="法規異動" ? <>
            {man.latest.laws.flatMap(id=>lb.get(id) || []).map(l=><div key={l.id} className="result">
              <div className="meta"><TypeTag kind={l.lv==="行政規則"?"rule":"law"} />修正 {roc(l.md)}</div>
              <h3><Link to={"/law/"+l.id}>{l.n}</Link></h3></div>)}
            <Link to="/laws">全部法規 →</Link></> : <>
            {list.map(r=><div key={r.id} className="result">
              <div className="meta">{sourceName(r)}　{letterDate(r.d,r.yh)}　{r.no}<ValidityTag status={r.v}/></div>
              <h3><Link to={"/interp/"+r.id}>{r.s || r.no}</Link></h3></div>)}
            {feed==="我的收藏" ? <Link to="/library">管理收藏與最近瀏覽 →</Link> :
              <Link to={"/search?type=interp&sort=date"}>更多函釋 →</Link>}
          </>}
          <p className="small muted">收錄 {man.counts.laws} 部法規、{man.counts.interps.toLocaleString()} 筆函釋與課程摘錄，{dt(man.last_success_any)} 更新。</p>
        </section>;
      })()}
    </>}
  </>;
}
