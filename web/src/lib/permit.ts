import { parseArea } from "./area";
import { openCase, packCase } from "./caseFile";
import { advise, cnDate, no, siteLines, stop, tally, withSource } from "./gov";
import { authority, heightNotes, TXG_RULE } from "./taichung";

/** 檢核項目對照官方原文的查核版本。條文修正日期不同時，頁面會提示項目待更新。 */
export const REVIEWED = "2025-12-31";
export const REVIEWED_ON = "2026-12-31";
export const GROUPS = { docs: "一、檢附文件（第 4 條）", plan: "二、經營計畫應敘明事項（第 12 條）", rule: "三、設施基準與面積", fact: "四、生產事實、必要性與其他不予同意事由" } as const;
export type Group = keyof typeof GROUPS;
export type Item = { id: string; group: Group; name: string; ask: string; articles: string[]; /** 引用到款次時填寫，proof 為該款必有文字，由測試核對。 */ clause?: string; proof?: string };
const item = (group: Group, id: string, name: string, ask: string, ...articles: string[]): Item => ({ id, group, name, ask, articles });
const six = (n: number, proof: string, i: Item): Item => ({ ...i, clause: `第6條第1項第${n}款`, proof });
const doc = (n: number, name: string, ask: string) => item("docs", "doc-" + n, name, ask, "4");
const plan = (n: number, name: string, ask: string) => item("plan", "plan-" + n, name, ask, "12");
export const ITEMS: Item[] = [
  doc(1, "申請人身分證明", "自然人或法人證明是否與申請書一致。"),
  doc(2, "經營計畫", "是否依所申請設施種類的條文敘明事項。"),
  doc(3, "土地登記謄本、地籍圖謄本及分區證明", "是否為最近一個月內。能申請網路電子謄本者免附，都市土地另附分區證明。"),
  doc(4, "設施配置圖", "比例尺不得小於五百分之一，畜牧設施不得小於一千二百分之一。"),
  doc(5, "土地使用同意書", "土地為申請人單獨所有者免附。核對同意的地號與設施。"),
  doc(6, "其他主管機關規定之文件", "依縣市規定核對。"),
  plan(1, "設施名稱", "是否採用附表的細目名稱，並與圖面一致。"),
  plan(2, "設置目的", "每一座設施是否分別說明現有不足之處與用途。"),
  plan(3, "生產計畫", "作物、面積、期作與產量是否可以重算，並與設施有關聯。"),
  plan(4, "興建設施之基地地號及興建面積", "逐地號列出長、寬、面積與合計，並列出既有設施。"),
  plan(5, "現耕農業用地及經營概況", "各地號現在種什麼、實際耕作面積及使用權源。"),
  plan(6, "現有農機具名稱及其數量", "名稱、數量、規格，自有或委託代耕。"),
  plan(7, "設施建造方式", "屋頂、牆面、結構、地面材質與樓層是否和圖說一致。"),
  plan(8, "引用水之來源及廢、污水處理計畫", "灌溉、設施內用水與排水是否分別說明。"),
  plan(9, "對周邊農業環境之影響", "排水方向、鄰地灌排與通行如何維持。"),
  plan(10, "農業事業廢棄物處理及再利用計畫", "會產生哪些種類，各自如何處理。"),
  six(3, "分區使用", item("rule", "land-use", "使用分區、用地別與細目", "對照附表「可申請用地」與謄本、分區證明。", "6", "13")),
  item("rule", "authority", "受理及核定權限", "依縣市規定確認由公所或縣市政府核定。", "5"),
  six(4, "面積或其他申請內容未符合", item("rule", "annex", "附表面積及設置條件", "逐項核對附表基準。算式見下方尺寸與面積。", "13", "6")),
  item("rule", "height", "高度及樓層", "先查附表與縣市規定，未規定高度者不得超過 14 公尺。", "8"),
  item("rule", "total", "農業設施總面積", "先確認是否屬第 7 條的例外，再計算占比。農舍及水土保持設施應一併計入。", "7"),
  item("rule", "same", "相同項目新舊合計", "原有與新增合計不得超過該項基準。", "11"),
  six(2, "經營計畫內容顯不合理", item("fact", "fact", "農業生產事實", "以現勘為準。未見作物時先查季節、休耕與災損。", "6")),
  six(2, "必要性顯不相當", item("fact", "need", "設施必要性", "沒有這座設施，生產會受到什麼影響。", "6")),
  six(2, "必要性顯不相當", item("fact", "scale", "設施規模相當性", "由存放或作業需求推算，不從法定上限倒推。", "6")),
  six(4, "閒置未利用", item("fact", "others", "其他農地或設施使用情形", "申請人其他農業用地或設施有無閒置或未依規定使用。", "6")),
  six(5, "道路通行", item("fact", "road", "道路通行", "是否妨礙道路通行。", "6")),
  six(6, "灌溉或排水", item("fact", "water", "農田灌溉、排水", "是否妨礙灌溉或排水功能。", "6")),
  six(9, "其他土地使用管制", item("fact", "law", "其他土地使用管制法令", "建管、水保、農舍套繪等由權責機關認定。", "6", "31")),
];
/** 第 12 條只適用農作產銷設施。其他種類的計畫應敘明事項不同，不套用這十項。 */
export const itemsFor = (annex: number) => ITEMS.filter(i => i.group !== "plan" || annex === 1);

