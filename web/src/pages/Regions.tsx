import Exports from "../components/Exports";
import { regionalSheet, scanStatus } from "../lib/regional";
import { LocalFinder, LocalRecord } from "../components/LocalTexts";
import RegionalTable from "../components/RegionalTable";
import { useShelf } from "../lib/library";
import { hasPrivateData, privateWarning } from "../lib/privacy";
import { Link, useSearchParams } from "react-router-dom";
import { ErrorBox, Loading, useAsync, CourseTag, ValidityTag, Pager } from "../components/ui";
import { getManifest, getLaws, getInterps } from "../lib/data";
import { contains } from "../lib/research";
import { letterDate, roc } from "../lib/text";

export default function Regions() {
  const {county:preferred}=useShelf();
  const [params,set] = useSearchParams();
  const {data,error} = useAsync(() => Promise.all([getManifest(), getLaws(), getInterps()]), []);
  if (error) return <ErrorBox msg={error}/>;
  if (!data) return <Loading/>;
  const [man,laws,rows] = data;
  const counties = man.counties || [];
  const area = params.get("area")?.replace("台", "臺");
  const county = counties.find(c=>c.name===(area||preferred)) || counties[0];
  if (!county) return <p>尚未載入縣市清單。</p>;
  const q = params.get("q") || "";
  const active = county.name;
  const local = laws.filter(l=>l.cty===active);
  const refs = rows.filter(r=>contains([r.ag,r.s,r.c].join(" "),active) && contains([r.ag,r.no,r.s,r.c].join(" "),q));
  const page = Math.max(1, Math.min(Math.ceil(refs.length/10), Number(params.get("page")) || 1));
  return <>
    <h1>縣市法規與相關公文</h1>
    <p>按所在地查看本站已收錄的地方規定，或至政府網站查找最新公告。公文依機關名稱、主旨與內文比對，可能提到其他縣市，亦可能引用改制前資料。</p>
    <RegionalTable counties={counties} laws={laws} area={active}/>
    <LocalFinder counties={counties} key={params.get("text")||""}/>
    <details className="card research-head">
      <summary>下載地方規定查核表（{active}或全部縣市）</summary>
      <p className="small">每縣市列出官方入口、已收錄法規、待核項目、申辦連結及核對欄。找不到資料時，請向主管機關查詢。</p>
      <h2 className="annex-title">{active}</h2>
      <Exports name={active+"地方規定查核表"} entries={[regionalSheet(county,laws)]} version={man.built_at}/>
      <h2 className="annex-title">全部 {counties.length} 縣市</h2>
      <Exports name="各縣市地方規定查核表" entries={counties.map(c=>regionalSheet(c,laws))} version={man.built_at}/>
    </details>
    <p className="small muted">標有圓點的縣市另附修正公告或待查核的目錄。</p>
    <div className="county-list">{counties.map(c => <button key={c.name} className={c.name===active?"btn":"btn ghost"} aria-pressed={c.name===active} onClick={()=>set({area:c.name,q})}>{c.name}{!!(c.announcements?.length || c.directory?.length) && <span aria-label="有公告或目錄" title="有公告或目錄"> •</span>}</button>)}</div>
    <section className="card research-head">
      <h2>{active}　<span className="tag neutral">{county.checked ? "本站收錄 "+local.length+" 部" : "地方規定待人工查核"}</span></h2>
      <div className="chips">
        {county.law_system && <a className="chip" target="_blank" rel="noreferrer" href={county.law_system}>官方法規查詢 ↗</a>}
        {county.portal && <a className="chip" target="_blank" rel="noreferrer" href={county.portal}>縣市政府網站 ↗</a>}
        <Link className="chip" to="/sources#local">查核與收錄說明</Link>
      </div>
      <p className="small muted">依<a href="https://law.moj.gov.tw/RelatedWebsite.aspx" target="_blank" rel="noreferrer">法務部縣市法規連結</a>整理。
        入口連線結果與全文查核分開列示。若無法連線，可由縣市政府網站洽詢。
      </p>
      {county.scan && <p className="small">最近入口檢查　{roc(county.scan.checked)} · {scanStatus(county)}　<a href={"https://github.com/ottoted34/taiwan-agri-land-law/actions/runs/"+county.scan.run} target="_blank" rel="noreferrer">盤點紀錄 ↗</a></p>}
      {local.length>0 ? <ul>{local.map(l=><li key={l.id}><Link to={"/law/"+l.id}>{l.n}</Link></li>)}</ul> :
        <p className="small">尚無經管理者查核的地方全文，請向當地主管機關核對審查要點、申請表件及附圖要求。</p>}
      {!!county.previews?.length && <>
        <h3>官方正文待核（{county.previews.length}）</h3>
        <p className="callout small">擷取自地方主管法規系統，已檢查名稱及條次連續性。效力與附件內容仍待人工複核，不列入正式法規及案件審查。</p>
        {county.previews.map(t=><LocalRecord key={t.id+"-"+params.get("text")} doc={t} selected={t.id===params.get("text")}/>)}
      </>}
      {!!county.services?.length && <>
        <h3>農業局處申辦與問答</h3>
        <p className="small">可由申辦頁查閱流程、表單或附檔。請核對適用時間及地區，地方問答不能代替農糧署原函。</p>
        <ul>{county.services.map(x => <li key={x.url}><a target="_blank" rel="noreferrer" href={x.url}>{x.title} ↗</a></li>)}</ul>
      </>}
      {!!county.announcements?.length && <>
        <h3>地方修正公告</h3>
        <p className="small">依<a href="https://law.moj.gov.tw/News/NewsList.aspx?type=q" target="_blank" rel="noreferrer">全國法規資料庫地方法規公告</a>整理。下列為公告日期，現行條文與適用日期請至官方頁面核對。</p>
        <ul>{county.announcements.map(x => <li key={x.url}>
          <a href={x.url} target="_blank" rel="noreferrer">{x.title} ↗</a>
          <div className="small">{roc(x.date)} · {x.change}</div>
        </li>)}</ul>
      </>}
      {!!county.directory?.length && <>
        <h3>官方目錄線索（{county.directory.length}）</h3>
        <p className="small">依 {roc(county.inventory_at)} 官方頁面列出修正或發布日期與文號。待查核全文及現行效力，不列入站內法規數或准駁依據。</p>
        <ul>{county.directory.map(x=><li key={x.url}>
          <a href={x.url} target="_blank" rel="noreferrer">{x.name} ↗</a>
          <div className="small muted">{roc(x.date)} · {x.docno}</div>
        </li>)}</ul>
      </>}
    </section>
    <h2>提及{active}的函釋與摘錄（{refs.length}）</h2>
    <div className="searchbox research-tools"><input aria-label="篩選地方相關公文" type="search" value={q} placeholder="查設施、文號或關鍵字" onChange={e=>{if(hasPrivateData(e.target.value)){alert(privateWarning);return;} set({area:active,q:e.target.value},{replace:true});}}/></div>
    <div className="grid">{refs.slice((page-1)*10,page*10).map(r=><article className="card" key={r.id}>
      <div className="meta">{r.no} · {letterDate(r.d,r.yh)} <CourseTag fl={r.fl}/><ValidityTag status={r.v}/></div>
      <Link to={"/interp/"+r.id}>{r.s || r.no}</Link>
    </article>)}</div>
    <Pager page={page} total={refs.length} size={10} onPage={n=>set({area:active,q,page:String(n)})}/>
  </>;
}
