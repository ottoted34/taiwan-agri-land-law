import type { AnnexData, AnnexItem } from "./types";
import { norm } from "./text";

/** 細目內含的個別設施，例如「一、農路 二、駁崁」。 */
export function parts(item: AnnexItem): string[] {
  return item.name.split("\n").map(s => s.replace(/^(?:[一二三四五六七八九十]+、|[(（][一二三四五六七八九十]+[)）])/, "").replace(/^指/, ""))
    .filter(s => s && s !== "其他");
}
export function annexTitle(item: AnnexItem) {
  const list = parts(item);
  if (/^指/.test(item.name)) return item.category;
  return list.length > 1 && /^一、/.test(item.name) ? item.category : list[0];
}

// 詢問條件的用語不影響設施名稱的比對。
const ASK = /(?:最大|最小|最多|可以|可否|能否|能不能|是否|要|能|可|的|在)?(?:樓地板)?(?:面積|高度|坪數|平方公尺|上限|下限|限制|條件|規定|基準|多大|多高|多少|幾坪|幾層|樓層|用地|申請|興建|容許使用|容許|設置|怎麼|如何|嗎|呢)|[?？\s]/g;

export type AnnexHit = { item: AnnexItem; word: string; lines: string[]; note?: string };

/** 依查詢找出附表細目。只比對細目名稱與俗稱，不以條文中的附帶提及作為命中。 */
export function findAnnex(data: AnnexData, query: string, max = 5): AnnexHit[] {
  if (/字第|第.+條|\d{6}/.test(query)) return [];
  const q = norm(query);
  const core = norm(query.replace(ASK, " ")).trim();
  const hits: (AnnexHit & { score: number })[] = [];
  for (const item of data.items) {
    let word = "", score = 0;
    for (const alias of item.alias) if (q.includes(norm(alias)) && alias.length > word.length) { word = alias; score = 100 + alias.length * 10; }
    for (const name of parts(item)) {
      const clean = norm(name.replace(/[(（].*$/, ""));
      // 列舉式名稱（畜舍、管理室…）只作次要比對
      const listed = /[、，]/.test(clean);
      const hit = listed ? clean.split(/[、，]/).find(n => n.length >= 3 && q.includes(n)) : clean.length >= 2 && q.includes(clean) ? clean
        : core.length >= 2 && !/^(?:農業|設施|農業設施|農業用地|農地|林業|畜牧|水產|養殖|處理|生產|其他|產品|場所|農產品)$/.test(core) && clean.includes(core) ? core : undefined;
      if (hit) {
        const value = (listed ? 40 : /^一、/.test(item.name) ? 60 : 110) + hit.length * 10;
        if (value > score) { word = hit; score = value; }
      }
    }
    if (score) hits.push({ item, word, score, lines: keyLines(item, word), note: Object.entries(data.notes).find(([k]) => q.includes(norm(k)) && item.alias.includes(k))?.[1] });
  }
  return hits.sort((a, b) => b.score - a.score || a.item.annex - b.item.annex).slice(0, max);
}

// 俗稱與附表用字不同時的對照，用來定位所屬項次。
const WORDING: Record<string, RegExp> = Object.fromEntries([
  ...["冷藏庫", "冷凍庫", "冷庫", "冷凍冷藏"].map(k => [k, /冷藏.{0,3}凍.{0,2}庫/]),
  ...["魚塭", "蝦池", "養魚", "室外養殖"].map(k => [k, /養殖池/]), ["水產加工", /初級加工/],
]);
/** 依「一、二、」分段，子項（一）、1. 跟隨所屬項次；第一段前的總則自成一段。 */
function sections(rule: string): string[][] {
  const out: string[][] = [];
  for (const line of rule.split("\n")) {
    if (!out.length || /^[一二三四五六七八九十]+、/.test(line)) out.push([line]); else out[out.length - 1].push(line);
  }
  return out;
}
/** 節錄與查詢用語有關的完整項次，不改寫文字。無法定位時回傳空陣列，由畫面引導展開全文，不任意挑選數字。 */
export function keyLines(item: AnnexItem, word: string): string[] {
  if (item.rule.length <= 260) return item.rule.split("\n");
  const all = sections(item.rule);
  // 畜禽按動物別訂面積：雞舍、養雞 → 標題加上含「雞」的子項
  const animal = item.annex === 5 && word.match(/^(?:養(.+)|(.+)[舍寮])$/);
  const kind = animal && (animal[1] || animal[2]);
  if (kind && !/[畜禽]/.test(kind)) return all.flatMap(([head, ...rest]) => {
    const own = rest.filter(l => l.includes(kind));
    return own.length ? [head, ...own] : head.includes(kind) ? [head, ...rest] : [];
  });
  const has = (text: string) => WORDING[word] ? WORDING[word].test(text) : norm(text).includes(norm(word));
  const general = /^[一二三四五六七八九十]+、/.test(all[0][0]) ? [] : [all[0]];
  const body = all.slice(general.length);
  const titled = body.filter(([head]) => has(head.slice(0, 18)));
  const chosen = titled.length ? titled : body.filter(b => b.some(has));
  return chosen.length ? [...general, ...chosen].flat() : [];
}
