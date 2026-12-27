import { evidenceLines } from "../components/Evidence";
import { hasPrivateData, privateWarning } from "../lib/privacy";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ErrorBox, Loading, useAsync, ValidityTag } from "../components/ui";
import { LetterTools, Choose } from "../components/LibraryTools";
import { website, getInterps, getLaws, getInterp, getManifest } from "../lib/data";
import { articleAnchor, articleName, letterDate, roc } from "../lib/text";
import { articleId, citation, save, sourceName, updateShelf, useShelf } from "../lib/library";
import { exportFile, formats, type Format, type DocumentEntry } from "../lib/word";

export default function Library() {
  const [sp,set] = useSearchParams();
  const view = sp.get("view") || "saved";
  const folder = sp.get("folder");
  const {history,saved,selected,paused,temporary,shared} = useShelf();
  const [message,show] = useState("");
  const [busy,setBusy] = useState(false);
  const d = useAsync(()=>Promise.all([getInterps(),getLaws(),getManifest()]),[]);
  if (d.error) return <ErrorBox msg={d.error}/>;
  if (!d.data) return <Loading/>;
  const [rows,laws,man] = d.data;
  const folders = Array.from(new Set(Object.values(saved)));
  const ids = view==="selected" ? selected : view==="history" ? history :
    Object.keys(saved).filter(id=>!folder || saved[id]===folder).reverse();
  const letters = new Map(rows.map(r=>[r.id,r]));
  const articles = new Map(laws.flatMap(l=>l.a.map(a=>[articleId(l.id,a[0]), {a,l}] as const)));
  function selectedArticle(id:string) {
    const [law,key] = id.split("#");
    return articles.get(articleId(man.law_redirects?.[law] ?? law,key));
  }
  function move(id:string) {
    const label = window.prompt("輸入資料夾名稱，可使用既有名稱",saved[id]);
    if(label && hasPrivateData(label)){show(privateWarning);return;}
    if (label?.trim()) { save(id,label.trim()); if (folder) set({}); }
  }
  async function download(format:Format) {
    setBusy(true); show("");
    try {
      const entries: DocumentEntry[] = [];
      for (const id of ids) {
        const r = letters.get(id);
        const item = selectedArticle(id);
        if (r) {
          const detail = await getInterp(id);
          entries.push({title:r.s || r.no, lines:[citation(r),sourceName(r)+" · "+(man.validity_labels[r.v] || r.v),
            ...r.rel.map(([law,key])=>(man.law_names[law] || law)+(key ? " "+articleName(key) : "")),
            ...evidenceLines(r), r.c || "未載內容", detail.memo || "", ...detail.sources.map(s=>s.url).filter(Boolean),
            website+"#/interp/"+id]});
        } else if (item) {
          const {l,a} = item;
          entries.push({title:l.n+" "+(a[1] || articleName(a[0])), lines:["修正日期 "+roc(l.md),a[3],l.u || "",
            website+"#/law/"+l.id+"#"+articleAnchor(a[0])]});
        } else throw new Error("資料異動");
      }
      exportFile(entries,format,man.built_at);
    } catch {show("有資料無法載入，本次未匯出。請檢查連線或移除失效項目。");}
    finally {setBusy(false);}
  }
  return <>
    <h1>我的資料夾</h1>
    <div className="chips">{[["saved","收藏",Object.keys(saved).length],["history","最近瀏覽",history.length],["selected","比較與匯出",selected.length]].map(([v,name,n])=>
      <Link className={view===v?"btn small":"chip"} to={"/library?view="+v} key={v}>{name} {n}</Link>)}</div>
    <p className="small">只保存在這個瀏覽器，換裝置不會同步。共用電腦可暫停並清除瀏覽紀錄。{shared?"共用模式下只暫存，不記錄瀏覽。":temporary && "儲存空間無法使用，目前僅暫存。"}</p>
    {view==="saved" && <div className="chips"><Link className="chip" to="/library">所有收藏</Link>{folders.map(f=>
      <Link className={"chip"+(folder===f?" on":"")} key={f} to={"/library?folder="+encodeURIComponent(f)}>{f}</Link>)}</div>}
    {view==="history" && <div className="row"><button className="chip" disabled={shared} onClick={()=>updateShelf({paused:!paused})}>{paused?"恢復":"暫停"}記錄</button>
      <button className="chip" onClick={()=>updateShelf({history:[]})}>清除瀏覽紀錄</button><small>保留最近 50 篇函釋</small></div>}
    {!ids.length && <p className="card">這裡還沒有資料。到<Link to="/search?type=interp">函釋搜尋</Link>收藏或選取文件，也可從<Link to="/laws">法規條文</Link>選取條文一起比較。</p>}
    {ids.length>0 && <div className="row research-tools">
      <strong>匯出 {ids.length} 筆</strong>
      {(Object.keys(formats) as Format[]).map(format=><button key={format} className="btn small" disabled={busy} onClick={()=>download(format)}>{busy?"準備中…":formats[format]}</button>)}
      {view==="selected" ? <button className="chip" onClick={()=>updateShelf({selected:[]})}>清空選取</button> :
        <button className="chip" onClick={()=>{updateShelf({selected:[...new Set([...selected,...ids])]}); set({view:"selected"});}}>全部加入比較</button>}
      <span role="status">{message}</span>
    </div>}
    <div className={view==="selected" && ids.length>1 ? "compare-shelf" : "grid"}>
      {ids.map(id=>{
        const r=letters.get(id);
        const item=selectedArticle(id);
        if (item) return <section className="card" key={id}>
          <h2><Link to={"/law/"+item.l.id+"#"+articleAnchor(item.a[0])}>{item.l.n} {item.a[1] || articleName(item.a[0])}</Link></h2>
          <p>修正 {roc(item.l.md)}</p><Choose id={id}/><p className="doc">{item.a[3]}</p></section>;
        if (!r) return <div key={id}>此筆已無法載入 <button className="chip" onClick={()=>{save(id);updateShelf({selected:selected.filter(x=>x!==id),history:history.filter(x=>x!==id)});}}>移除</button></div>;
        return <section className="card" key={id}>
          <div className="meta">{letterDate(r.d,r.yh)}　{r.ag}　{r.no}<ValidityTag status={r.v} /></div>
          <h2><Link to={"/interp/"+id}>{r.s || r.no}</Link></h2>
          <LetterTools r={r}/>
          {view==="saved" && <p><button className="chip" onClick={()=>move(id)}>移至資料夾 · {saved[id]}</button></p>}
          {view==="selected" && <><p className="small">{r.rel.map(([l,k])=><Link key={l+"-"+k} to={"/law/"+l+(k?"#"+articleAnchor(k):"")}>{man.law_names[l]} {k && articleName(k)}　</Link>)}</p>
            <div className="doc">{r.c || "未載內容"}</div></>}
        </section>;
      })}
    </div>
  </>;
}
