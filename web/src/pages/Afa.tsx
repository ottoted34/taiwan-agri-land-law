import { Link, useSearchParams } from "react-router-dom";
import { CopyButton, CourseTag, ErrorBox, Loading, useAsync, ValidityTag } from "../components/ui";
import { getInterps } from "../lib/data";
import { afaEntries, groups, matches } from "../lib/afa";
import { letterDate } from "../lib/text";

export default function Afa() {
  const [params, setParams] = useSearchParams();
  const { data, error } = useAsync(async () => afaEntries(await getInterps()), []);
  if (error) return <ErrorBox msg={error} />;
  if (!data) return <Loading />;
  const q = params.get("q") || "";
  const group = params.get("group") || "";
  const hits = data.filter(e => matches(e, q));
  const visible = hits.filter(e => !group || group === e.group);
  return <>
    <h1>農糧署函釋與引文追查</h1>
    <p>找縣市政府收過的函？先查文號或設施名稱，再從引用公文確認日期、收文機關與案由。</p>
    <div className="callout">「僅見引用」依內文中的文號彙整，可能包含詢問函或轉函。摘錄來自引用文件，已整理空白，不能當作原函結論。可持文號向發文或收文機關洽詢公開版本。</div>
    <p className="small">「其他公文提及農糧署」按主旨與內文比對，提及機關不代表採納其意見。各類按資料筆數計算，同文號可能有多個來源。「農糧署名下」沿用本站機關分類，含推定及課程摘要。「農授糧字」以農委會或農業部名義發文。其他農糧字頭僅供查找，發文機關以原件為準。</p>
    <div className="searchbox">
      <input type="search" aria-label="搜尋農糧相關函文" placeholder="例如：年糕、溫室、1041001706" value={q}
        onChange={e => setParams({ group, q: e.target.value }, { replace: true })} />
      <button className="btn" onClick={() => setParams({})}>重設</button>
    </div>
    <div className="chips" style={{ margin: "16px 0" }}>
      {Object.entries({ "": "全部", ...groups }).map(([key, label]) =>
        <button key={key} className={group === key ? "btn" : "chip"} aria-pressed={group === key}
          onClick={() => setParams({ q, group: key })}>{label} {hits.filter(e => !key || e.group === key).length}</button>)}
    </div>
    {!visible.length && <p>此分類查無符合資料，請改用文號數字或切換至全部。</p>}
    <div className="grid">
      {visible.map(({ no, group, record, context, citations }) =>
        <article className="card" key={record?.id || no}>
          <div className="meta"><span className="tag neutral">{groups[group]}</span>
            <strong>{no}</strong> <CopyButton text={no} label="複製文號" />
            {!record && <CopyButton label="複製洽詢範本"
              text={`您好，查「${citations[0].source.no}」內文提及「${no}」。請問貴機關是否保存該函及附件？如可公開，敬請提供電子檔或公開查閱網址。如涉及個人資料，敬請提供遮蔽後可公開之部分。謝謝。`} />}
          </div>
          {record && <>
            <h3><Link to={`/interp/${record.id}`}>{record.s || no}</Link></h3>
            <div className="meta">{letterDate(record.d, record.yh)} · {record.ag || "未載機關"} <CourseTag fl={record.fl} /> <ValidityTag status={record.v} /></div>
          </>}
          {context && <p className="callout">{context}</p>}
          {citations.length > 0 && <h4>引用此文號的文件（{citations.length}）</h4>}
          {citations.map(({ source, excerpt }) => <div key={source.id}>
            <p>{excerpt}</p>
            <div className="small">引用來源 · <Link to={`/interp/${source.id}`}>{source.no}　{source.s}</Link> <CourseTag fl={source.fl} /></div>
          </div>)}
        </article>)}
    </div>
  </>;
}
