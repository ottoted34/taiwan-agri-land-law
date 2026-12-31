import { addDays, rollWeekend } from "./days";
import { landKey } from "./disaster";
import { cnDate } from "./gov";
import { checkFormat, collector, num, YES_NO, type Cell, type ListCase, type Spec } from "./listcase";

/** 引用原文，測試以 fixtures 內的官方文字核對。 */
export const LEASE_PROOFS: [string, string][] = [
  ["D0060008", "不得超過主要作物正產品全年收穫總量千分之三百七十五"], ["D0060008", "耕地因災歉致收穫量不及三成時，應予免租"], ["D0060008", "應於三日內辦理"], ["D0060008", "減除土地增值稅後餘額三分之一"],
  ["D0060008", "非經調解、調處，不得起訴"], ["D0060008", "不得將耕地全部或一部轉租於他人"], ["D0060008", "出租人依前項規定收回耕地時，準用第十七條第二項規定補償承租人"], ["D0060008", "承租人在十五日內未以書面表示承受者，視為放棄"],
  ["lease-clearance", "應於耕地租約期滿翌日起四十五日內為之"], ["lease-clearance", "接到通知後二十日內提出書面意見"], ["lease-clearance", "將登記結果公告三十日"], ["lease-clearance", "以書面通知承租人於十日內以書面表示"],
  ["lease-clearance", "應准承租人續訂租約"], ["lease-clearance", "由（鎮、市、區）公所耕地租佃委員會依申請予以調處"], ["lease-clearance", "准由出租人收回自耕"], ["lease-clearance", "有繼續耕作之事實者，應准續訂租約"], ["lease-clearance", "不得依耕地三七五減租條例第十九條規定申請收回自耕"],
  ["GL001108", "應於登記原因發生之日起三十日內"], ["GL001108", "應於十日內審查完竣"], ["GL001108", "報請地政局備查"], ["GL001108", "承租人自任耕作切結書一份"],
];
export const LEASE: Spec = {
  id: "lease", title: "三七五租約期滿處理", intro: "匯入到期租約清冊，依雙方有沒有申請、能否自任耕作等事實，提示續訂、收回、調處或註銷，並產生通知書草稿。",
  need: ["section", "landNo", "end"],
  settings: [{ key: "office", label: "公所名稱", placeholder: "例 ○○區公所" }, { key: "deadline", label: "公告的受理截止日（公告不同時才填）", type: "date" }],
  cols: [
    { key: "no", name: "租約字號", re: /^(?:耕地)?(?:租約)?(?:字號|編號|書號|號碼|號次|案號)$/ }, { key: "landlord", name: "出租人代號", re: /^出租人(?:代號|編號)$/ }, { key: "tenant", name: "承租人代號", re: /^承租人(?:代號|編號)$/ },
    { key: "section", name: "地段", re: /^(?:地段|段別|段名|段小段|段)$/ }, { key: "landNo", name: "地號", re: /^地號$/ }, { key: "area", name: "承租面積", re: /^(?:承租|出租|租佃)?面積$/, kind: "area" },
    { key: "end", name: "租期屆滿日", re: /^(?:租期|租約)?(?:屆滿日?期?|期滿日?期?|迄日?|終止日|到期日)$/, kind: "date" },
    { key: "lApply", name: "出租人申請", re: /^出租人(?:申請|意願)(?:情形)?$/, kind: "pick", options: [["收回自耕", /^(?!.*(?:未|無|沒|不|放棄)).*(?:收回|終止)/], ["未申請", /^(?:未|無|沒|不)/]] },
    { key: "tApply", name: "承租人申請", re: /^承租人(?:申請|意願)(?:情形)?$/, kind: "pick", options: [["續訂租約", /^(?!.*(?:未|無|沒|不|放棄)).*續/], ["放棄耕作權", /^(?!.*(?:未|無|沒|不)).*放棄(?:耕作權?|承租權?)?$/], ["未申請", /^(?:未|無|沒|不)/]] },
    { key: "lDate", name: "出租人申請日", re: /^出租人(?:申請|收件)日期?$/, kind: "date" }, { key: "tDate", name: "承租人申請日", re: /^承租人(?:申請|收件)日期?$/, kind: "date" },
    { key: "farming", name: "承租人繼續耕作", re: /^(?:承租人)?(?:繼續|現有)耕作(?:事實)?$/, kind: "pick", options: YES_NO },
    { key: "natural", name: "出租人是自然人", re: /^(?:出租人)?(?:是|為)?自然人$/, kind: "pick", options: YES_NO },
    { key: "self", name: "出租人能自任耕作", re: /^(?:出租人)?(?:能|可)?自任耕作$/, kind: "pick", options: YES_NO },
    { key: "income", name: "出租人收益足以維持一家生活", re: /^(?:出租人)?收益足(?:以維持(?:一家)?生活)?$/, kind: "pick", options: YES_NO },
    { key: "livelihood", name: "收回會使承租人失去家庭生活依據", re: /^(?:承租人)?失(?:其|去)?(?:家庭)?生活依據$/, kind: "pick", options: YES_NO },
    { key: "expand", name: "以擴大家庭農場收回同一或鄰近地段耕地", re: /^擴大(?:家庭)?農場(?:經營規模)?$/, kind: "pick", options: YES_NO },
    { key: "note", name: "備註", re: /^備註$/, long: true },
  ],
};
/** 期滿翌日起 45 日內申請。末日遇週末順延，國定假日須另核對公告。 */
export function leaseWindow(end: string) { const from = addDays(end, 1), raw = addDays(end, 45); return from ? { from, raw, to: rollWeekend(raw) } : null; }
export type Decision = { tone: "ok" | "wait" | "act"; result: string; cite: string; todo: string[] };
const R = "清理要點";
const wait = (result: string, todo: string[] = [], cite = ""): Decision => ({ tone: "wait", result, cite, todo });
const RECOVER = "核定前確認收回與續訂的相對人都已通知";
export function decide(r: Cell, today: string, deadline = ""): Decision {
  const w = leaseWindow(r.end), filled = r.lApply === "收回自耕" || !!r.tApply && r.tApply !== "未申請";
  if (!w || today >= w.from || !filled) return judge(r, today, deadline);
  const d = judge(r, w.from, deadline);
  return { ...d, todo: [`${cnDate(w.from)}起受理，申請日須在受理期間內`, ...d.todo] };
}
function judge(r: Cell, today: string, deadline: string): Decision {
  const w = leaseWindow(r.end);
  if (!w) return wait("先填租期屆滿日");
  const last = deadline || w.to, open = today <= last, one = "單方申請登記，先通知他方於接到通知後 20 日內提出書面意見，逾期未提出視為同意", later = open ? [`受理至${cnDate(last)}，期滿前他方仍可申請，請於期滿後再核定`] : [];
  if (today < w.from) return wait(`租期尚未屆滿，${cnDate(w.from)}起受理`, [], R + "第7點");
  const L = r.lApply === "收回自耕", T = r.tApply === "續訂租約";
  if (r.tApply === "放棄耕作權") return { tone: "act", result: "辦理終止租約登記", cite: `${R}第9點第2款`, todo: ["收耕作權放棄書與印鑑證明書", "核對是否本人意思表示"] };
  if (!L && !T) {
    if (open) return wait(`雙方尚未申請，受理至${cnDate(last)}`, r.lApply || r.tApply ? [] : ["提醒雙方期限，查明送達地址"], R + "第7點");
    if (!r.lApply || !r.tApply) return wait("受理期間已過，請先確認雙方是否都沒有申請", [], R + "第7點");
    return { tone: "act", result: "逕為辦理租約註銷登記", cite: R + "第7點第2項", todo: ["登記結果公告 30 日", "書面通知出租人與承租人", "註銷前再核對收件簿"] };
  }
  if (L && r.natural === "否") return T ? (r.farming === "是" ? { tone: "ok", result: "不得收回自耕，准承租人續訂", cite: `${R}第8點、第5點`, todo: [] } : wait("出租人不是自然人，不得收回自耕。請確認承租人有無繼續耕作", [], R + "第8點"))
    : wait("出租人不是自然人，不得依第 19 條收回自耕", ["書面通知承租人表示是否續租", "查有無第 17 條第 1 項情形"], R + "第8點");
  if (T && !r.lApply) return wait("請先確認出租人有沒有申請收回", r.farming ? [] : ["查明承租人有無繼續耕作"], R + "第4點、第5點");
  if (L && !r.tApply) return wait("請先確認承租人有沒有申請續訂", [], R + "第4點、第6點");
  if (T && !L) {
    if (!r.farming) return wait("請查明承租人有無繼續耕作", [one], R + "第5點");
    if (r.farming === "是") return { tone: "ok", result: "准續訂租約", cite: R + "第5點", todo: [...later, one, "收承租人自任耕作切結書"] };
    return wait("承租人沒有繼續耕作，不符續訂要件", ["查明原因、期間與是否不可抗力", "確認有無轉租或第 17 條情形，並給予說明機會"], R + "第5點");
  }
  if (L && !r.natural) return wait("請確認出租人是否為自然人", [], R + "第8點");
  if (L && !T) {
    if (!r.self) return wait("請查明出租人能否自任耕作", [], R + "第6點");
    if (r.self === "是") return { tone: "ok", result: "准予辦理終止租約登記", cite: `${R}第6點第1款`, todo: [...later, one, "收出租人自任耕作切結書"] };
    return { tone: "act", result: "書面通知承租人 10 日內表示是否續租", cite: `${R}第6點第2款`, todo: ["表示續租且有耕作事實者，准續租約", "逾期不表示且無耕作事實者，辦理終止租約登記"] };
  }
  const missing = [[r.farming, "承租人有無繼續耕作"], [r.self, "出租人能否自任耕作"], [r.income, "出租人收益是否足以維持一家生活"], [r.livelihood, "承租人是否因收回失去家庭生活依據"]].filter(([v]) => !v).map(([, n]) => n);
  if (missing.length) return wait("雙方都申請，尚缺審查事實", missing.map(n => "查明" + n), R + "第4點");
  const keep: Decision = r.farming === "是" ? { tone: "ok", result: "准承租人續訂租約", cite: `${R}第4點第1款`, todo: ["通知出租人不准收回的理由與救濟方式"] } : wait("出租人不符收回要件，但承租人沒有繼續耕作", ["查明原因與有無第 17 條情形，再送請核示"], R + "第4點");
  if (r.self === "否") return keep;
  if (r.income === "是") {
    if (!r.expand && r.livelihood === "否") return wait("請確認是否以擴大家庭農場收回同一或鄰近地段耕地", ["這項事實會改變准否收回的結論"], R + "第4點第3款");
    if (r.expand === "是" && r.livelihood === "否") return { tone: "ok", result: "准出租人收回同一或鄰近地段耕地", cite: `${R}第4點第3款`, todo: ["依減租條例第 19 條第 3 項補償承租人後，再辦理終止登記", RECOVER] };
    return keep;
  }
  if (r.livelihood === "是") return { tone: "act", result: "依申請由耕地租佃委員會調處", cite: `${R}第4點第2款`, todo: ["通知雙方得申請調處", "備妥雙方收支審核資料"] };
  return { tone: "ok", result: "准出租人收回自耕", cite: `${R}第4點第4款`, todo: [RECOVER, "收出租人自任耕作切結書"] };
}
export function checkLeases(c: ListCase, today: string) {
  const { out, add } = collector(), lands = new Map<string, Cell[]>();
  checkFormat(LEASE, c.rows, add);
  for (const r of c.rows) {
    const k = landKey(r as { section: string; landNo: string }); if (k) lands.set(k, [...(lands.get(k) || []), r]); else add(r, "地段或地號未填");
    if (!r.no) add(r, "租約字號未填");
    const w = leaseWindow(r.end), last = c.settings.deadline || w?.to || "";
    if (w) for (const [k, n] of [["lDate", "出租人"], ["tDate", "承租人"]]) if (r[k] && (r[k] < w.from || r[k] > last)) add(r, `${n}申請日不在受理期間`);
    const d = decide(r, today, c.settings.deadline);
    if (d.tone === "wait") add(r, d.result);
  }
  const seen = new Map<string, number>(), same = (r: Cell) => [r.no, r.tenant, landKey(r as { section: string; landNo: string })].join("|");
  for (const r of c.rows) seen.set(same(r), (seen.get(same(r)) || 0) + 1);
  for (const r of c.rows) if (r.no && seen.get(same(r))! > 1) add(r, "租約字號與地號相同，請確認是否重複匯入");
  for (const rows of lands.values()) if (new Set(rows.map(r => r.no)).size > 1) rows.forEach(r => add(r, `同地號有 ${rows.length} 筆租約，請核對承租範圍`));
  return out;
}
const blank = (s: string, n: string) => s.trim() || `【${n}】`;
export function leaseLetters(c: ListCase, r: Cell, today: string): [string, string][] {
  const land = `${blank(r.section, "地段")}${blank(r.landNo, "地號")}地號耕地`, no = blank(r.no, "租約字號"), d = decide(r, today, c.settings.deadline), out: [string, string][] = [];
  const law = "「耕地三七五減租條例」第19條、第20條及「耕地三七五租約清理要點」", w = leaseWindow(r.end), last = c.settings.deadline || w?.to || "";
  if (w && !r.lApply && !r.tApply) out.push(["受理申請通知", [`主旨：臺端就坐落${land}訂有三七五租約（${no}），租期於${cnDate(r.end)}屆滿，請於期限內提出申請，請查照。`, "說明：", `一、依據${law}第7點辦理。`, `二、受理期間自${cnDate(w.from)}起至${cnDate(last)}止。`,
    "三、承租人願繼續承租者，請申請續訂租約。出租人擬收回自耕者，請申請收回並檢附相關證明文件。", "四、雙方均未於期間內申請者，本所將逕為辦理租約註銷登記。"].join("\n")]);
  if ((r.tApply === "續訂租約" && r.lApply === "未申請") || (r.lApply === "收回自耕" && r.tApply === "未申請")) { const t = r.tApply === "續訂租約"; out.push(["通知他方表示意見", [`主旨：${t ? "承租人申請續訂" : "出租人申請收回並終止"}坐落${land}三七五租約（${no}），請於接到本通知後20日內以書面表示意見，請查照。`, "說明：", "一、依據「耕地三七五租約清理要點」第3點辦理。", "二、逾期未提出書面意見者，視為同意。", "三、檢附申請書影本1份。"].join("\n")]); }
  if (d.tone !== "wait") out.push(["審查結果簽稿", [`主旨：有關坐落${land}三七五租約（${no}）期滿處理案，簽請核示。`, "說明：", `一、本租約於${cnDate(r.end)}屆滿。出租人${r.lApply === "收回自耕" ? "申請收回自耕" : "未申請"}，承租人${r.tApply === "續訂租約" ? "申請續訂" : r.tApply === "放棄耕作權" ? "放棄耕作權" : "未申請"}。`,
    `二、經查${[["farming", "承租人仍繼續耕作", "承租人未繼續耕作"], ["self", "出租人能自任耕作", "出租人不能自任耕作"], ["income", "出租人所有收益足以維持一家生活", "出租人所有收益不足以維持一家生活"], ["livelihood", "收回耕地將致承租人失其家庭生活依據", "收回耕地不致使承租人失其家庭生活依據"]].filter(([k]) => r[k]).map(([k, yes, not]) => r[k] === "是" ? yes : not).join("，") || "【查核情形】"}。`,
    `三、依「耕地三七五租約${d.cite.replace("清理要點", "清理要點」")}規定，擬${d.result}。`, "擬辦：【待填】"].join("\n")]);
  return out;
}
/** 第 2 條：地租不得超過正產品全年收穫總量千分之 375。 */
export function rentCap(harvest: string, rate = "") {
  const kg = num(harvest), left = num(rate);
  if (kg === null) return null;
  const cap = Math.floor(kg * 375) / 1000;
  return { cap, free: rate.trim() !== "" && left !== null && left < 30 };
}
/** 第 17 條第 2 項第 3 款：公告土地現值減除土地增值稅後餘額三分之一，另加改良費用與未收穫作物價額。 */
export function compensation(value: string, tax: string, improve: string, crop: string) {
  const v = num(value); if (v === null) return null;
  const t = tax.trim() ? num(tax) : 0, i = improve.trim() ? num(improve) : 0, c = crop.trim() ? num(crop) : 0;
  if (t === null || i === null || c === null || t > v) return null;
  const third = Math.round((v - t) / 3);
  return { third, total: third + i + c };
}
/** 114 年度臺中市最低生活費，每人每月（衛生福利部低收入戶類別條件一覽表，2026-12-31 查核）。期滿前一年為採計年度。 */
export const LIVING = { year: "114", taichung: "16077" };
/** 收支審核，依內政部 109 年底工作手冊格式 11、13。結餘為正表示足以維持一家生活。
 *  收入未填不計算。open 表示結餘為正，但還有會減少結餘的欄位未填，不能下結論。 */
