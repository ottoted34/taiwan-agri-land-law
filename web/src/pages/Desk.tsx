import { Link } from "react-router-dom";
import { getManifest } from "../lib/data";
import { useAsync } from "../components/ui";
import { dt } from "../lib/text";

const repo="https://github.com/ottoted34/taiwan-agri-land-law";
const sections=[
  ["其他查詢方式",[["/disputes","實務爭點","按常見疑義找函釋"],["/facilities","按設施種類查","10 類設施的審查資料"],["/assist","用案情找法規","輸入不含個資的案情摘要"],["/remedies","裁判與訴願","函釋提到的案號"],["/updates","最近更新","近一年的法規與函釋"]]],
  ["資料查核與補充",[["/quality","函釋查核清單","停止適用、缺日期等待查項目"],["/sources","資料來源與更新狀態","收錄範圍與同步時間"],["/afa","農糧署函釋與引文","待查原函與引用來源"],["/courses","教育訓練講義索引","按講義查文號"],["/search?type=tech","技術書目","農業改良場出版品"],["/contribute","補充與勘誤","提供公開資料或更正"]]],
] as const;
export default function Desk(){
  const man=useAsync(getManifest,[]).data;
  return <>
    <h1>其他資料</h1>
    <p>平常辦案較少用到的查詢、資料查核與下載。</p>
    <div className="grid cols-2">{sections.map(([title,links])=><section key={title} className="card">
      <h2>{title}</h2><ul className="plain">{links.map(([href,label,hint])=><li key={href}><Link to={href}>{label}</Link><span className="small muted">{hint}</span></li>)}</ul>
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