export const VERDICTS = { "": "未判定", ok: "符合", fix: "補正", check: "待查", fail: "不符", na: "不適用" } as const;
export type Verdict = keyof typeof VERDICTS;
export type Entry = { id: string; verdict: Verdict; evidence: string; date: string; statement: string; reason: string; action: string };
export type Material = { id: string; name: string; count: string; length: string; width: string; layers: string };
export type Machine = { id: string; name: string; count: string; length: string; width: string; own: boolean; permit: boolean };
export type Version = { label: string; date: string; data: string };
export type PermitCase = {
  /** county 空白表示沿用本機的常用縣市。special 為特定分區，kind 為新申請或變更。 */
  county: string; special: string; kind: string;
  title: string; place: string; annexItem: string; facility: string; received: string; visited: string; land: string; existing: string; applied: string; height: string; areaNote: string; zones: string; capacity: string;
  materials: Material[]; machines: Machine[]; entries: Entry[]; versions: Version[];
};
const nextId = (rows: { id: string }[], p: string) => p + (Math.max(0, ...rows.map(r => Number(r.id.slice(1)) || 0)) + 1);
export const newMaterial = (rows: Material[]): Material => ({ id: nextId(rows, "m"), name: "", count: "", length: "", width: "", layers: "1" });
export const newMachine = (rows: Machine[]): Machine => ({ id: nextId(rows, "k"), name: "", count: "1", length: "", width: "", own: true, permit: false });
export const emptyPermit = (): PermitCase => ({
  county: "", special: "", kind: "", title: "", place: "", annexItem: "", facility: "", received: "", visited: "", land: "", existing: "", applied: "", height: "", areaNote: "", zones: "", capacity: "", materials: [], machines: [], versions: [],
  entries: ITEMS.map(i => ({ id: i.id, verdict: "", evidence: "", date: "", statement: "", reason: "", action: "" })),
});
export const annexOf = (c: PermitCase) => Number(c.annexItem.split("-")[0]) || 1;
const active = (c: PermitCase) => { const ids = new Set(itemsFor(annexOf(c)).map(i => i.id)); return c.entries.filter(e => ids.has(e.id)); };

/** 只把該組還沒判定的項目標為符合，已判定者不動。 */
export const passRest = (c: PermitCase, group: Group): PermitCase => { const ids = new Set(itemsFor(annexOf(c)).filter(i => i.group === group).map(i => i.id)); return { ...c, entries: c.entries.map(e => ids.has(e.id) && !e.verdict ? { ...e, verdict: "ok" } : e) }; };

/** 證據不足不得直接判為不符，因此不符須四項齊備。 */
export function entryIssues(e: Entry): string[] {
  const need = (pairs: [string, string][]) => pairs.filter(([v]) => !v.trim()).map(([, n]) => n);
  if (e.verdict === "fail") return need([[e.evidence, "證據"], [e.date, "證據日期"], [e.statement, "當事人說明或通知情形"], [e.reason, "理由"]]);
  if (e.verdict === "fix") return need([[e.action, "應補正事項"]]);
  if (e.verdict === "check") return need([[e.action, "待查事項"]]);
  return [];
}
export function summary(c: PermitCase) {
  const rows = active(c), n = (v: Verdict) => rows.filter(e => e.verdict === v).length;
  return { none: n(""), ok: n("ok"), fix: n("fix"), check: n("check"), fail: n("fail"), na: n("na"), incomplete: rows.filter(e => entryIssues(e).length).length };
}

