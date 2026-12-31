import { Link } from "react-router-dom";
import { Choice } from "./Tool";
import { ErrorBox, useAsync } from "./ui";
import { getLaw } from "../lib/data";
import type { PermitCase } from "../lib/permit";
import { authority, heightNotes, LOCAL_LAWS, trainingNote } from "../lib/taichung";
import { roc } from "../lib/text";

const RULE = "TXG-GL000357", HEIGHT = "TXG-GL000353";
/** 臺中市案件的核定權限、高度與文件提示。 */
export default function TaichungPanel({ c, patch }: { c: PermitCase; patch: (p: Partial<PermitCase>) => void }) {
  const d = useAsync(() => Promise.all([RULE, HEIGHT].map(getLaw)), []);
  const a = authority(c), h = heightNotes(c), training = trainingNote(c.annexItem), annex = Number(c.annexItem.split("-")[0]);
  const stale = (d.data || []).filter(l => l.modified_date !== LOCAL_LAWS[l.id]);
  return <section className="card" id="txg"><h2>臺中市規定</h2>
    {d.error && <ErrorBox msg={d.error} />}
    {stale.map(l => <p key={l.id} role="alert" className="callout danger">{l.name}已於 {roc(l.modified_date)} 修正，以下提示仍依舊版整理，請核對現行規定。</p>)}
    <div className="area-fields">
      <Choice id="p-kind" label="案件類型" value={c.kind || "new"} set={kind => patch({ kind })} options={[["new", "新申請（含增建、補辦）"], ["change", "變更設計，未增加細目"]]} />
      <Choice id="p-special" label="是否位於都市計畫保護區、原住民保留地、森林區、風景區、國家公園區" value={c.special} empty="請確認" set={special => patch({ special })} options={[["no", "都不是"], ["yes", "是其中一種"]]} /></div>
    {a && <div className={"callout" + (a.who === "office" ? " info" : "")} role="status"><strong>{a.who === "office" ? "公所核定" : a.who === "city" ? "送市府核定" : "核定權限待確認"}</strong>　{a.text}{a.cite && <>（<Link to={`/law/${RULE}`}>審查要點</Link>{a.cite}）</>}
      {c.kind === "change" && <><br />合計以「同項目既有」加「申請面積」計算，請依變更後的數字填寫。</>}</div>}
    {h.rows.length > 0 && <p><strong>高度</strong>　{h.rows.map(r => `${r.name}不超過 ${r.max} 公尺${r.note ? `，${r.note.replace(/。$/, "")}` : ""}`).join("；")}。除另有規定外限一層，由地面量至屋頂（<Link to={`/law/${HEIGHT}`}>高度及樓層審查標準</Link>附表）。</p>}
    {h.rows.length === 0 && c.annexItem && <p><strong>高度</strong>　臺中市標準沒有列出這個細目，依附表及容許辦法第 8 條，不超過 14 公尺。</p>}
    {h.over.length > 0 && <p role="alert" className="area-notes"><span className="warn">申請高度 {c.height} 公尺，超過{h.over.join("、")}。請確認是否屬登記有案的農場、產銷班及其成員或配合主管機關計畫等不受限制的情形（標準第 2 點）。</span></p>}
    <details><summary>臺中市文件與程序提醒</summary><ul>
      <li>份數：要點第 3 點寫五份，中央辦法第 4 條及市府 e 櫃檯寫三份。通知申請人前請先確認。</li>
      {training && <li>{training}</li>}
      <li>土地在都市計畫保護區內，另附地籍登記資料及原有作農業使用的證明（第 3 點）。</li>
      {annex === 1 && c.annexItem === "1-5" && <li>菇類栽培場另附菇菌包買賣契約、出貨證明及廢棄物清運契約（第 8 點）。</li>}
      <li>核定機關應會同有關機關（單位）現勘並製作紀錄（第 17 點）。山坡地須先經水保主管機關審查同意（第 19 點）。</li>
      <li>公所核發同意書後，登錄農地資訊管理系統（第 16 點）。</li>
    </ul></details>
  </section>;
}
