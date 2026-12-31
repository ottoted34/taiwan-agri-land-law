import { monthsEnd } from "./days";
import { clean, landKey, micro } from "./disaster";
import { checkFormat, collector, ha, type Cell, type ListCase, type Spec } from "./listcase";

export const ENV = "生產環境維護";
/** 規則依農糧署 115 年 12 月 28 日發布的 116 年申報說明整理。金額與基期年資格未取得正式規範，不在此判斷。 */
export const PLAN: Spec = {
  id: "crop-plan", title: "轉作休耕申報檢核", intro: "匯入申報清冊，檢查耕作期間、次數、面積、契作主體與重複申報，再記錄勘查結果。",
  need: ["section", "landNo", "kind", "area"],
  settings: [{ key: "year", label: "計畫年度（民國）", init: "116" }, { key: "open", label: "申報開始日", type: "date", init: "2027-01-04" }, { key: "close", label: "申報截止日", type: "date", init: "2027-02-12" },
    { key: "contract", label: "須有登錄契作主體的作物", rows: 2, init: "硬質玉米、非基改大豆、洋蔥、青花菜" }, { key: "parties", label: "已登錄的契作主體（從農糧署名單貼上，一行一個）", rows: 3 }],
  cols: [
    { key: "applicant", name: "申報代號", re: /^(?:申報|申請|農戶)?(?:代號|編號|序號|戶號|檔號)$/ }, { key: "applied", name: "申報日期", re: /^(?:申報|受理)日期?$/, kind: "date" },
    { key: "section", name: "地段", re: /^(?:地段|段別|段名|段小段|段)$/ }, { key: "landNo", name: "地號", re: /^地號$/ }, { key: "farm", name: "可耕面積", re: /^(?:可耕|耕地|土地)(?:地)?面積$/, kind: "area" },
    { key: "kind", name: "措施", re: /^(?:申報)?(?:措施|項目|措施別|項目別)$/, kind: "pick", options: [["轉（契）作", /^(?!.*(?:未|不|無|沒)).*(?:轉|契)/], [ENV, /環境|休耕|維護|綠肥|翻耕/], ["自行復耕", /復耕/], ["繳售公糧", /公糧|稻作|種稻/]] },
    { key: "crop", name: "作物", re: /^(?:申報)?(?:作物|作物別|作物名稱)$/ }, { key: "area", name: "申報面積", re: /^申報面積$/, kind: "area" },
    { key: "from", name: "耕作起日", re: /^(?:耕作|種植)?(?:期間)?(?:起日|起始日|開始日|起)$/, kind: "date" }, { key: "to", name: "耕作迄日", re: /^(?:耕作|種植)?(?:期間)?(?:迄日|結束日|迄|止日)$/, kind: "date" },
    { key: "party", name: "契作主體", re: /^契作(?:主體|對象|單位)$/ }, { key: "visited", name: "勘查日期", re: /^勘查日期?$/, kind: "date" }, { key: "found", name: "現勘作物", re: /^(?:現勘|勘查)作物$/ },
    { key: "real", name: "核定面積", re: /^(?:核定|勘查|實際)面積$/, kind: "area" }, { key: "pass", name: "勘查合格", re: /^(?:勘查)?(?:合格|結果)$/, kind: "pick", options: [["是", /^(?:是|合格|符合|v|○)$/i], ["否", /^(?:否|不合格|不符|x)$/i]] }, { key: "note", name: "備註", re: /^備註$/, long: true },
  ],
};
const list = (s: string) => s.split(/[\n、,，;；]+/).map(clean).filter(Boolean);
export function checkPlan(c: ListCase) {
  const { out, add } = collector(), lands = new Map<string, Cell[]>(), need = list(c.settings.contract), parties = list(c.settings.parties), year = Number(c.settings.year) + 1911;
  checkFormat(PLAN, c.rows, add);
  for (const r of c.rows) {
    const k = landKey(r as { section: string; landNo: string }), area = micro(r.area), farm = micro(r.farm), real = micro(r.real);
    if (k) lands.set(k, [...(lands.get(k) || []), r]); else add(r, "地段或地號未填");
    if (!r.kind) add(r, "措施未填或無法辨識");
    if (!r.area) add(r, "申報面積未填");
    if (area !== null && farm !== null && area > farm) add(r, "申報面積大於可耕面積");
    if (r.applied && ((c.settings.open && r.applied < c.settings.open) || (c.settings.close && r.applied > c.settings.close))) add(r, "申報日不在受理期間");
    if (r.from && r.to) {
      if (r.to < r.from) add(r, "耕作迄日早於起日");
      else if (r.kind !== "繳售公糧" && r.to < monthsEnd(r.from, 4)) add(r, "耕作期間未滿連續 4 個月");
      if (r.kind === ENV && r.from.slice(0, 4) !== r.to.slice(0, 4)) add(r, "生產環境維護不得跨年度");
    } else add(r, "耕作起迄日未填");
    if (r.from && year && !r.from.startsWith(String(year))) add(r, "耕作起日不在計畫年度");
    if (r.crop && need.some(n => clean(r.crop).includes(n))) {
      if (!r.party) add(r, "這項作物須有契作主體，尚未填寫"); else if (!parties.length) add(r, "尚未貼上登錄名單，無法核對契作主體"); else if (!parties.includes(clean(r.party))) add(r, "契作主體不在登錄名單");
    }
    if (r.crop && r.found && clean(r.crop) !== clean(r.found)) add(r, `作物不符，申報${r.crop}、現勘${r.found}`);
    if (real !== null && area !== null && real > area) add(r, "核定面積大於申報面積");
    if (r.pass === "否" && !r.note) add(r, "勘查不合格但沒有寫原因");
  }
  for (const rows of lands.values()) {
    if (new Set(rows.map(r => clean(r.applicant) || r.id)).size > 1) rows.forEach(r => add(r, "同地號有不同人申報"));
    if (rows.filter(r => r.kind === ENV).length > 1) rows.filter(r => r.kind === ENV).forEach(r => add(r, "同地號一年申報超過 1 次生產環境維護"));
    const spans = new Set(rows.filter(r => r.from).map(r => r.from + r.to));
    if (spans.size > 2) rows.forEach(r => add(r, `同地號申報 ${spans.size} 個耕作期間，每年至多 2 次`));
    const same = (x: Cell) => [x.applicant, x.kind, x.crop, x.from, x.to].map(clean).join("|"), count = new Map<string, number>();
    for (const r of rows) count.set(same(r), (count.get(same(r)) || 0) + 1);
    // 依起日掃描一次，得到各起日同時存在的總面積，避免每筆重算。
    const live = rows.filter(r => r.from && r.to && r.from <= r.to).map(r => ({ r, from: r.from, to: r.to, area: micro(r.area) || 0n })), ends = [...live].sort((a, b) => a.to < b.to ? -1 : 1);
    const days: { day: string; sum: bigint; n: number }[] = []; let sum = 0n, n = 0, e = 0;
    for (const x of [...live].sort((a, b) => a.from < b.from ? -1 : 1)) {
      while (e < ends.length && ends[e].to < x.from) { sum -= ends[e++].area; n--; }
      sum += x.area; n++;
      const last = days[days.length - 1]; if (last?.day === x.from) { last.sum = sum; last.n = n; } else days.push({ day: x.from, sum, n });
    }
    const kinds = [...new Map(live.map(x => [[x.r.kind, x.r.crop, x.from, x.to].join("|"), x])).values()];
    for (const r of rows) {
      if (count.get(same(r))! > 1) add(r, "同地號、同措施與期間重複申報，請確認是否重複匯入或分區耕作");
      if (kinds.some(x => r.from && r.to && x.from <= r.to && r.from <= x.to && (x.r.kind !== r.kind || x.r.crop !== r.crop))) add(r, "和同地號其他措施的耕作期間重疊，請確認是否分區耕作");
      const farm = micro(r.farm), most = days.filter(d => d.n > 1 && d.day >= r.from && d.day <= r.to).reduce((a, d) => d.sum > a ? d.sum : a, 0n);
      if (farm !== null && most > farm) add(r, `同期間申報合計 ${ha(Number(most) / 1e6)} 公頃，超過可耕面積 ${ha(Number(farm) / 1e6)} 公頃`);
    }
  }
  return out;
}
export function planTotals(rows: Cell[]) {
  const map = new Map<string, { name: string; count: number; area: number; done: number; pass: number }>();
  for (const r of rows) { const name = [r.kind || "未填措施", r.crop].filter(Boolean).join("　"), t = map.get(name) || { name, count: 0, area: 0, done: 0, pass: 0 }; t.count++; t.area += Number(micro(r.area) || 0n) / 1e6; if (r.visited) t.done++; if (r.pass === "是") t.pass += Number(micro(r.real) || 0n) / 1e6; map.set(name, t); }
  return [...map.values()].sort((a, b) => b.area - a.area);
}
