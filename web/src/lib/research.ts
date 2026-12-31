import type { InterpIdx } from "./types";

export const facilities = [
  ["material", "農業資材室", "資材室|資材倉庫", "農業資材|肥料|農藥", "存放哪些資材？每批用量與進貨頻率為何？", "核對作物面積、資材清單、既有倉儲及堆放動線。"],
  ["machinery", "農機具室", "農機具室|農機室|農機具倉庫|農機具停放", "農機|機械化", "農機具有多大？進出與迴轉需要多少空間？", "比對機型、尺寸、使用權與平面配置。"],
  ["greenhouse", "溫室與網室", "溫室|網室|溫網室", "溫室|網室|設施栽培", "栽培需要哪些環控、基礎與鋪面？", "核對作物、栽培床、排水及結構剖面。"],
  ["mushroom", "菇類栽培場", "菇類|菇場|菇包|太空包", "菇|蕈", "培養、出菇與包裝各需要哪些空間？", "核對菌種、環控設備、栽培架與廢棄包清運方式。"],
  ["packing", "農產品集貨場", "集貨|集運場|共同運銷", "集貨|包裝|分級", "尖峰日有多少到貨量？如何分級與出貨？", "區分暫存、選別、包裝與裝卸空間。"],
  ["processing", "農糧產品加工室", "加工室|加工場|初級加工|自產農產品加工", "加工|乾燥", "原料來源、每批加工量與成品用途為何？", "核對自產資料、設備規格、流程與附屬空間。"],
  ["cold", "冷藏與冷凍庫", "冷藏|冷凍|低溫貯藏", "冷藏|冷凍|貯藏|保鮮", "採收旺季一天入庫多少？平均存放幾天？", "以尖峰庫存比對有效容量，另列走道及設備需求。"],
  ["road", "農路", "農路|農業道路|田間道路", "農路|農業機械", "現有通路能否供作業車輛使用？", "核對路線、使用權、車寬、轉彎半徑與排水。"],
  ["office", "農業管理室", "管理室|農業管理設施", "田間管理|智慧農業", "管理工作與哪一座生產設施有關？", "說明作業內容、管理人力、使用時段及空間配置。"],
  ["energy", "農業綠能設施", "光電|綠能|太陽能|再生能源", "光電|綠能|太陽能", "發電設備如何影響採光及農業生產？", "區分屋頂附屬與地面設置，核對經營實績、遮蔭與設施配置。"],
].map(([id, name, words, tech, question, check]) =>
  ({ id, name, match: new RegExp(words), tech: new RegExp(tech), question, check }));

export function contains(text: string, query: string) {
  const normalize = (s: string) => s.normalize("NFKC").replace(/台/g, "臺").replace(/\s/g, "").toLowerCase();
  const target = normalize(text);
  return query.trim().split(/\s+/).every(word => target.includes(normalize(word)));
}

export function excerpt(text: string, pattern: RegExp) {
  const i = Math.max(0, text.search(pattern) - 28);
  return (i ? "…" : "") + text.slice(i, i + 160) + (text.length > i + 160 ? "…" : "");
}

// These are questions raised by the citing documents, not holdings of the courts.
export const issues: Record<string,string> = {
  "臺北高等行政法院107年度訴字第762號": "已興建農舍的農業用地分割，如何核對套繪管制範圍？",
  "最高行政法院107年度判字第266號": "農舍與農地的併同移轉、分割及解除套繪有何關聯？",
  "最高行政法院91年度判字第2018號": "農舍建造與移轉的時點，如何影響併同移轉規定的適用？",
  "最高行政法院100年度判字第1806號": "審查農業設施的必要性、合理性時，如何說明判斷依據？",
  "最高行政法院94年度裁字第1222號": "撤銷農用證明的期間，應從何時起算？",
  "行政法院45年第8號": "既成道路的公用地役關係，如何影響養護與改善？",
  "行政法院61年度判字第435號": "公眾通行道路的公用地役關係是否須辦理登記？",
};

export type CaseGroup = { kind: string; title: string; refs: { row: InterpIdx; quote: string }[] };
const court = /(?:最高|臺北高等|臺中高等|高雄高等)?行政法院/;
const number = /(\d{2,3})年度?([一-龥]{1,7}字)?第(\d+)號/;

