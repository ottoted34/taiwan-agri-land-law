import { openCase, packCase } from "./caseFile";
import { advise, cnDate, no, siteLines, stop, tally, withSource } from "./gov";
import { entryIssues, type Entry, type Verdict } from "./permit";

/** proof 為條文中必有的文字，測試以收錄的官方原文核對，避免條次或款次引錯。 */
export type WorkItem = { id: string; group: string; name: string; ask: string; law: string; article: string; cite: string; proof: string };
type Draft = { name: string; kind: "notice" | "visit" | "memo" | "decision"; lead: string };
export type Work = {
  title: string; intro: string; /** 主旨，#為土地。 */ subject: string; /** 通知的依據條次與屆期效果，效果未明定者留待填。 */ basis: string; late: string; laws: Record<string, string>; groups: Record<string, string>; items: WorkItem[];
  verdicts: Record<Verdict, string>; drafts: Draft[]; tips?: string[];
};
export const LAW_NAMES: Record<string, string> = { M0020015: "農業用地作農業使用認定及核發證明辦法", M0110013: "農業用地興建農舍辦法", M0020022: "申請農業用地作農業設施容許使用審查辦法", M0020001: "農業發展條例", M0020016: "農業用地違規使用檢舉獎勵辦法", D0070030: "區域計畫法", D0070001: "都市計畫法", A0030055: "行政程序法", A0030210: "行政罰法" };
export const CHECKED_ON = "2026-12-31";
const usual: Record<Verdict, string> = { "": "未判定", ok: "符合", fix: "補正", check: "待查", fail: "不符", na: "不適用" };
const maker = (law: string) => (group: string, id: string, name: string, ask: string, article: string, clause: string, proof: string, other = law): WorkItem =>
  ({ id, group, name, ask, law: other, article, cite: `第${article.replace("-", "條之")}${article.includes("-") ? "" : "條"}${clause}`, proof });
const c = maker("M0020015"), h = maker("M0110013"), v = maker("M0020001"), s = maker("M0020022");

