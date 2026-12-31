import { Link } from "react-router-dom";
import type { AnnexData } from "../lib/types";
import { annexTitle, type AnnexHit } from "../lib/annex";
import { roc } from "../lib/text";
import { ExtLink, Report } from "./ui";

export function AnnexCard({ data, hit, open }: { data: AnnexData; hit: AnnexHit; open?: boolean }) {
  const { item } = hit;
  const annex = data.annexes.find(a => a.annex === item.annex)!;
  const complete = hit.lines.length === item.rule.split("\n").length;
  return <article className="result annex">
    <div className="meta"><span className="tag law">附表{"一二三四五"[item.annex - 1]}</span><span>{item.category || annex.title}</span></div>
    <h2 className="annex-title">{annexTitle(item)}</h2>
    {hit.note && <p className="callout small">{hit.note}</p>}
    {annex.outdated && <p role="alert" className="callout danger small">官方附表已更換檔案，以下可能是舊內容，請以下方連結的官方資料為準。</p>}
    {hit.lines.length > 0 && <div className="doc">{hit.lines.join("\n")}</div>}
    {!complete && <p className="small muted">{hit.lines.length ? "以上為節錄。全部條件請展開下方查看。" : "本項條件較多，請展開下方查看全文。"}</p>}
    <details open={open}><summary>{complete ? "可申請用地" : "完整條件與可申請用地"}</summary>
      {/\n|^指/.test(item.name) && <><h3>包含細目</h3><div className="doc">{item.name}</div></>}
      {!complete && <><h3>申請基準或條件</h3><div className="doc">{item.rule}</div></>}
      <h3>可申請用地別</h3><div className="doc">{item.land}</div>
    </details>
    <div className="row small"><span>{annex.url
      ? <ExtLink href={annex.url}>官方附表 PDF{!annex.outdated && `（第 ${item.pages.join("、")} 頁）`}</ExtLink>
      : <Link to={"/law/" + data.law}>到法規頁查看目前的官方附件</Link>}</span><Report what={`附表${"一二三四五"[item.annex - 1]}：${annexTitle(item)}`} path={"/annex?annex=" + item.annex + "&q=" + encodeURIComponent(annexTitle(item))} /></div>
  </article>;
}

export function AnnexNotice({ data }: { data: AnnexData }) {
  return <p className="small muted">文字取自<Link to={"/law/" + data.law}>容許使用審查辦法</Link>（{roc(data.modified_date, true)}修正）附表，數字未換算。
    縣市可能另有較嚴的高度、面積或程序規定，請併查<Link to="/regions">縣市規定</Link>。</p>;
}