export function remedies(rows: InterpIdx[]) {
  const index = new Map<string, CaseGroup>();
  for (const row of rows) {
    const text = (row.s + "。" + row.c).normalize("NFKC").replace(/\s/g, "").replace(/台北高等/g, "臺北高等");
    function add(kind: string, title: string, at: number) {
      const key = kind + title;
      const item: CaseGroup = index.get(key) || { kind, title, refs: [] };
      if (item.refs.some(r => r.row.id === row.id)) return;
      const start = Math.max(0, at - 22);
      item.refs.push({ row, quote: (start ? "…" : "") + text.slice(start, at + 155) + (text.length > at + 155 ? "…" : "") });
      index.set(key, item);
    }
    for (const m of text.matchAll(new RegExp(court.source + number.source + "(?:、" + number.source + ")*", "g"))) {
      const name = m[0].match(court)![0];
      for (const [, year, type, num] of m[0].matchAll(new RegExp(number.source, "g"))) {
        add("行政裁判引文", name + year + (type ? "年度" + type : "年") + "第" + Number(num) + "號", m.index!);
      }
    }
    if (text.includes("訴願決定")) {
      const cited = text.match(/(?:府|農|院|部)訴[一-龥]{0,2}字第\d{7,12}號(?=訴願決定)/);
      const delivery = /檢送.*訴願決定/.test(row.s);
      add(delivery ? "決定書寄送函" : "訴願相關引文", cited?.[0] || row.no, text.indexOf("訴願決定"));
    }
  }
  return Array.from(index.values());
}

// Keep exact legal citations and dates on the ordinary query path.
export const topics = [
    ["廁所","衛生設備","衛浴","洗手間"],["鋪面","水泥","混凝土","硬鋪面","柏油","鋪設"],
    ["貨車","卡車","車輛"],["外購","自產","原料來源"],["兩間","二間","重複申請","同一筆"],
    ["夾層","樓層","二樓"],["高度","層高"],["面積","坪數"],["住宿","居住","住宅"],
    ["貨櫃","貨櫃屋","貨櫃箱"], ["農證","農用證","農業使用證明","作農業使用","農業使用認定"],
    ["填土","回填","整地","農地改良"], ["圍牆","圍籬","鐵門","柵欄"], ["休耕","雜草","荒蕪","沒種","沒有種","未耕作","未實際","未種植"],
    ["過期","到期","逾期","展延","失效","屆期","失其效力"], ["換申請人","更換申請人","變更申請人","變更起造人","起造人變更","變更名義"],
    ["部分違規","一小塊","只有部分","部分面積","違規面積","部分違反","部分土地"], ["共有人","共有土地","持分","分管","應有部分"],
    ["建照","建築執照","建造執照"], ["固定基礎","基座"], ["完工","報竣","竣工"], ["資材倉庫","農業資材室","資材室"],
    ["農舍","農宅"], ["停車","停放","停車場"], ["增建","擴建","擴充"], ["變更用途","變更使用","改作"],
];
export function questionWords(input:string) {
  if (!/能否|可以|可否|能不能|是否|嗎|如何|怎麼|怎樣|可不可以|要不要|有沒有|一小塊|只有部分|農地上放|得否|[?？]/.test(input)
      || /字第|第.+條|\d{7}|\d+[./年-]\d+/.test(input)) return [];
  const f = facilities.find(x=>x.match.test(input));
  const result = f ? [f.match.source.split("|")] : [];
  for (const g of topics) {
    if (g.some(t=>input.includes(t)) && !result.some(row=>row.some(x=>g.includes(x)))) result.push(g);
  }
  if (input.includes("違規")) result.push(["違規","違反使用","不符規定","違反規定","違法使用"]);
  if (input.includes("容許") && !f) result.push(["容許使用","農業設施","農作產銷設施"]);
  return result;
}

export function estimates(values: Record<string,string>) {
  const read = (k:string) => {
    const v=Number(values[k]);
    return Number.isFinite(v) && v>0 ? v : undefined;
  };
  const area=read("area"), space=read("space"), density=read("density"), yieldKg=read("yieldKg");
  const peak=read("peak"), days=read("days"), capacity=read("capacity");
  const trees=area && density ? area/10000*density : undefined;
  const stock=peak && days ? peak*days : undefined;
  return {
    share: space && area ? space/area*100 : undefined,
    trees, annual: trees && yieldKg ? trees*yieldKg : undefined,
    stock, difference: capacity && stock ? capacity-stock : undefined,
  };
}

// The user must establish the legally relevant denominator and exclusions first.
export function facilityArea(base:string,existing:string,added:string){
  const values=[base,existing,added];
  if(values.some(v=>!/^\d{1,10}(?:\.\d{1,4})?$/.test(v)))return;
  const [b,e,a]=values.map(v=>Math.round(Number(v)*10000));
  if(!b)return;
  return {total:(e+a)/10000,hectares:b/1e8,ratio:(e+a)*100/b,exceeds:e+a>b};
}