export type WorkId = "cert" | "house" | "violation" | "inspect";
export const WORKS: Record<WorkId, Work> = {
  cert: {
    title: "農用證明審查工作單", intro: "核對文件、現場使用與設施合法性，產生補正通知、現勘單、簽稿與駁回理由草稿。", subject: "臺端申請坐落#農業用地作農業使用證明書案", basis: "第12條", late: "屆期仍未補正或補正仍未符合規定者，將依前開辦法第12條規定駁回。",
    laws: { M0020015: "2016-02-15" }, verdicts: usual,
    tips: ["實地勘查以一次為限（第 10 條），先補齊文件、確認指界再排勘查。", "賦稅減免或移轉用途不同時，效期與後續列管請另查常見問題。"],
    groups: { docs: "一、檢附文件", use: "二、作農業使用的情形", bar: "三、不得認定的情形（沒有該情形請標「符合」）", part: "四、部分面積例外", visit: "五、實地勘查程序" },
    items: [
      c("docs", "doc-1", "土地登記謄本及地籍圖謄本", "是否為最近一個月內核發。地政機關可網路查詢者免附。", "7", "第1項第1款", "最近一個月內核發之土地登記謄本"),
      c("docs", "doc-2", "申請人身分證明", "自然人或法人證明是否與申請書一致。", "7", "第1項第2款", "申請人國民身分證影本"),
      c("docs", "doc-3", "目的事業主管機關許可及其他文件", "依現場設施或使用情形核對。", "7", "第1項第3款", "目的事業主管機關許可文件"),
      c("docs", "doc-4", "都市計畫土地使用分區證明", "屬都市土地才需要，其餘標不適用。", "7", "第2項", "都市計畫土地使用分區證明"),
      c("docs", "doc-5", "共有土地分管或切結文件", "共有土地有違規使用，且申請人未違規時才需要。", "8", "第1項", "全體共有人簽署之分管契約書圖"),
      c("use", "use-1", "實際作農作、森林、養殖、畜牧、保育使用", "未見作物時先查休耕、季節及不可抗力，再下判斷。", "4", "第1款", "依規定辦理休耕、休養、停養"),
      c("use", "use-2", "農業設施合法文件", "核對容許使用同意書、建照或從來使用證明。", "4", "第2款", "容許使用同意書及建築執照"),
      c("use", "use-3", "農舍建築執照", "有農舍時核對，並查套繪管制。", "4", "第3款", "檢附農舍之建築執照"),
      c("bar", "bar-1", "設施或農舍超過核准面積或變更用途", "對照核定圖說、執照與現場。", "5", "第1款", "超過核准使用面積"),
      c("bar", "bar-2", "合併計算基地的農地已移轉", "以多筆農地合併興建的舊農舍才需查。", "5", "第2款", "多筆農業用地合併計算基地面積"),
      c("bar", "bar-3", "阻斷排灌水系統", "現場查看溝渠、涵管與鄰地排水。", "5", "第3款", "阻斷排灌水系統"),
      c("bar", "bar-4", "無關農業或妨礙耕作的障礙物、砂石、廢棄物、柏油、水泥", "標示位置、面積並拍照。", "5", "第4款", "障礙物、砂石、廢棄物、柏油、水泥"),
      c("part", "part-1", "墳墓、小廟、公共設施、合法房屋等例外", "逐一核對款次、時間與證明文件，沒有則標不適用。", "6", "第1款至第5款", "面積在十平方公尺以下"),
      c("part", "part-2", "共有土地違規面積未大於違規者應有部分", "以持分試算面積，並核對第 8 條文件。", "6", "第6款", "違規面積未大於違規使用共有人之應有部分面積"),
      c("visit", "visit-1", "通知申請人到場指界及說明", "界址無法確定時，告知申請人申請鑑界。", "10", "第3項", "應通知申請人到場指界及說明"),
      c("visit", "visit-2", "通知土地所有權人到場", "申請人不是所有權人時才需要。", "10", "第4項", "應通知土地所有權人到場"),
      c("visit", "visit-3", "勘查紀錄表", "記錄日期、出席人員、現況與照片編號。", "10", "第2項", "應填具勘查紀錄表"),
    ],
    drafts: [{ name: "補正通知", kind: "notice", lead: "請於【核定期限】前補正" }, { name: "現勘單", kind: "visit", lead: "" }, { name: "簽稿", kind: "memo", lead: "" }, { name: "駁回理由", kind: "decision", lead: "" }],
  },
  house: {
    title: "農舍申請人資格審查工作單", intro: "核對興建農舍的申請人資格、農地條件與經營計畫。適用農業發展條例第 18 條第 1 項案件，89 年修正前取得的農地請先確認案型。", subject: "臺端申請於坐落#農業用地興建農舍資格審查案", basis: "第2條", late: "屆期未補正之處理【請核對依據後填列】。",
    laws: { M0110013: "2022-11-01" }, verdicts: usual, tips: ["89 年 1 月 28 日修正施行前取得者，適用第 3 條或第 4 條，條件不同。", "都市計畫、國家公園及縣市另有規定，請併查。"],
    groups: { who: "一、申請人資格", land: "二、農地條件", plan: "三、農業使用與經營計畫", build: "四、配置原則（建管單位主審）" },
    items: [
      h("who", "who-1", "申請人已成年", "核對身分證明。", "2", "第1項第1款", "已成年"),
      h("who", "who-2", "戶籍與農地在同一縣市，且取得及設籍均滿二年", "列出土地取得日、戶籍登記日與申請日。", "2", "第1項第2款", "均應滿二年"),
      h("who", "who-4", "無自用農舍", "查農舍建照紀錄及切結。", "2", "第1項第4款", "申請人無自用農舍"),
      h("who", "who-6", "五年內未曾取得農舍建造執照", "有紀錄時核對是否撤銷、失效或滅失。", "6", "", "五年內曾取得個別農舍或集村農舍建造執照"),
      h("land", "land-3", "農地面積不小於 0.25 公頃", "集村農舍與離島地區另有例外。", "2", "第1項第3款", "不得小於零點二五公頃"),
      h("land", "land-5", "申請人為土地所有權人，且該筆未曾申請興建農舍", "核對登記謄本與套繪紀錄。", "2", "第1項第5款", "屬未經申請興建農舍者"),
      h("land", "land-b", "不屬於不得興建農舍的分區或用地", "對照分區與編定類別。", "5", "第1項", "不得依本辦法申請興建農舍"),
      h("plan", "plan-1", "確供農業使用", "以經營計畫書對照現勘作物與面積。", "2", "第2項", "確供農業使用"),
      h("plan", "plan-2", "不影響農業生產環境及農村發展", "核對整體配置、排水與鄰田。", "2", "第2項", "不影響農業生產環境及農村發展"),
      h("build", "build-1", "農舍用地不超過 10%，農業經營用地完整且不低於 90%", "看配置圖的面積檢討與區塊完整性。", "9", "第2項第3款", "應為完整區塊"),
      h("build", "build-2", "圍牆不超過農舍用地範圍", "對照配置圖。", "9", "第2項第1款", "農舍興建圍牆"),
      h("build", "build-3", "放流水排放同意", "排入灌排系統或私有水體者須取得同意。", "9", "第2項第5款", "農舍之放流水應符合放流水標準"),
    ],
    drafts: [{ name: "補正通知", kind: "notice", lead: "請於【核定期限】前補正" }, { name: "現勘單", kind: "visit", lead: "" }, { name: "簽稿", kind: "memo", lead: "" }, { name: "不予核定理由", kind: "decision", lead: "" }],
  },
  violation: {
    title: "農地違規使用查報工作單", intro: "由受理檢舉、現場查證到移送裁罰機關與複查。農業單位查報，土地使用裁罰依區域計畫法或都市計畫法由權責機關辦理。", subject: "臺端所有（使用）坐落#農業用地使用情形案", basis: "第32條", late: "屆期未改善者，將移請土地使用管制權責機關依規定辦理。",
    laws: { M0020001: "2026-11-20", M0020016: "2025-12-10", D0070030: "2000-01-26", D0070001: "2021-05-26", M0020022: "2025-12-31", A0030055: "2021-01-20", A0030210: "2022-06-15" },
    verdicts: { "": "未確認", ok: "已確認", fix: "請改善", check: "待查", fail: "疑似違規", na: "不適用" },
    tips: ["檢舉人姓名與聯絡方式依法保密，請勿填入本工作單、照片或移送附件。", "現況與核准內容不符，不等於已認定違規。先查核准文件與從來使用。"],
    groups: { intake: "一、受理", fact: "二、現況與合法性查證", other: "三、會辦其他機關", next: "四、程序與後續" },
    items: [
      v("intake", "intake-1", "違規地點可以確認", "核對鄉鎮、地段地號或位置，必要時用地籍套繪定位。", "7", "第2款", "地段、地號、住址或相關位置資料", "M0020016"),
      v("intake", "intake-2", "檢舉內容有可查證的資料", "列出具體情形、時間與照片。", "7", "第3款", "可供查證之相關資料", "M0020016"),
      v("intake", "intake-3", "檢舉人資料已分開保管", "本工作單及附件不得出現檢舉人資料。", "9", "", "應嚴予保密", "M0020016"),
      v("fact", "zone", "使用分區及用地編定", "決定適用區域計畫法或都市計畫法。", "69", "第1項", "應依區域計畫法或都市計畫法規定處理"),
      v("fact", "use", "現況使用、面積與位置", "量測面積並拍照，只記客觀事實。", "32", "第1項", "應加強稽查及取締"),
      v("fact", "legal", "核准文件或從來使用證明", "查容許使用、建照、農舍及其他許可。", "33", "第2項", "未依計畫內容使用者", "M0020022"),
      v("fact", "fill", "堆置、填埋或回填土石方、廢棄物", "記錄材質、範圍與高度，必要時請環保單位認定。", "10-1", "第2項", "不得為營建剩餘土石方、廢棄物"),
      v("other", "nonurban", "移請非都市土地管制機關", "非都市土地適用，都市土地標不適用。", "21", "第1項", "新臺幣六萬元以上三十萬元以下罰鍰", "D0070030"),
      v("other", "urban", "移請都市計畫機關", "都市土地適用，非都市土地標不適用。", "79", "第1項", "新臺幣六萬元以上三十萬元以下罰鍰", "D0070001"),
      v("next", "hear", "陳述意見機會", "限制權利的處分作成前，由處分機關辦理。", "102", "", "陳述意見之機會", "A0030055"),
      v("next", "hear-2", "裁處前陳述意見", "確認有無得免除的情形。", "42", "", "裁處前，應給予受處罰者陳述意見之機會", "A0030210"),
      v("next", "review", "限期改善後複查", "登記期限並排定複查日期。", "69", "第3項", "限期令其清除改正"),
      v("next", "reward", "檢舉獎勵條件", "裁罰有案後再審核，匿名檢舉不發給。", "2", "", "經裁罰有案者", "M0020016"),
    ],
    drafts: [{ name: "改善通知", kind: "notice", lead: "請於【核定期限】前改善並回復" }, { name: "現勘單", kind: "visit", lead: "" }, { name: "簽稿", kind: "memo", lead: "" }, { name: "移送查處意見", kind: "decision", lead: "" }],
  },
  inspect: {
    title: "農業設施抽查工作單", intro: "已取得容許的設施完工檢查、抽查、限期改善與廢止前查核。", subject: "臺端坐落#之農業設施使用情形案", basis: "第33條第2項", late: "屆期仍未改善者，得依前開辦法第33條第2項規定廢止許可。",
    laws: { M0020022: "2025-12-31" }, verdicts: { ...usual, fix: "限期改善" }, tips: ["限期改善期間至多三個月，得展延一次，展延不得超過三個月（第 33 條第 3 項）。"],
    groups: { done: "一、期限與完工", use: "二、是否依核定計畫使用", next: "三、改善與通報" },
    items: [
      s("done", "done-1", "免建照設施一年內完成並報完工檢查", "由同意書核發日起算，屆期未報者另行研議。", "32", "第1項", "應於一年內完成興建使用"),
      s("done", "done-2", "應請建照者六個月內提出申請", "核對申請日與展延紀錄。", "32", "第4項", "應於六個月內向建築主管機關提出申請"),
      s("use", "use-1", "用途與核定計畫一致", "逐區對照核定圖說與現場。", "33", "第1項", "應依原核定之計畫內容使用"),
      s("use", "use-2", "沒有作住宅、工廠或其他非農業使用", "看到隔間、廚衛或設備時先問明用途，不單憑外觀認定。", "33", "第1項", "不得作為住宅、工廠或其他非農業使用"),
      s("use", "use-3", "面積、高度與位置相符", "以實測對照核定值。", "33", "第2項", "抽查是否依核定計畫內容使用"),
      s("use", "use-4", "有無配合政策休耕、休養、停養", "閒置時先查原因，此類不在廢止之列。", "33", "第2項", "配合政策休耕、休養、停養者"),
      s("next", "next-1", "限期改善與複查", "記錄通知日、期限、展延與複查結果。", "33", "第3項", "限期改善期間至多三個月"),
      s("next", "next-2", "領有建照者通知建築主管機關", "廢止許可時一併通知。", "33", "第4項", "一併通知建築主管機關處理"),
      s("next", "next-3", "含綠能設施者通知能源主管機關", "通知限期改善或廢止時一併通知。", "33", "第5項", "一併通知能源主管機關"),
    ],
    drafts: [{ name: "限期改善通知", kind: "notice", lead: "請於【核定期限】前改善並回復" }, { name: "現勘單", kind: "visit", lead: "" }, { name: "簽稿", kind: "memo", lead: "" }, { name: "廢止前查核理由", kind: "decision", lead: "" }],
  },
};

