import { Link } from "react-router-dom";

export default function Guide() {
  return <article style={{ maxWidth: 860 }}>
    <h1>使用說明</h1>
    <p><Link to="/desk">承辦操作手冊、新人訓練及離線下載</Link>　<Link to="/forms">表件中心</Link></p>
    <section className="card" style={{ marginBottom: 14 }}>
      <h2>辦案件用的工具</h2>
      <p>不確定從哪裡開始，先到<Link to="/work">業務總覽</Link>選自己承辦的業務。每個工具都有「載入虛構範例」，可以先看填好的樣子。</p>
      <ul>
        <li><strong>審查工作單</strong>：<Link to="/worksheet/cert">農用證明</Link>、<Link to="/permit-review">設施容許</Link>、<Link to="/worksheet/house">農舍資格</Link>、<Link to="/worksheet/violation">違規查報</Link>、<Link to="/worksheet/inspect">設施抽查</Link>。逐項按判定、補證據，再下載通知、現勘單和簽稿的 Word。</li>
        <li><strong><Link to="/overlay">地籍套繪量測</Link></strong>：用地段地號找土地，在航照上量長度和面積，再帶到<Link to="/area-check">設施占地比例試算</Link>。</li>
        <li><strong><Link to="/survey">現勘照片紀錄</Link></strong>：拍照、記位置和方向，匯出 Word 照片附件。</li>
        <li><strong><Link to="/disaster">天然災害勘查助手</Link></strong>：匯入 Excel 清冊，找出重複申報、超過土地面積和缺照片的案件。</li>
        <li><strong><Link to="/lease">三七五租約期滿處理</Link></strong>：匯入租約清冊，提示續訂、收回、調處或註銷，並產生通知書。</li>
        <li><strong><Link to="/crop-plan">轉作休耕申報檢核</Link></strong>、<strong><Link to="/census">農情調查彙整</Link></strong>：檢查申報期間與重複，彙整各里面積並和去年比對。</li>
      </ul>
      <p className="callout">工具的內容只留在目前分頁，重新整理或關閉就會消失。離開前請按「存成案件檔」，下次用「開啟案件檔」接著做。</p>
    </section>
    <section className="card" style={{ marginBottom: 14 }}>
      <h2>找函釋與整理案件</h2>
      <ol>
        <li>試搜<Link to="/search?type=interp&q=容許過期怎麼辦">容許過期怎麼辦</Link>，查看拆出的延伸詞，或到<Link to="/disputes">實務爭點庫</Link>選擇情境。不同用語只供延伸檢索，法律效果仍須個別判斷。</li>
        <li>在函釋範圍選主旨、說明或文號。說明指本站收錄的內文，可能含重列的主旨。若要找引用某函的其他公文，可點「相關函釋」查看雙向引用和法規版本。</li>
        <li>按「收藏」，到<Link to="/library">我的收藏</Link>點「移至資料夾」，輸入新名稱即可分類。函釋頁面會留下最近 50 筆瀏覽紀錄，可暫停或清除。</li>
        <li>函釋和法條都可按「選取比較／匯出」，點畫面上方的已選筆數即可並排閱讀、下載 Word、ODT 或列印另存 PDF。匯出含收錄內容及來源，使用前請核對原文。這些選項只儲存在這個瀏覽器。</li>
        <li>首頁「最新函釋」按發文日排列，「最新補收」按首次收錄時間排列，兩者均不含課程摘錄。官方系統轉載可能未附原始公文，僅見文號或課程摘錄須另查原函。</li>
      </ol>
      <h2>搜尋方式</h2>
      <table className="t"><tbody>
        <tr><th>關鍵字</th><td>直接輸入，如「資材室」。多個詞以空白分隔時，除「農地」「申請」等通用字外須全部符合。常見設施名稱會自動帶入同義詞（如 資材室＝農業資材室）。</td></tr>
        <tr><th>發文字號</th><td>「農保規字第1150230515號」，或只輸入數字「1150230515」。</td></tr>
        <tr><th>法規條號</th><td>「農業發展條例第8條之1」「申請農業用地作農業設施容許使用審查辦法 第29-1條」。</td></tr>
        <tr><th>日期</th><td>民國「115/7/28」「115年7月28日」或西元「2026-07-28」。篩選區可輸入起迄期間。</td></tr>
      </tbody></table>
    </section>
    <section className="card" style={{ marginBottom: 14 }}>
      <h2>從問題找資料</h2>
      <ul>
        <li>從<Link to="/land">農地農用認定</Link>或<Link to="/permit">農業設施容許使用</Link>選擇疑義，展開條文核對，再用文號或關鍵字縮小函釋範圍。</li>
        <li>試著搜尋<Link to="/search?q=溫室能否鋪水泥？">溫室能否鋪水泥？</Link>系統會比對設施和主題詞。也可以到<Link to="/facilities">設施專區</Link>查相關函釋和條文。</li>
        <li>到<Link to="/regions">縣市專區</Link>核對地方規定。附有官方目錄的項目仍待查核，提及該縣市的公文也可能僅是副本或轉函。</li>
        <li><Link to="/afa?group=pending">待查原函</Link>可依關鍵字篩選、下載文號與來源，或複製洽詢範本。也可以從<Link to="/courses">講義索引</Link>查摘錄出處。</li>
        <li>從<Link to="/remedies">裁判與訴願</Link>查公文引用的案號，到官方系統核對裁判或決定書全文。寄送函與決定書可能使用不同文號。</li>
      </ul>
    </section>
    <section className="card" style={{ marginBottom: 14 }}>
      <h2>資料分類</h2>
      <ul>
        <li><span className="tag law">法規條文</span> 法律、命令（全國法規資料庫）及行政規則（農地及農舍法規檢索系統）。</li>
        <li><span className="tag interp">函釋</span> 包含主管機關解釋函令、其他相關公文及標示為課程摘錄的資料。摘錄須另行查證原函。</li>
        <li><span className="tag tech">技術參考資料</span> 試驗研究機構出版品書目另在<Link to="/search?type=tech">技術書目備查</Link>查詢，採手動更新。<strong>不具法律效力</strong>，僅供農業經營合理性之專業參考。</li>
      </ul>
    </section>
    <section className="card" style={{ marginBottom: 14 }}>
      <h2>函釋效力標示怎麼看</h2>
      <ul>
        <li><strong>未查得停止適用</strong>：本站收錄資料中沒有發現停止適用資訊，<strong>不等於仍然有效</strong>。</li>
        <li><strong>可能受修法影響</strong>：函釋所引用之條文（或整部法規全文）在發文後曾修正。請比對修正內容。</li>
        <li><strong>後續函釋補充變更／效力待查核</strong>：後續函釋文字提及本函，系統比對後提示查核，未經人工確認。</li>
        <li><strong>官方停止適用／廢止</strong>：限有官方明文依據並經人工確認者。</li>
      </ul>
      <p className="small">系統不會以 AI 或演算法宣稱某件函釋有效或失效。</p>
    </section>
    <section className="card" style={{ marginBottom: 14 }}>
      <h2>法規與函釋的關聯</h2>
      <ul>
        <li><strong>官方列示</strong>：農地及農舍法規檢索系統於該法規「解釋內容」所列之函釋（法規層級）。</li>
        <li><strong>系統比對</strong>：函釋內文出現「法規名稱＋條號」時自動建立，為演算法建議。</li>
        <li><strong>人工確認</strong>：經人工查核並附依據者。</li>
      </ul>
    </section>
    <section className="card">
      <h2>案件審查輔助</h2>
      <p><Link to="/assist">案件審查輔助</Link>：輸入案件客觀事實（可點選常見主題協助描述），系統依內容自動判斷相關主題，列出<strong>可能適用的法規條文</strong>，
        以及<strong>協助判斷</strong>之資料（待釐清事項、相關函釋及其效力查核資訊、注意事項）。這是以檢索及規則為基礎的輔助工具，<strong>不是 AI 法律分析</strong>，也不提供准駁結論。</p>
      <p>選擇<strong>案件所在縣市</strong>後，會一併列出本站已收錄、且與案件主題相關之該縣市地方規定；尚未查核之縣市會標示「尚未查核」。輸入日期可提示該日期後法規是否曾修正。請勿輸入個人資料。</p>
      <p>輸入事實後可展開試算和公文草稿。試算僅依自填數值換算。選用草稿前，請逐項核對法源版本、個案事實、證據及救濟教示。</p>
    </section>
  </article>;
}