const NUMBERS = ["land", "existing", "applied", "height"] as const;
/** 數字欄填了卻不是有效正數的欄位。 */
export const badNumbers = (c: PermitCase) => NUMBERS.filter(k => c[k].trim() && parseArea(c[k]) === null);
const num = (s: string) => { const n = parseArea(s); return n === null ? null : Number(n) / 1e6; };
export function materialLimit(land: string): { area: number; note: string } | null {
  const n = num(land);
  if (n === null) return null;
  if (n < 1000) return { area: 0, note: "坐落農業用地未達 0.1 公頃。" };
  return { area: Math.min(200, n * 0.02), note: n < 10000 && n % 1000 ? "附表未明定不足 0.1 公頃零數的算法，此處按面積比例換算，請確認受理機關見解。" : "" };
}
export function machineArea(rows: Machine[]) {
  let projected = 0, skipped = 0;
  for (const r of rows) {
    const [l, w, k] = [num(r.length), num(r.width), num(r.count)];
    if (!r.own || !r.permit || !l || !w || !k) skipped++; else projected += l * w * k;
  }
  return { projected, base: projected * 2.5, skipped };
}
export function materialNeed(rows: Material[]) {
  let area = 0, skipped = 0;
  for (const r of rows) {
    const [l, w, k, h] = [num(r.length), num(r.width), num(r.count), num(r.layers)];
    if (!l || !w || !k || !h) skipped++; else area += l * w * Math.ceil(k / h);
  }
  return { area, skipped };
}

