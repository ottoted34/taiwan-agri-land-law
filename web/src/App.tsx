import Desk from "./pages/Desk";
import AreaCheck from "./pages/AreaCheck";
import PermitReview from "./pages/PermitReview";
import SurveyPage from "./pages/SurveyPage";
import Disaster from "./pages/Disaster";
import Lease from "./pages/Lease";
import CropPlan from "./pages/CropPlan";
import Census from "./pages/Census";
import Work from "./pages/Work";
import Worksheet from "./pages/Worksheet";
import Overlay from "./pages/Overlay";
import Forms from "./pages/Forms";
import Quality from "./pages/Quality";
import Contribute from "./pages/Contribute";
import { Privacy } from "./components/Privacy";
import Updates from "./pages/Updates";
import FaqPage from "./pages/Faq";
import Annexes from "./pages/Annexes";
import Disputes from "./pages/Disputes";
import Library from "./pages/Library";
import { SelectionBar } from "./components/LibraryTools";
import Courses from "./pages/Courses";
import Regions from "./pages/Regions";
import Remedies from "./pages/Remedies";
import Facilities from "./pages/Facilities";
import Afa from "./pages/Afa";
import { useUnsavedWarning } from "./lib/drafts";
import { routeTitle, SITE, useTitle } from "./lib/title";
import { useEffect, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { DISCLAIMER, Report } from "./components/ui";
import Review from "./pages/Review";
import Home from "./pages/Home";
import SearchPage from "./pages/Search";
import LawList from "./pages/LawList";
import LawPage from "./pages/LawPage";
import Compare from "./pages/Compare";
import InterpPage from "./pages/InterpPage";
import TechPage from "./pages/TechPage";
import Sources from "./pages/Sources";
import Guide from "./pages/Guide";
import About from "./pages/About";
import Assist from "./pages/Assist";

/** 依承辦習慣排列。少用的資料集中在「其他資料」，不放進選單。 */
const NAV: [string, [string, string][]][] = [
  ["辦業務", [["/worksheet/cert", "農用證明"], ["/permit-review", "設施容許"], ["/worksheet/house", "農舍資格"], ["/worksheet/violation", "違規查報"], ["/worksheet/inspect", "設施抽查"], ["/disaster", "天然災害"], ["/crop-plan", "轉作休耕"], ["/lease", "三七五租約"], ["/census", "農情調查"], ["/work", "全部業務"]]],
  ["查規定", [["/search", "搜尋法規函釋"], ["/faq", "常見問題"], ["/annex", "設施附表"], ["/land", "農用認定重點"], ["/permit", "設施容許重點"], ["/laws", "法規清單"], ["/regions", "縣市規定"]]],
  ["常用工具", [["/overlay", "找土地、量面積"], ["/area-check", "占地比例試算"], ["/survey", "現勘照片"], ["/forms", "表單下載"], ["/library", "我的收藏"]]],
];

export default function App() {
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  useUnsavedWarning();
  useTitle(routeTitle(loc.pathname, loc.search));
  useEffect(() => { setOpen(false); }, [loc.pathname, loc.search]);
  useEffect(() => { if (!loc.hash) window.scrollTo(0, 0); }, [loc.pathname, loc.hash]);
  useEffect(() => { if (loc.pathname === "/search") window.scrollTo(0, 0); }, [loc.pathname, loc.search]);
  const item = ([to, label]: [string, string]) => {
    const [path, qs] = to.split("?");
    const active = (loc.pathname === path || loc.pathname.startsWith(path + "/")) && (qs ? loc.search.includes(qs) : !loc.search.includes("type=") || path !== "/search");
    return <NavLink key={to} to={to} className={() => (active ? "active" : "")}>{label}</NavLink>;
  };
  return <>
    <a className="skip" href="#content" onClick={e=>{e.preventDefault();document.getElementById("content")?.focus();}}>跳到主要內容</a>
    <div className="notice-bar" role="region" aria-label="網站聲明與隱私工具">非官方網站｜資料僅供檢索參考，法律適用以主管機關正式資料及個案審認為準。<Link to="/about">聲明</Link> <Privacy/></div>
    <header className="site">
      <div className="site-inner">
        <Link to="/" className="brand"><span className="logo" aria-hidden>農</span><span>{SITE}</span></Link>
        <button className="menu-btn" aria-expanded={open} aria-controls="mainnav" onClick={() => setOpen(!open)}>選單</button>
        <nav id="mainnav" className={`main ${open ? "open" : ""}`} aria-label="主選單">
          {NAV.map(([group, links]) => <div className="nav-group" key={group} role="group" aria-label={group}><p>{group}</p>{links.map(item)}</div>)}
          <div className="nav-group">{([["/guide", "使用說明"], ["/desk", "其他資料"]] as [string, string][]).map(item)}</div>
        </nav>
      </div>
    </header>
    <main id="content" tabIndex={-1}>
      {window.agriOffline && <p className="callout">離線快照 · {String((window.agriOffline["manifest.json"] as {built_at:string}).built_at).slice(0,10)}　外部連結與最新資料需要網路。</p>}
      {loc.pathname !== "/library" && <SelectionBar/>}
      <Routes>
        <Route path="/updates" element={<Updates />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/annex" element={<Annexes />} />
        <Route path="/desk" element={<Desk />} />
        <Route path="/area-check" element={<AreaCheck />} />
        <Route path="/permit-review" element={<PermitReview />} />
        <Route path="/survey" element={<SurveyPage />} />
        <Route path="/disaster" element={<Disaster />} />
        <Route path="/lease" element={<Lease />} />
        <Route path="/crop-plan" element={<CropPlan />} />
        <Route path="/census" element={<Census />} />
        <Route path="/work" element={<Work />} />
        <Route path="/worksheet/:type" element={<Worksheet />} />
        <Route path="/overlay" element={<Overlay />} />
        <Route path="/forms" element={<Forms />} />
        <Route path="/quality" element={<Quality />} />
        <Route path="/contribute" element={<Contribute />} />
        <Route path="/disputes" element={<Disputes />} />
        <Route path="/library" element={<Library />} />
        <Route path="/" element={<Home key={loc.state?.reset} />} />
        <Route path="/land/:id?" element={<Review area="land" />} />
        <Route path="/permit/:id?" element={<Review area="permit" />} />
        <Route path="/facilities/:id?" element={<Facilities />} />
        <Route path="/remedies" element={<Remedies />} />
        <Route path="/regions" element={<Regions />} />
        <Route path="/courses" element={<Courses />} />
        <Route path="/afa" element={<Afa />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/laws" element={<LawList />} />
        <Route path="/law/:id" element={<LawPage />} />
        <Route path="/law/:id/compare" element={<Compare />} />
        <Route path="/interp/:id" element={<InterpPage />} />
        <Route path="/tech/:id" element={<TechPage />} />
        <Route path="/sources" element={<Sources />} />
        <Route path="/guide" element={<Guide />} />
        <Route path="/about" element={<About />} />
        <Route path="/assist" element={<Assist />} />
        <Route path="*" element={<div className="card"><h1>找不到頁面</h1><p><Link to="/">回首頁</Link></p></div>} />
      </Routes>
    </main>
    <footer className="site"><div className="inner">
      <p style={{ marginTop: 0 }}><strong>非官方網站聲明：</strong>{DISCLAIMER}</p>
      <p className="row" style={{ gap: 16 }}><Link to="/about">聲明及資料授權</Link><Link to="/sources">資料來源與涵蓋範圍</Link>
        <Link to="/guide">使用說明</Link><Link to="/desk">其他資料與下載</Link><Report what="網站使用問題或建議" path="/" label="回報問題或建議" />
        <a href="https://github.com/ottoted34/taiwan-agri-land-law" target="_blank" rel="noopener noreferrer">GitHub 原始碼</a></p>
    </div></footer>
  </>;
}
