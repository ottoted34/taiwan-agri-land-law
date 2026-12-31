import { useEffect } from "react";
import { facilities } from "./research";
import { WORKS, type WorkId } from "./worksheets";
import { issues, titles, type Area } from "./review";

export const SITE = "農地法規函釋資料庫";
const PAGES: Record<string, string> = {
  annex: "設施附表速查", faq: "常見問題", updates: "最近更新",  desk: "機關承辦專區", work: "業務總覽", overlay: "地籍套繪量測", "permit-review": "容許使用審查工作單", survey: "現勘照片紀錄", disaster: "農業天然災害勘查助手", lease: "三七五租約期滿處理", "crop-plan": "轉作休耕申報檢核", census: "農情調查彙整", "area-check": "設施占地比例試算", forms: "農地表件中心", quality: "函釋查核清單", contribute: "補充公開資料與勘誤",
  disputes: "實務爭點庫", library: "我的收藏", remedies: "行政裁判與訴願追查", regions: "縣市法規與相關公文",
  courses: "教育訓練講義索引", afa: "農糧署函釋與引文追查", laws: "法規", sources: "資料來源與更新狀態",
  guide: "使用說明", about: "非官方聲明及資料授權", assist: "案件審查輔助",
};

/** 依網址決定頁名。需載入資料才知道名稱的頁面傳回 null，由該頁自行設定。 */
export function routeTitle(pathname: string, search = ""): string | null {
  const [page = "", id] = pathname.split("/").filter(Boolean);
  if (!page) return "";
  if (["law", "interp", "tech"].includes(page) && id) return null;
  if (page === "land" || page === "permit") {
    const issue = issues[page as Area].find(i => i.id === id);
    return (issue ? issue.name + "｜" : "") + titles[page as Area];
  }
  if (page === "worksheet") return WORKS[id as WorkId]?.title || "找不到工作單";
  if (page === "facilities") return facilities.find(f => f.id === id)?.name || "按農業設施查資料";
  if (page === "search") {
    const sp = new URLSearchParams(search);
    const label = sp.get("type") === "tech" ? "技術書目備查" : "搜尋";
    const q = (sp.get("q") || "").trim();
    return q ? `${q}｜${label}` : label;
  }
  return PAGES[page] || "找不到頁面";
}

export const fullTitle = (name: string) => name ? `${name}｜${SITE}` : SITE;

/** 傳入 null 表示交由其他元件設定。 */
export function useTitle(name: string | null) {
  useEffect(() => { if (name !== null) document.title = fullTitle(name); }, [name]);
}