const m2 = (n: number) => n.toLocaleString("zh-TW", { maximumFractionDigits: 2 }) + " 平方公尺";
/** 依已填數字列出算式，未填或格式有誤的不推算。 */
export function areaFacts(c: PermitCase) {
  const land = num(c.land), old = num(c.existing), add = num(c.applied), out: string[] = [];
  if (land !== null) out.push(`坐落土地 ${m2(land)}`);
  if (add !== null) out.push(`申請 ${m2(add)}`);
  if (old !== null && add !== null) out.push(`加計同項目既有 ${m2(old)}，合計 ${m2(old + add)}`);
  const limit = c.annexItem === "1-13" ? materialLimit(c.land)?.area : c.annexItem === "1-6" && c.machines.length ? machineArea(c.machines).base : undefined;
  if (limit !== undefined && add !== null) out.push(`依附表換算上限 ${m2(limit)}，${(old || 0) + add > limit ? "已超過" : "未超過"}`);
  return out.length ? out.join("，") + "。" : "";
}
/** 核算已超過，但對應項目沒有標示補正、待查或不符時提醒，避免通知書漏列。 */
export function conflicts(c: PermitCase): string[] {
  const seen = (id: string) => ["fix", "check", "fail"].includes(c.entries.find(e => e.id === id)?.verdict || ""), land = num(c.land), total = (num(c.existing) || 0) + (num(c.applied) || 0), out: string[] = [];
  const limit = c.annexItem === "1-13" ? materialLimit(c.land)?.area : c.annexItem === "1-6" && c.machines.length ? machineArea(c.machines).base : undefined;
  if (limit !== undefined && num(c.applied) !== null && total > limit && !seen("annex")) out.push("面積超過附表換算上限，但「附表面積及設置條件」沒有標示補正、待查或不符，補正通知不會提到");
  if (land && total > land * 0.4 && !seen("total") && c.entries.find(e => e.id === "total")?.verdict !== "na") out.push("申請加既有已超過土地面積 40%，但「農業設施總面積」沒有標示。如屬第 7 條例外請標不適用");
  if (c.county === "臺中市" && heightNotes(c).over.length && !seen("height")) out.push("高度超過臺中市標準，但「高度及樓層」沒有標示補正、待查或不符");
  return out;
}
const blank = (s: string, name = "待填") => s.trim() || `【${name}】`;
const nameOf = (id: string) => ITEMS.find(i => i.id === id)!;
/** 第 4 條、第 12 條的項目與款次一一對應，其餘無款次者只列條次。 */
export const cite = (i: Item) => i.clause || (i.group === "docs" || i.group === "plan" ? `第${i.articles[0]}條第${i.id.split("-")[1]}款` : i.articles.map(a => `第${a}條`).join("、"));
const RULE = "「申請農業用地作農業設施容許使用審查辦法」";
export function drafts(c: PermitCase) {
  const rows = active(c), pick = (v: Verdict) => rows.filter(e => e.verdict === v), s = summary(c);
  const list = (es: Entry[], line: (e: Entry, i: Item) => string) => es.length ? es.map((e, n) => no(n + 1) + line(e, nameOf(e.id))).join("\n") : "（無）";
  const facility = blank(c.facility, "設施名稱"), place = blank(c.place, "土地地段地號");
  const auth = authority(c), txg = !!auth, high = txg ? heightNotes(c).over : [];
  const facts = [areaFacts(c), c.areaNote.trim() && stop(c.areaNote)].filter(Boolean).join("");
  const correction = !pick("fix").length ? "尚不產生補正通知。目前沒有標示「補正」的項目。" : [`主旨：臺端申請坐落${place}農業用地作農業設施「${facility}」容許使用案，請於【核定期限】前補正，詳如說明，請查照。`,
    "說明：", `一、依據${RULE}第6條${annexOf(c) === 1 ? "、第12條" : ""}${txg ? `及${TXG_RULE}規定，並依臺端` : "規定及臺端"}${blank(cnDate(c.received), "收件日期")}申請書辦理。`, "二、應補正事項如下：",
    list(pick("fix"), (e, i) => `${i.name}（${cite(i)}）：${withSource(blank(e.action, "應補正事項"), e.evidence)}`),
    "三、如無法於期限內完成，請於期限屆滿前以書面敘明理由申請展延。", "四、屆期仍未補正者，將依前開辦法第6條第1項第1款規定不予同意。"].join("\n");
  const visit = ["現勘紀錄單", `案件：${blank(c.title)}`, `土地：${place}`, `設施：${facility}`, `現勘日期：${blank(cnDate(c.visited))}`, "出席人員：【待填】", "一、待確認事項",
    list(pick("check"), (e, i) => `${i.name}：${stop(blank(e.action, "待查事項"))}\n   現場情形：【待填】　照片編號：【待填】`),
    `二、申請面積 ${blank(c.applied)} 平方公尺，實測【待填】平方公尺。`, "三、各筆土地現況", siteLines(c.place),
    ...(c.annexItem === "1-6" && c.machines.length ? ["四、農機具核對", ...c.machines.map(m => `   ${blank(m.name, "名稱")}：計畫 ${blank(m.length, "長")}×${blank(m.width, "寬")} 公尺，${blank(m.count, "數量")} 台　現場【有／無】　實測【待填】　使用證【待填】`), "五、當事人陳述：【待填】"] : ["四、當事人陳述：【待填】"]), "（本紀錄只記載客觀事實，判斷另於簽稿敘明。）"].join("\n");
  const memo = [`主旨：有關坐落${place}「${facility}」容許使用申請案審查情形，簽請核示。`, "說明：", `一、本案於${blank(cnDate(c.received), "收件日期")}收件，${c.visited ? cnDate(c.visited) + "現勘" : "【尚未現勘】"}。${tally(s, VERDICTS)}`, "二、需處理事項如下：",
    list(rows.filter(e => ["fix", "check", "fail"].includes(e.verdict)), (e, i) => `${i.name}（${VERDICTS[e.verdict]}，${cite(i)}）：${stop(e.reason.trim() || e.action.trim() || "【待填】")}`),
    `三、面積核算：${facts || "【待填】"}`, ...(auth ? [`四、核定權限：${auth.cite ? auth.text.replace(/。$/, "") + `（${TXG_RULE}${auth.cite}）。` : auth.text}`] : []),
    ...(high.length ? [`五、高度：申請高度 ${c.height.trim()} 公尺，超過「臺中市農業設施高度及樓層審查標準」附表所定${high.join("、")}，請確認有無不受限制之情形。`] : []), `擬辦：${(auth && !auth.who) || conflicts(c).length ? "【待填】" : advise(s, auth?.who === "city" ? "書面審查符合規定，擬檢送市府核定。" : "擬同意容許使用，並依規定核發同意書。")}`].join("\n");
  const fail = pick("fail"), open = s.none + s.fix + s.check;
  const forward = !auth ? "" : auth.who !== "city" ? `尚不產生送市府函。${auth.who ? "本案由公所審查及核定。" : auth.text}` : open || s.incomplete ? `尚不產生送市府函。書面審查尚有 ${open} 項未判定、補正或待查${s.incomplete ? `，${s.incomplete} 項欄位未填齊` : ""}。`
    : [`主旨：檢送坐落${place}農業用地作農業設施「${facility}」容許使用申請案書面審查資料1份，請查照核處。`, "說明：", `一、依據${TXG_RULE}${auth.cite}規定辦理。`,
      `二、本案於${blank(cnDate(c.received), "收件日期")}收件，${c.visited ? cnDate(c.visited) + "現勘" : "【現勘情形】"}。${facts}`,
      `三、公所書面審查結果：符合 ${s.ok} 項、不符 ${s.fail} 項、不適用 ${s.na} 項。${fail.length ? `不符項目為${fail.map(e => nameOf(e.id).name).join("、")}，理由詳書面審查表。` : ""}`,
      "四、檢附書面審查表、申請書及附件各【份數】份。"].join("\n");
  const decision = auth?.who === "city" ? "尚不產生決定理由草稿。本案由市府核定，公所不作成准駁，請改用「送市府函」。" : open || s.incomplete || !fail.length
    ? `尚不產生決定理由草稿。${open ? `尚有 ${open} 項未判定、補正或待查。` : ""}${s.incomplete ? `尚有 ${s.incomplete} 項欄位未填齊。` : ""}${!open && !s.incomplete ? "目前沒有判定不符的項目。" : ""}`
    : ["【待核定】決定理由草稿（准駁由有權機關決定）", list(fail, (e, i) => [i.name, `   依據：${RULE}${cite(i)}。`, `   證據：${e.evidence.trim()}（${cnDate(e.date)}）。`, `   當事人說明：${stop(e.statement)}`, `   理由：${stop(e.reason)}`].join("\n")),
      "作成前請確認已給予陳述意見機會，並載明救濟方法、期間及受理機關【待填】。"].join("\n");
  return { correction, visit, memo, decision, forward };
}

