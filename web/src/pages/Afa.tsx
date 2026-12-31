import { LetterTools } from "../components/LibraryTools";
import { Link, useSearchParams } from "react-router-dom";
import { CopyButton, CourseTag, ErrorBox, Loading, useAsync, ValidityTag } from "../components/ui";
import { getInterps, getLaws } from "../lib/data";
import { afaEntries, dateWarning, groups, matches, needsOriginal, requestList } from "../lib/afa";
import { letterDate, roc } from "../lib/text";

export default function Afa() {
  const [params, setParams] = useSearchParams();
  const { data, error } = useAsync(async () => afaEntries(...await Promise.all([getInterps(), getLaws()])), []);
  if (error) return <ErrorBox msg={error} />;
  if (!data) return <Loading />;
  const q = params.get("q") || "";
  const group = params.get("group") || "";
  const hits = data.filter(e => matches(e, q));
  const pending = hits.filter(needsOriginal);
  const visible = group === "pending" ? pending : hits.filter(e => !group || group === e.group);
  const list = requestList(visible, location.origin + location.pathname);
  return <>
    <h1>農糧署函釋與引文追查</h1>
    <div className="chips research-tools"><Link className="btn small" to="/courses">按教育訓練講義查文號</Link>
      <Link className="chip" to="/regions">查縣市來源</Link>
      <Link className="chip" to="/remedies">追查裁判與訴願</Link>
    </div>
    <p>找縣市政府收過的函？先查縣市、文號或設施名稱，再從引用公文確認日期、收文機關與案由。</p>
    <div className="callout">「僅見引用」依主旨與內文中的文號彙整，可能包含詢問函或轉函。「追查方向」依來源頁整理，收發文及附件是否留存仍需向機關確認。摘錄來自引用文件，已整理空白，不能當作原函結論。可持文號向發文或收文機關洽詢公開版本。</div>
    <p className="small">「其他公文提及農糧署」按主旨與內文比對，提及機關不代表採納其意見。各類按資料筆數計算，同文號可能有多個來源。「農糧署名下」沿用本站機關分類，含推定及課程摘要。「農授糧字」以農委會或農業部名義發文。其他農糧字頭僅供查找，發文機關以原件為準。法規沿革另列修正令與函文，部分早於農糧署成立。</p>
    <div className="searchbox">
      <input type="search" aria-label="搜尋農糧相關函文" placeholder="例如：臺中、年糕、1041001706" value={q}
        onChange={e => setParams({ group, q: e.target.value }, { replace: true })} />
      <button className="btn" onClick={() => setParams({})}>重設</button>
    </div>
    {group === "cited" && <div className="chips">
      <span className="small">依地方收發文線索查找</span>
      {["新北市", "臺中市", "屏東縣", "雲林縣", "宜蘭縣", "臺東縣"].map(area =>
        <button key={area} className={q === area ? "btn small" : "chip"} aria-pressed={q===area}
          onClick={() => setParams({group, q:q===area ? "" : area})}>{area}</button>)}
    </div>}
    <div className="chips" style={{ margin: "16px 0" }}>
      <button className={group === "pending" ? "btn" : "chip"} aria-pressed={group === "pending"}
        onClick={() => setParams({q,group:"pending"})}>待查原函 {pending.length}</button>
      {Object.entries({ "": "全部", ...groups }).map(([key, label]) =>
        <button key={key} className={group === key ? "btn" : "chip"} aria-pressed={group === key}
          onClick={() => setParams({ q, group: key })}>{label} {hits.filter(e => !key || e.group === key).length}</button>)}
    </div>
    {list && <div className="chips research-tools">
      <a className="btn small" download="農糧待查文號.txt" href={"data:text/plain;charset=utf-8," + encodeURIComponent("\uFEFF農糧相關待查文號（請核對原函）\r\n\r\n" + list)}>下載待查清單</a>
      <CopyButton label="複製待查文號及來源" text={list}/>
      <span className="small">依目前篩選，含僅見引用及農糧相關講義摘錄。</span>
    </div>}
    {!visible.length && <p>此分類查無符合資料，請改用文號數字或切換至全部。</p>}
    <div className="grid">
      {visible.map(({ no, group, record, context, citations, law }) =>
        <article className="card" key={record?.id || (law ? law.id + no + context : no)}>
          <div className="meta"><span className="tag neutral">{groups[group]}</span>
            <h2 className="annex-title">{no}</h2> <CopyButton text={no} label="複製文號" />
            {record?.fl.includes("course_summary") && group !== "mention" &&
              <CopyButton label="複製洽詢範本" text={`您好，從${record.courses?.join("、") || "教育訓練講義"}查得「${no}」摘錄。敬請協助確認發文日期、主旨及是否有後續變更，並提供可公開之原函及附件或查閱網址。如涉及個資，請提供遮蔽後版本。謝謝。`}/>}
            {group === "cited" && <CopyButton label="複製洽詢範本"
              text={`您好，查「${citations[0].source.no}」的公開頁面列有${citations[0].date ? roc(citations[0].date, true) + " " : ""}「${no}」。${citations.length > 1 ? "另見" + citations.slice(1).map(c => "「" + c.source.no + "」").join("、") + "。" : ""}請問貴機關是否保存該函及附件？如可公開，敬請提供電子檔或公開查閱網址。如涉及個人資料，敬請提供遮蔽後可公開之部分。謝謝。`} />}
          </div>
          {record && <>
            <LetterTools r={record}/>
            <h3><Link to={`/interp/${record.id}`}>{record.s || no}</Link></h3>
            <div className="meta">{letterDate(record.d, record.yh)} · {record.ag || "未載機關"} <CourseTag fl={record.fl} /> <ValidityTag status={record.v} /></div>
          </>}
          {law && <h3><Link to={"/law/" + law.id}>{law.n}　查看法規沿革</Link></h3>}
          {context && <p className="callout">{context}</p>}
          {citations.length > 0 && <h3>引用此文號的文件（{citations.length}）</h3>}
          {citations.map(({ source, excerpt, date, alternates, lead }) => <div key={source.id}>
            {date && <div className="small"><strong>引文所載日期　{roc(date,true)}</strong>{!record && "（原函待核對）"}</div>}
            {dateWarning(source, date) && <p className="callout small">{dateWarning(source, date)}</p>}
            {lead && <p className="callout"><strong>追查方向　</strong>{lead}</p>}
            <p>{excerpt}</p>
            <div className="small">引用來源 · <Link to={`/interp/${source.id}`}>{source.no}　{source.s}</Link> <CourseTag fl={source.fl} />
              {alternates.map((r,i) => <p key={r.id}><Link to={`/interp/${r.id}`}>同文另頁 {i+1}　查看另一筆來源</Link></p>)}
              {source.citation_pdf && <p><a href={source.citation_pdf} target="_blank" rel="noreferrer">林保署引用公文 PDF ↗</a>（供核對引文，非農糧署原函）</p>}
            </div>
          </div>)}
        </article>)}
    </div>
  </>;
}
