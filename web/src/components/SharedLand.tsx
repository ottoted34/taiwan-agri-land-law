import { useState } from "react";
import { Link } from "react-router-dom";
import { compareShare } from "../lib/shared";
import { rules } from "../lib/review";

function Downloads({ name, file }: { name: string; file: string }) {
  return <div className="row">
    <a className="btn small" href={`./forms/${file}.docx`} download={name + ".docx"}
      aria-label={name + " Word 下載"}>下載 Word</a>
    <a className="btn small ghost" href={`./forms/${file}.pdf`} target="_blank" rel="noreferrer"
      aria-label={name + " PDF 預覽與列印"}>查看 PDF ↗</a>
  </div>;
}

function ShareCheck() {
  const [values, setValues] = useState(["", "", "", ""]);
  const result = compareShare(values[0], values[1], values[2], values[3]);
  return <details>
    <summary>試算違規面積是否超過持分</summary>
    <p>請填同一地號、同一位違規使用共有人的資料。應有部分面積 ＝ 土地總面積 × 持分分子 ÷ 持分分母。</p>
    <div className="grid cols-2">
      {["土地總面積（平方公尺）", "持分分子", "持分分母", "違規面積（平方公尺）"].map((label, i) =>
        <label key={label}>{label}
          <input value={values[i]} inputMode={i === 1 || i === 2 ? "numeric" : "decimal"}
            placeholder={"例 " + ["1200", "1", "3", "400"][i]}
            onChange={e => setValues(values.map((v, index) => i === index ? e.target.value.trim() : v))}/>
        </label>)}
    </div>
    <p aria-live="polite"><strong>{result}</strong></p>
    <p className="small muted">相等也屬「未大於」。只比對面積，不能據此判定能否核發。數字僅在本頁計算。</p>
  </details>;
}

export default function SharedLand() {
  return <section className="card shared-land">
    <h2>農用證明參考範本</h2>
    <p>共有農地有部分違規時，其他未違規共有人可依
      <Link to={`/law/${rules.land}#a-6`}>認定辦法第 6 條第 6 款</Link>查核自己的應有部分。
      須不影響農業使用，且違規面積未大於違規共有人的應有部分面積。
      除第 7 條一般文件外，依<Link to={`/law/${rules.land}#a-8`}>第 8 條</Link>擇一檢附適用的證明。</p>
    <div className="callout">
      <strong>新北市三峽區公所官方表單</strong>　<a href="https://www.sanxia.ntpc.gov.tw/home.jsp?id=add269b691849146&amp;act=be4f48068b2b0031&amp;dataserno=682f2fe2ab86c88634a0ab012565e7eb" target="_blank" rel="noreferrer">前往公所下載頁 ↗</a>
      <div className="small">請在「相關附件」找「5_分管契約範本」或「6_共有人違規切結書」，均提供 Word、ODT 和 PDF。其他地區請先確認受理機關的格式。</div>
    </div>
    <h3 className="local-forms-title">本站參考版（非官方）</h3>
    <div className="grid cols-2">
      <article>
        <h3>分管契約書圖</h3>
        <p>由全體共有人簽署。第一頁列各人持分、用途和違規情形，第二頁標出各自分管範圍，圖號要和第一頁一致。</p>
        <Downloads name="共有農業用地分管契約書圖" file="shared-agreement"/>
      </article>
      <article>
        <h3>違規使用共有人切結書</h3>
        <p>由違規使用共有人切結違規面積未大於自己的應有部分面積，並附地籍圖標明分管位置。未違規者自述無違規，無法替代這份切結書。</p>
        <Downloads name="違規使用共有人切結書" file="shared-declaration"/>
      </article>
    </div>
    <p className="small">送件前請向土地所在地受理機關確認附件與簽章要求。</p>
    <ShareCheck/>
    <details>
      <summary>全體簽署時，附圖要怎麼畫？</summary>
      <p>建議用地籍圖標出界線、圖號及違規範圍。早期函釋重點是能明確辨識各人範圍，且各共有人認可，未指定繪製方式。該函後法規曾修正，請併核現行規定。
        <Link to="/interp/itp-3632525ae0">農企字第1010121931號</Link></p>
    </details>
    <details>
      <summary>違規切結要附圖嗎？可以自己聲明沒違規嗎？</summary>
      <p>採切結書仍需附標明違規共有人分管位置的地籍圖。申請人自行聲明沒有違規，無法替代違規者的切結。
        <Link to="/interp/itp-8bc55b4611">農企字第1040210027號</Link>、
        <Link to="/interp/itp-d8b1f07bcf">農企字第1060706269號</Link></p>
    </details>
    <details>
      <summary>共有人失聯、死亡或不願切結，能用多數決嗎？</summary>
      <p>可查第 8 條第 1 項第 3 款。依民法第 820 條辦理多數決分管，原則上同意人數與持分合計都要過半，持分合計超過三分之二時不計人數。也可檢附行政機關出具、足以證明分管區位的相關書圖。受理機關仍須調查事證並給予陳述意見機會。
        <Link to="/interp/itp-73de73e7f5">農企字第1040244882號</Link></p>
    </details>
    <details>
      <summary>以前有違規紀錄，能重訂分管或沿用切結書嗎？</summary>
      <p>先核對歷次書圖、違規位置及使用人。主張前次分管有誤須提出佐證，不能只靠重訂契約移轉違規責任。切結書以一案一用為原則，重新申請宜重新切結。
        <Link to="/interp/itp-7c7b794ffe">農企字第1050715873號</Link>、
        <Link to="/interp/itp-a24821e135">農企字第1030738121號</Link></p>
    </details>
    <details>
      <summary>哪些案例即使簽了分管契約仍無法核發？</summary>
      <p>下列函釋均要求就整筆土地認定。請比對個案事實。</p>
      <ul>
        <li>共有農地已興建農舍且有違規使用。<Link to="/interp/itp-ff7311b7e7">農企字第1090236038號</Link></li>
        <li>部分農牧用地供非農業設施性質的露營相關設施使用。<Link to="/interp/itp-66d2649364">農保規字第1132600504號</Link></li>
      </ul>
    </details>
  </section>;
}
