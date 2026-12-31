import { Link } from "react-router-dom";
import type { AnnexData } from "../lib/types";
import { annexTitle, type AnnexHit } from "../lib/annex";
import { roc } from "../lib/text";
import { ExtLink } from "./ui";

export function AnnexCard({ data, hit, open }: { data: AnnexData; hit: AnnexHit; open?: boolean }) {
  const { item } = hit;
  const annex = data.annexes.find(a => a.annex === item.annex)!;
  const complete = hit.lines.length === item.rule.split("\n").length;
  return <article className="result annex">
    <div className="meta"><span className="tag law">附表{"一二三四五"[item.annex - 1]}</span><span>{item.category || annex.title}</span></div>
    <h3>{annexTitle(item)}</h3>
    {hit.note && <p className="callout small">{hit.note}</p>}
    {annex.outdated && <p role="alert" className="callout danger small">官方附表已更換檔案，以下可能是舊內容，請以官方 PDF 為準。</p>}
    <div className="doc">{hit.lines.join("\n")}</div>
    {!complete && <p className="small muted">以上為節錄。全部條件請展開下方查看。</p>}
    <details open={open}><summary>{complete ? "可申請用地" : "完整條件與可申請用地"}</summary>
      {/\n|^指/.test(item.name) && <><h4>包含細目</h4><div className="doc">{item.name}</div></>}
      {!complete && <><h4>申請基準或條件</h4><div className="doc">{item.rule}</div></>}
      <h4>可申請用地別</h4><div className="doc">{item.land}</div>
    </details>
    <p className="small"><ExtLink href={annex.url}>官方附表 PDF（第 {item.pages.join("、")} 頁）</ExtLink></p>
  </article>;
}

export function AnnexNotice({ data }: { data: AnnexData }) {
  return <p className="small muted">文字取自<Link to={"/law/" + data.law}>容許使用審查辦法</Link>（{roc(data.modified_date, true)}修正）附表，數字未換算。
    縣市可能另有較嚴的高度、面積或程序規定，請併查<Link to="/regions">縣市規定</Link>。</p>;
}