export function householdBalance(v: Record<"self" | "family" | "leased" | "people" | "month" | "rent" | "medical" | "insurance" | "loss", string>) {
  if (!v.self.trim() || !v.family.trim()) return null;
  const n = (s: string) => s.trim() ? num(s) : 0, people = num(v.people), month = num(v.month), parts = [v.self, v.family, v.leased, v.rent, v.medical, v.insurance, v.loss].map(n);
  if (!people || !Number.isInteger(people) || !month || parts.some(x => x === null)) return null;
  const [self, family, leased, ...extra] = parts as number[], income = self + family - leased, living = people * month * 12, spend = living + extra.reduce((a, b) => a + b, 0);
  const left = income - spend, blank = [v.leased, v.rent, v.medical, v.insurance, v.loss].some(s => !s.trim());
  return { income, living, spend, left, open: left >= 0 && blank };
}
/** 期滿申請的應附文件，取自內政部 109 年底處理工作手冊。115 年底的手冊尚未取得，年度與份數須另行核對。 */
export const EXPIRY_DOCS: [string, string[]][] = [
  ["出租人申請收回自耕", ["收回耕地自耕申請書 2 份", "原租約書正本", "出租人自任耕作切結書", "身分證正本（核對後退還，留存影本）", "承租人也申請續訂、需要審核收支時，另附：期滿前一年年底的全戶戶口名簿、全年生活費支出明細表、綜合所得稅各類所得資料清單"]],
  ["以擴大家庭農場收回", ["擴大家庭農場專用申請書 2 份", "原租約書正本與自任耕作切結書", "同一或鄰近地段自耕地的所有權狀影本", "屬都市土地者，附使用分區證明書正本"]],
];
/** 臺中市耕地租約登記自治條例第 6、8、10 條的應附文件。 */
export const LEASE_DOCS: [string, string, string[]][] = [
  ["續訂", "第6條", ["租約登記申請書 1 份", "原耕地租約正本 2 份，單獨申請者 1 份", "土地登記簿謄本 1 份", "雙方戶口名簿、身分證影本或戶籍謄本 1 份", "承租人自任耕作切結書 1 份"]],
  ["承租人死亡，現耕繼承人繼承", "第8條第5款", ["申請書、租約正本、身分證明", "原承租人除戶謄本、繼承人戶籍謄本", "繼承人耕作切結書、繼承系統表", "有分割協議或拋棄繼承者，另附證明與印鑑證明書"]],
  ["出租人死亡或耕地全部移轉", "第8條第1款", ["申請書、租約正本、身分證明", "土地登記簿謄本 1 份"]],
  ["承租人放棄全部耕作權", "第10條第2款", ["申請書、租約正本、身分證明", "耕作權放棄書與印鑑證明書各 1 份"]],
  ["積欠地租達二年總額", "第10條第3款", ["申請書、租約正本、身分證明", "欠租催告書、終止通知書及送達證明，或調解、調處成立證明，或確定判決"]],
  ["耕地全部變更為非耕地使用", "第10條第5款", ["申請書、租約正本、身分證明", "使用分區證明書、終止意思表示送達與補償費提存證明，或協議書、領款收據與承租人印鑑證明"]],
];