/** 常用縣市為臺中市時顯示。原文由 taichung.test.ts 核對。 */
export const TXG_TIPS: Partial<Record<WorkId, [string, string]>> = {
  cert: ["核發後於次月五日前，將證明書函送市府農業局建檔列管（抽查作業要點第 3 點）。", "TXG-GL000354"],
  inspect: ["限期改善以三個月為上限，得展延一次，展延不得超過三個月（容許辦法第 33 條第 3 項）。臺中市要點第 22 點仍寫二個月，和現行容許辦法不同。", "TXG-GL000357"],
  violation: ["整地案件：非山坡地且沒有土石方移入或移出者免申請。移入土方須向市府申請，不得為砂、石、磚、瓦、混凝土塊，整地後不得高於鄰近道路或溝渠（整地審查作業要點第 3、9、10 點）。", "TXG-GL000356"],
};
export const PURPOSES = ["不課徵土地增值稅", "免徵遺產稅", "免徵贈與稅", "其他"] as const;
export type WorkCase = { type: string; /** 農用證明的申請用途。 */ purpose: string; title: string; place: string; received: string; visited: string; note: string; entries: Entry[] };
export const emptyWork = (id: WorkId): WorkCase => ({ type: id, purpose: "", title: "", place: "", received: "", visited: "", note: "", entries: WORKS[id].items.map(i => ({ id: i.id, verdict: "", evidence: "", date: "", statement: "", reason: "", action: "" })) });
export const workIssues = entryIssues;
export const workOf = (w: WorkCase) => WORKS[w.type as WorkId];
export function workSummary(w: WorkCase) {
  const n = (k: Verdict) => w.entries.filter(e => e.verdict === k).length;
  return { none: n(""), ok: n("ok"), fix: n("fix"), check: n("check"), fail: n("fail"), na: n("na"), incomplete: w.entries.filter(e => entryIssues(e).length).length };
}
export const rest = (w: WorkCase, group: string): WorkCase => { const ids = new Set(workOf(w).items.filter(i => i.group === group).map(i => i.id)); return { ...w, entries: w.entries.map(e => ids.has(e.id) && !e.verdict ? { ...e, verdict: "ok" } : e) }; };

