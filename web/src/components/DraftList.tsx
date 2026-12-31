import { download } from "../lib/caseFile";
import { letterDocx } from "../lib/gov";
import { CopyButton } from "./ui";

/** 公文草稿。Word 只含公文內容，可直接接續編輯。 */
export default function DraftList({ drafts }: { drafts: readonly (readonly [string, string])[] }) {
  return <section className="card" id="g-drafts"><h2>文件草稿</h2>
    <p className="small">依上面的紀錄整理，未填處以【】標示。草稿不等於核定，須由承辦人核對條、項、款與函釋後使用。</p>
    {drafts.map(([name, body]) => { const holes = (body.match(/【(?!待核定)[^】]+】/g) || []).length, ready = !body.startsWith("尚不產生"); return <details key={name}><summary>{name}{ready && holes > 0 && <span className="tag warn">還有 {holes} 處待填</span>}</summary>
      <pre className="doc draft">{body}</pre>
      {ready && <div className="row"><button className="btn small" onClick={() => download(name + "草稿.docx", new Uint8Array(letterDocx(body)), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")}>下載 Word</button><CopyButton text={body} label={"複製" + name} /></div>}</details>; })}
  </section>;
}