const NAMES: Partial<Record<keyof PermitCase, string>> = { county: "適用縣市", special: "特定分區", kind: "案件類型", title: "案件代稱", place: "土地地段地號", annexItem: "附表細目", facility: "設施名稱", received: "收件日期", visited: "現勘日期", land: "土地面積", existing: "既有設施面積", applied: "申請面積", height: "高度", areaNote: "面積核算", zones: "分區尺寸及作業空間", capacity: "既有可用容量", materials: "資材清單", machines: "農機具清單" };
export const saveVersion = (c: PermitCase, label: string, date: string): PermitCase => {
  const { versions, ...rest } = c;
  return { ...c, versions: [...versions, { label, date, data: JSON.stringify(rest) }] };
};
export function readVersion(v: Version): PermitCase {
  return openCase(JSON.stringify({ format: FILE.format, version: FILE.version, case: { ...withPlace(JSON.parse(v.data)), versions: [] } }), FILE);
}
export function compare(now: PermitCase, v: Version) {
  const old = readVersion(v), show = (x: unknown) => typeof x === "string" ? x : Array.isArray(x) ? x.map(r => r.name || "未命名").join("、") : "";
  const out = (Object.keys(NAMES) as (keyof PermitCase)[]).filter(k => JSON.stringify(old[k]) !== JSON.stringify(now[k])).map(k => ({ name: NAMES[k]!, from: show(old[k]) || "未填", to: show(now[k]) || "未填" }));
  for (const e of now.entries) {
    const o = old.entries.find(x => x.id === e.id)!;
    if (o.verdict !== e.verdict) out.push({ name: nameOf(e.id).name, from: VERDICTS[o.verdict], to: VERDICTS[e.verdict] });
  }
  return out;
}
const withPlace = (old: Record<string, unknown>) => ({ place: "", county: "", special: "", kind: "", ...old });
const FILE = { format: "agri-permit-review", version: 3, upgrade: { 1: withPlace, 2: withPlace }, maxText: 200_000, checks: { verdict: Object.keys(VERDICTS), county: ["", "臺中市", "其他"], special: ["", "yes", "no"], kind: ["", "new", "change"] },
  model: { ...emptyPermit(), materials: [newMaterial([])], machines: [newMachine([])], entries: [emptyPermit().entries[0]], versions: [{ label: "", date: "", data: "" }] } as PermitCase };
export const savePermit = (c: PermitCase) => packCase(c, FILE);
export function loadPermit(text: string): PermitCase {
  const c = openCase(text, FILE);
  if (c.entries.map(e => e.id).join() !== ITEMS.map(i => i.id).join()) throw new Error("檢核項目與目前版本不符");
  try { c.versions.forEach(readVersion); } catch { throw new Error("另存版本的內容不符"); }
  return c;
}
