import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import ListTool, { Table } from "../components/ListTool";
import { Text } from "../components/Tool";
import { CopyButton, ExtLink } from "../components/ui";
import { officialUrl } from "../lib/business";
import { download, today } from "../lib/caseFile";
import { landKey } from "../lib/disaster";
import { cnDate, letterDocx } from "../lib/gov";
import { checkLeases, compensation, decide, EXPIRY_DOCS, householdBalance, LEASE, LEASE_DOCS, leaseLetters, leaseWindow, LIVING, rentCap } from "../lib/lease";
import { blankRow, emptyList, type Cell, type ListCase } from "../lib/listcase";
import { leaseStore as store, planStore } from "../lib/toolStores";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const money = (n: number) => n.toLocaleString("zh-TW", { maximumFractionDigits: 2 });
function sample(): ListCase {
  const c = emptyList(LEASE), base = { section: "測試段", area: "0.2", end: "2026-12-31", natural: "是" };
  const rows: Cell[] = [{ no: "虛構字第 1 號", landNo: "0012-0001", landlord: "L01", tenant: "T01", tApply: "續訂租約", lApply: "未申請", farming: "是" }, { no: "虛構字第 2 號", landNo: "0013", landlord: "L02", tenant: "T02", tApply: "續訂租約", lApply: "收回自耕", farming: "是", self: "是", income: "否", livelihood: "是" }, { no: "虛構字第 3 號", landNo: "0014", landlord: "L03", tenant: "T03" }];
  return { ...c, title: "虛構租約期滿清冊", rows: rows.map((r, i) => ({ ...blankRow(LEASE, []), ...base, ...r, id: "r" + (i + 1) })) };
}
const MONEY: [keyof typeof BLANK, string][] = [["self", "本人全年收入"], ["family", "配偶及同戶直系血親收入"], ["leased", "其中收回耕地的收入（審承租人時扣除）"], ["people", "計入人數"], ["month", "最低生活費（每人每月）"], ["rent", "房租"], ["medical", "醫療及生育費"], ["insurance", "勞保、健保費"], ["loss", "災害損失"]];
const BLANK = { self: "", family: "", leased: "", people: "", month: LIVING.taichung, rent: "", medical: "", insurance: "", loss: "" };
function Household() {
  const [v, set] = useState(BLANK), r = householdBalance(v), touched = !!(v.self || v.people);
  return <section className="card"><h2>收支審核試算</h2><p className="small">判斷「收益是否足以維持一家生活」。出租人、承租人分開各算一次，單位為元。採計期滿前一年，115 年底期滿者為 {LIVING.year} 年。</p>
    <div className="area-fields">{MONEY.map(([k, n]) => <Text key={k} id={"m-" + k} label={n} decimal value={v[k]} set={x => set({ ...v, [k]: x })} />)}</div>
    {touched && (r ? <div className={"callout" + (r.left > 0 && !r.open ? " info" : "")} role="status">收入 {money(r.income)} － 支出 {money(r.spend)}（生活費 {money(r.living)}）＝ <strong>{money(r.left)} 元</strong>。{r.open ? "還有欄位沒填，暫不下結論。沒有這項收支請填 0。" : r.left > 0 ? "結餘為正，足以維持一家生活。" : r.left < 0 ? "結餘為負，不足以維持一家生活。" : "收支相等，手冊沒有寫明這種情形，請洽地政局確認。"}</div> : <p role="alert" className="area-notes"><span className="warn">收入兩欄、人數與最低生活費都要填，沒有收入請填 0。人數須為整數。</span></p>)}
    <p className="small muted">算法依內政部 109 年底工作手冊格式 11 與 13。預設為 {LIVING.year} 年臺中市最低生活費，其他縣市請改數字。房租、醫療、災損須有證明，健保給付與已領救濟金不可列入。115 年底手冊如有不同，以新手冊為準。</p></section>;
}
function Helpers() {
  const [v, set] = useState({ harvest: "", rate: "", value: "", tax: "", improve: "", crop: "" }), put = (k: keyof typeof v) => (x: string) => set({ ...v, [k]: x });
  const rent = rentCap(v.harvest, v.rate), pay = compensation(v.value, v.tax, v.improve, v.crop);
  return <>
    <section className="card"><h2>地租上限與歉收減租</h2>
      <div className="area-fields"><Text id="h-harvest" label="主要作物正產品全年收穫總量（公斤）" decimal value={v.harvest} set={put("harvest")} /><Text id="h-rate" label="災歉後收穫成數（%，沒有災歉免填）" decimal value={v.rate} set={put("rate")} /></div>
      {rent && <p role="status">地租上限 <strong>{money(rent.cap)} 公斤</strong>（千分之三百七十五，第 2 條）。原約定較低者，不得增加。{rent.free && <strong>收穫不及三成，應予免租（第 11 條）。</strong>}</p>}
      <p className="small">承租人因災害請求查勘時，公所租佃委員會應在三日內辦理。可和<Link to="/disaster">災害勘查</Link>一起排，但救助金和減租是兩件事，要分開記錄。</p></section>
    <Household />
    <section className="card"><h2>終止租約的補償試算</h2><p className="small">依第 17 條第 2 項。適用於變更為非耕地使用而終止，以及依第 19 條第 2 項擴大家庭農場收回。</p>
      <div className="area-fields"><Text id="h-value" label="終止當期公告土地現值總額（元）" decimal value={v.value} set={put("value")} /><Text id="h-tax" label="土地增值稅（元）" decimal value={v.tax} set={put("tax")} /><Text id="h-improve" label="改良土地費用的未失效部分（元）" decimal value={v.improve} set={put("improve")} /><Text id="h-crop" label="尚未收穫農作物價額（元）" decimal value={v.crop} set={put("crop")} /></div>
      {v.value && (pay ? <p role="status">（現值 － 增值稅）÷ 3 ＝ {money(pay.third)} 元，合計 <strong>{money(pay.total)} 元</strong>。增值稅以稅捐機關核算為準。</p> : <p role="alert" className="area-notes"><span className="warn">請填有效數字，增值稅不可大於現值。</span></p>)}</section>
    <section className="card"><h2>期滿收回的應附文件</h2><p className="small">依內政部 109 年底期滿處理工作手冊整理。115 年底的手冊尚未取得，份數與費用、所得的採計年度請依新手冊核對。續訂見下一段。</p>
      {EXPIRY_DOCS.map(([name, docs]) => <details key={name}><summary>{name}</summary><ul>{docs.map(x => <li key={x}>{x}</li>)}</ul></details>)}</section>
    <section className="card"><h2>其他租約登記的應附文件（臺中市）</h2><p className="small">登記原因發生起 30 日內申請，公所 10 日內審查完竣，符合者報地政局備查。其他縣市請用當地規定。</p>
      {LEASE_DOCS.map(([name, at, docs]) => <details key={name}><summary>{name}（{at}）</summary><ul>{docs.map(x => <li key={x}>{x}</li>)}</ul></details>)}</section>
    <section className="card"><h2>有爭議時</h2><ol><li>先由公所耕地租佃委員會調解。</li><li>調解不成立，移市府耕地租佃委員會調處。</li><li>不服調處，由市府移送司法機關。沒有經過調解、調處，不得起訴（第 26 條）。</li></ol>
      <p className="small">准否收回自耕的核定，當事人不服時得提起訴願（清理要點第 14 點）。</p></section>
  </>;
}
export default function Lease() {
  const c = store.use(), plans = planStore.use(), now = today(), w = leaseWindow(c.rows[0]?.end || ""), last = c.settings.deadline;
  const check = useCallback((x: ListCase) => {
    const out = checkLeases(x, now), lands = new Set(plans.rows.map(r => landKey(r as { section: string; landNo: string })).filter(Boolean));
    for (const r of x.rows) if (lands.has(landKey(r as { section: string; landNo: string }))) out.set(r.id, [...(out.get(r.id) || []), "同地號有轉作休耕申報，請核對申報人是否為實際耕作人"]);
    return out;
  }, [plans, now]);
  return <>
    <ListTool spec={LEASE} store={store} check={check} sample={sample} printCols={["no", "section", "landNo", "area", "end", "lApply", "tApply"]} hint="雙方申請與審查事實可以先空著，之後逐筆補。"
      summary={r => `${r.no || "未填字號"}　${r.section || "未填地段"} ${r.landNo || "未填地號"}`}
      status={r => { const d = decide(r, now, last); return <span className={"tag " + (d.tone === "ok" ? "law" : d.tone === "act" ? "warn" : "neutral")}>{d.result}</span>; }}
      extra={[["處理提示", r => decide(r, now, last).result], ["依據", r => decide(r, now, last).cite]]}
      top={w && <p role="status">受理期間 <strong>{cnDate(w.from)}至{cnDate(last || w.to)}</strong>。{!last && w.to !== w.raw && `第 45 日為${cnDate(w.raw)}，遇週末順延。`}國定假日未計入，請以公所公告為準。</p>}
      detail={r => { const d = decide(r, now, last), letters = leaseLetters(c, r, now); return <>
        <div className={"callout" + (d.tone === "ok" ? " info" : "")}><strong>{d.result}</strong>{d.cite && `（${d.cite}）`}{d.todo.length > 0 && <ul>{d.todo.map(t => <li key={t}>{t}</li>)}</ul>}</div>
        {letters.map(([name, body]) => <details key={name}><summary>{name}</summary><pre className="doc draft">{body}</pre><div className="row"><button className="btn small" onClick={() => download(name + "草稿.docx", new Uint8Array(letterDocx(body)), DOCX)}>下載 Word</button><CopyButton text={body} label={"複製" + name} /></div></details>)}</>; }}
      actions={x => { const all = new Map<string, string[]>(); for (const r of x.rows) for (const [n, b] of leaseLetters(x, r, now)) all.set(n, [...(all.get(n) || []), b]);
        return all.size > 0 && <div className="row"><strong className="small">整批下載</strong>{[...all].map(([n, bodies]) => <button key={n} className="btn ghost small" onClick={() => download(`${n}_${bodies.length}份.docx`, new Uint8Array(letterDocx(bodies)), DOCX)}>{n}（{bodies.length} 份）</button>)}<span className="small muted">一份一頁，姓名與文號請自行填入。</span></div>; }}
      bottom={x => x.rows.length > 0 && <section className="card research-head"><h2>四、統計</h2><Table label="處理提示統計" head={["處理提示", "筆數"]} rows={[...x.rows.reduce((m, r) => { const k = decide(r, now, last).result; return m.set(k, (m.get(k) || 0) + 1); }, new Map<string, number>())]} /></section>} />
    <div className="area-tool intake no-print"><Helpers />
      <p className="small muted">依<ExtLink href={officialUrl("D0060008")}>耕地三七五減租條例</ExtLink>（91/05/15 修正）、<ExtLink href="https://glrs.moi.gov.tw/LawContent.aspx?id=FL003110">耕地三七五租約清理要點</ExtLink>（91/06/18 修正）與<ExtLink href="https://law.taichung.gov.tw/LawContent.aspx?id=GL001108">臺中市耕地租約登記自治條例</ExtLink>整理，115/12/31 查核。這三部沒有每日自動核對，引用前請看官方現行版本。提示不等於核定，收支與自任耕作請依當年度工作手冊審查。</p></div>
  </>;
}
