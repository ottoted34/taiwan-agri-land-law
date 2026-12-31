import { Link } from "react-router-dom";
import { getManifest } from "../lib/data";
import { useAsync } from "../components/ui";
import { dt } from "../lib/text";

const repo="https://github.com/ottoted34/taiwan-agri-land-law";
const sections=[
  ["案件工具","量測、審查、現勘與災害勘查。內容只在分頁內運算。",[["/work","業務總覽（18 項業務）"],["/worksheet/cert","農用證明審查工作單"],["/permit-review","容許使用審查工作單"],["/worksheet/house","農舍資格審查工作單"],["/worksheet/violation","農地違規查報工作單"],["/worksheet/inspect","設施抽查工作單"],["/area-check","設施占地比例試算"],["/overlay","地籍套繪量測"],["/survey","現勘照片紀錄"],["/disaster","天然災害勘查助手"],["/crop-plan","轉作休耕申報檢核"],["/census","農情調查彙整"],["/lease","三七五租約期滿處理"]]],
  ["受理與查核","從事實找條文，逐項確認原函、例外和地方規定。",[["/land","農用認定"],["/permit","設施容許"],["/regions","縣市比較"],["/forms","表件中心"]]],
  ["整理案件","以不含個資的摘要建立清單，選取依據後匯出。",[["/assist","試算與公文草稿"],["/library","收藏與匯出"],["/guide","操作說明"],["/about","共用電腦與隱私"]]],
  ["查證與協作","查看尚缺的證據，補充可對外公開的資料。",[["/quality","查核清單"],["/sources","來源與更新"],["/afa","農糧署線索"],["/contribute","補充與勘誤"]]],
] as const;
export default function Desk(){
  const man=useAsync(getManifest,[]).data;
  return <>
    <h1>機關承辦專區</h1>
    <p>本站由社群維護。個案應以主管機關正式資料與適用時點為準。共用電腦請先開啟頁首的共用模式。</p>
    <div className="grid cols-2">{sections.map(([title,intro,links])=><section key={title} className="card">
      <h2>{title}</h2><p>{intro}</p>
      <ul>{links.map(([href,label])=><li key={href}><Link to={href}>{label} →</Link></li>)}</ul>
    </section>)}</div>
    <h2>推廣與訓練</h2>
    <div className="chips">{[["overview","一頁使用說明與 QR Code"],["manual","承辦操作手冊"],["training","新人實作教材"]].map(([id,name])=>
      <a className="chip" key={id} href={"./guides/"+id+".pdf"}>{name} · PDF</a>)}
      <a className="chip" href="./guides/overview.png">一頁使用說明 · 圖片（可傳群組）</a></div>
    <h2>離線使用與資料介接</h2>
    <section className="card">
      <p>本站資料建置於 {man ? dt(man.built_at) : "讀取中"}。離線版為固定快照，請先比對日期。內網部署前請取得機關資訊單位同意。</p>
      <div className="chips">
        <a className="chip" href={repo+"/releases/latest"}>下載離線版與資料包 ↗</a>
        <a className="chip" href={repo+"/blob/main/docs/deployment.md"}>內網部署及 API 說明 ↗</a>
        <a className="chip" href="./data/api/v1/index.json">程式介接用資料目錄（JSON）</a>
        <a className="chip" href={repo+"/blob/main/CHANGELOG.md"}>版本紀錄 ↗</a>
      </div>
    </section>
  </>;
}