const blank = (t: string, name = "待填") => t.trim() || `【${name}】`;
export function workDrafts(w: WorkCase): [string, string][] {
  const work = workOf(w), sum = workSummary(w), main = Object.keys(work.laws)[0], place = blank(w.place, "土地地段地號"), names = work.verdicts, law = `「${LAW_NAMES[main]}」`;
  const subject = work.subject.replace("#", place), cite = (i: WorkItem) => (i.law === main ? "" : `「${LAW_NAMES[i.law]}」`) + i.cite;
  const list = (k: Verdict[], line: (e: Entry, i: WorkItem) => string) => w.entries.filter(e => k.includes(e.verdict)).map((e, n) => no(n + 1) + line(e, work.items.find(i => i.id === e.id)!)).join("\n") || "（無）";
  return work.drafts.map(({ name, kind, lead }): [string, string] => {
    if (kind === "notice" && !sum.fix) return [name, `尚不產生${name}。目前沒有標示「${names.fix}」的項目。`];
    if (kind === "notice") return [name, [`主旨：${subject}，${lead}，詳如說明，請查照。`, "說明：", `一、依據${law}${work.basis}規定${["cert", "house"].includes(w.type) ? `及臺端${blank(cnDate(w.received), "收件日期")}申請書` : ""}辦理。`, "二、應辦理事項如下：",
      list(["fix"], (e, i) => i.group === "docs" ? `${i.name}（${cite(i)}）：${withSource(blank(e.action, "應辦理事項"), e.evidence)}` : `${stop(blank(e.action, "應辦理事項")).replace(/[。！？]$/, "")}（${cite(i)}${e.evidence.trim() ? `，見${e.evidence.trim().replace(/[。.]$/, "")}` : ""}）。`), `三、${work.late}`].join("\n")];
    if (kind === "visit") return [name, ["現勘紀錄單", `案件：${blank(w.title)}`, `土地：${place}`, `現勘日期：${blank(cnDate(w.visited))}`, "出席人員：【待填】", "一、待確認事項",
      list(["check"], (e, i) => `${i.name}：${stop(blank(e.action, "待查事項"))}\n   現場情形：【待填】　照片編號：【待填】`), "二、各筆土地現況", siteLines(w.place), "三、當事人陳述：【待填】", "（本紀錄只記載客觀事實，判斷另於簽稿敘明。）"].join("\n")];
    if (kind === "memo") return [name, [`主旨：${subject.replace(/^臺端(?:所有（使用）)?/, "有關")}辦理情形，簽請核示。`, "說明：", `一、本案於${blank(cnDate(w.received), "受理日期")}受理，${w.visited ? cnDate(w.visited) + "現勘" : "【尚未現勘】"}。${w.purpose ? `申請用途為${w.purpose}。` : w.type === "cert" ? "申請用途為【待填】。" : ""}${tally(sum, names)}`,
      "二、需處理事項如下：", list(["fix", "check", "fail"], (e, i) => `${i.name}（${names[e.verdict]}，${cite(i)}）：${stop(e.reason.trim() || e.action.trim() || "【待填】")}`), `三、補充說明：${w.note.trim() ? stop(w.note) : "【待填】"}`, `擬辦：${w.type === "cert" ? advise(sum, "經審查符合規定，擬核發農業用地作農業使用證明書。") : w.type === "house" ? advise(sum, "經審查符合申請人資格，擬依程序核定。") : "【待填】"}`].join("\n")];
    const open = sum.none + sum.fix + sum.check;
    if (open || sum.incomplete || !sum.fail) return [name, `尚不產生${name}草稿。${open ? `尚有 ${open} 項未完成查核或改善。` : ""}${sum.incomplete ? `尚有 ${sum.incomplete} 項欄位未填齊。` : ""}${!open && !sum.incomplete ? `目前沒有「${names.fail}」的項目。` : ""}`];
    return [name, [`【待核定】${name}草稿（由有權機關決定）`, `土地：${place}`, list(["fail"], (e, i) => `${i.name}\n   依據：${i.law === main ? law : ""}${cite(i)}。\n   證據：${e.evidence.trim()}（${cnDate(e.date)}）。\n   當事人說明：${stop(e.statement)}\n   理由：${stop(e.reason)}`), "作成處分前請確認已給予陳述意見機會，並載明救濟方法、期間及受理機關【待填】。"].join("\n")];
  });
}

const FORMAT = "agri-worksheet";
export const packWork = (w: WorkCase) => packCase(w, { format: FORMAT, version: 2, model: w });
export function openWork(text: string, id: WorkId): WorkCase {
  const w = openCase(text, { format: FORMAT, version: 2, upgrade: { 1: old => ({ purpose: "", ...old }) }, model: { ...emptyWork(id), entries: [emptyWork(id).entries[0]] }, checks: { verdict: Object.keys(usual), type: Object.keys(WORKS) } });
  if (w.type !== id) throw new Error(`這是「${workOf(w).title}」的案件檔，請到該頁開啟`);
  if (w.entries.map(e => e.id).join() !== WORKS[id].items.map(i => i.id).join()) throw new Error("檢核項目與目前版本不符");
  return w;
}
