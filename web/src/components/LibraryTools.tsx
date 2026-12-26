import { Link } from "react-router-dom";
import { save, select, useShelf, citation, sourceName } from "../lib/library";
import type { InterpIdx } from "../lib/types";
import { CopyButton } from "./ui";

export function Choose({id}: {id:string}) {
  const {selected} = useShelf();
  const on = selected.includes(id);
  return <button className="btn ghost small no-print" aria-pressed={on} onClick={()=>select(id)}>{on ? "已選取 ✓" : "選取比較／匯出"}</button>;
}

export function LetterTools({r}: {r:InterpIdx}) {
  const {saved, temporary} = useShelf();
  const on = !!saved[r.id];
  return <div className="row no-print letter-tools">
    <span className="tag neutral">{sourceName(r)}</span>
    <CopyButton text={citation(r)} label="複製引用" />
    <button className="btn ghost small" aria-pressed={on} onClick={()=>save(r.id,on ? undefined : "未分類")}>{on ? "★ 已收藏" : "☆ 收藏"}</button>
    <Choose id={r.id} />
    <Link className="small" to={"/interp/"+r.id+"#links"}>相關函釋</Link>
    {temporary && <small>目前僅暫存於本頁</small>}
  </div>;
}

export function SelectionBar() {
  const {selected} = useShelf();
  return selected.length ? <div className="selection-bar no-print"><Link to="/library?view=selected">已選 {selected.length} 筆 · 比較與匯出 Word →</Link></div> : null;
}
