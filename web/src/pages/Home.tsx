import { recent, useShelf, sourceName } from "../lib/library";
import { issues, titles } from "../lib/review";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getInterpList, getInterps, getLaws, getManifest } from "../lib/data";
import { dt, roc, letterDate } from "../lib/text";
import { ErrorBox, Loading, TypeTag, useAsync, ValidityTag } from "../components/ui";

const QUICK = ["農用證明", "部分面積", "休耕", "鋪設水泥", "容許使用", "經營計畫", "資材室", "農機具室", "溫室", "完工檢查", "廢止"];

import { hasPrivateData, privateWarning } from "../lib/privacy";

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
      <h1>農地法規函釋資料庫</h1>
      <p className="muted" style={{ marginTop: 0 }}>用白話提問，或按發文字號、法規條號及日期查詢。</p>
      <form role="search" onSubmit={(e) => { e.preventDefault(); if(hasPrivateData(q))return; go(q); }}>
        <label htmlFor="q" className="sr-only">搜尋</label>
        <div className="searchbox">
          <input id="q" value={q} onChange={(e) => { setQ(e.target.value); getInterps().catch(() => {}); /* 開始輸入時才預載全文索引 */ }} placeholder="輸入問題、關鍵字或函釋文號" autoFocus />
          <button className="btn" type="submit">搜尋</button>
        </div>
      </form>
      {hasPrivateData(q) && <p role="alert" className="callout danger">{privateWarning}</p>}
      <div className="row examples"><span>試試看</span>{["農地鋪水泥能不能核發農證","資材室可以裝廁所嗎","容許過期怎麼辦"].map(t=><button key={t} onClick={()=>go(t)}>{t}？</button>)}</div>
      <nav aria-label="主要入口" className="entries">
        {[
          ["/faq","常見問題","20 題重點，附條文與函釋原文"],
          ["/annex","設施附表","查面積、高度與申請條件"],
          ["/land","農地農用認定","農用證明、共有地與例外情形"],
          ["/permit","設施容許使用","申請、展延、變更與廢止"],
        ].map(([path,label,hint])=><Link key={path} to={path}><strong>{label}</strong><span>{hint}</span></Link>)}
      </nav>
      <p className="row"><Link className="btn small" to="/work">依承辦業務找工具與法規 →</Link>第一次使用？<a href="./guides/overview.pdf" target="_blank" rel="noreferrer">看一頁說明（PDF）</a>　<Link to="/updates">最近更新的法規與函釋 →</Link>{county&&<Link to="/regions">{county}規定</Link>}</p>
      <details className="more-tools"><summary>更多查詢工具</summary>
      <div className="chips" style={{ marginTop: 10 }}>{QUICK.map((k) => <button key={k} className="chip" onClick={() => go(k)}>{k}</button>)}</div>
      <div className="grid cols-2 case-links">
        {(["land","permit"] as const).map(area => <section className="card" key={area}>
          <h2><Link to={"/" + area}>{titles[area]} →</Link></h2>
          <p>{area === "land" ? "核對土地現況、農業使用證明及部分面積例外。" : "核對申請條件、附表與取得容許後的使用情形。"}</p>
          <div className="chips">{issues[area].map(i =>
            <Link className="chip" key={i.id} to={"/" + area + "/" + i.id}>{i.id === "shared" ? "共有土地・分管契約範本" : i.name}</Link>)}</div>
        </section>)}
      </div>
      <nav aria-label="主題查詢" className="research-links">
        {[
          ["/afa","農糧署函釋","比對字號與引用來源"],
          ["/disputes","實務爭點庫","找常見疑義及相關函釋"],
          ["/facilities","設施專區","按 10 類設施找審查資料"],
          ["/regions","縣市規定","查地方規範與相關公文"],
          ["/forms","表件中心","工作紙與申請表件"],
          ["/desk","承辦專區","操作手冊、離線版下載"],
          ["/remedies","裁判與訴願","追查案號與公文引文"],
          ["/courses","教育訓練","按講義查函釋摘錄"],
        ].map(([path,label,hint])=><Link key={path} to={path}><strong>{label} →</strong><span>{hint}</span></Link>)}
      </nav>
      </details>
    </section>

    {m.error && <ErrorBox msg={m.error} />}
    {!man && !m.error && <Loading />}
    {man && <>
      {Object.entries(man.source_checks || {}).some(([key, check]) => key !== "datamoa-publications" && check.last_status !== "ok") &&
        <p className="callout small">部分來源未完成更新，已保留先前收錄的資料。<Link to="/sources">查看各來源的同步狀態</Link></p>}
      <div className="grid cols-4" style={{ marginBottom: 16 }}>
        <Link to="/laws" className="card stat" style={{ textDecoration: "none", color: "inherit" }}><b>{man.counts.laws}</b><span>部法規（{man.counts.articles.toLocaleString()} 條／點）</span></Link>
        <Link to="/search?type=interp" className="card stat" style={{ textDecoration: "none", color: "inherit" }}><b>{man.counts.interps.toLocaleString()}</b><span>筆函釋與課程摘錄</span></Link>
        <Link to="/regions" className="card stat" style={{ textDecoration: "none", color: "inherit" }}><b>{man.counties?.length}</b><span>縣市查詢入口</span></Link>
        <div className="card stat"><b style={{ fontSize: "1rem", paddingTop: 6 }}>{dt(man.last_success_any)}</b><span>最近一次成功同步任一來源（臺灣時間）</span></div>
      </div>

      {extra.data && (() => {
        const [its, laws] = extra.data;
        const ib = new Map(its.map((i) => [i.id, i]));
        const lb = new Map(laws.map((l) => [l.id, l]));
        const list = feed==="最新補收" ? recent(its).slice(0,8) :
          (feed==="我的收藏" ? Object.keys(saved).reverse().slice(0,8) : man.latest.interps).flatMap(id=>ib.get(id) || []);
        return <section className="card">
          <div className="tabs">{["最新函釋","最新補收","法規異動","我的收藏"].map(f=>
            <button key={f} className={f===feed?"on":""} aria-pressed={f===feed} onClick={()=>setFeed(f)}>{f}</button>)}</div>
          {feed==="最新補收" && <p className="small">按本站首次收錄時間排序，包含歷史函文。發文時間另列。</p>}
          {feed==="法規異動" ? <>
            {man.latest.laws.flatMap(id=>lb.get(id) || []).map(l=><div key={l.id} className="result">
              <div className="meta"><TypeTag kind={l.lv==="行政規則"?"rule":"law"} />修正 {roc(l.md)}</div>
              <h3><Link to={"/law/"+l.id}>{l.n}</Link></h3></div>)}
            <Link to="/laws">全部法規 →</Link></> : <>
            {list.map(r=><div key={r.id} className="result">
              <div className="meta">{sourceName(r)}　{letterDate(r.d,r.yh)}　{r.no}
                {feed==="最新補收" && <span>首次收錄 {dt(r.seen)}</span>}<ValidityTag status={r.v}/></div>
              <h3><Link to={"/interp/"+r.id}>{r.s || r.no}</Link></h3></div>)}
            {feed==="我的收藏" ? <Link to="/library">管理收藏與最近瀏覽 →</Link> :
              <Link to={"/search?type=interp&sort="+(feed==="最新補收"?"seen":"date")}>更多函釋 →</Link>}
          </>}
        </section>;
      })()}
    </>}
  </>;
}
