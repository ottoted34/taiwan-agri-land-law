import type { FaqItem } from "./types";
import { norm } from "./text";

const pairs = (s: string) => { const t = norm(s).replace(/[？?，、。\s]/g, ""); return Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2)); };
/** 以相鄰兩字的重疊比例找出相同問題；短關鍵字不比對，避免每次搜尋都出現。 */
export function matchFaq(items: FaqItem[], query: string, max = 2): FaqItem[] {
  const own = pairs(query);
  if (own.length < 4 || /字第|第.+條|\d{6}/.test(query)) return [];
  return items.map(x => { const title = new Set(pairs(x.q)); return { x, score: own.filter(p => title.has(p)).length / own.length }; })
    .filter(h => h.score >= 0.6).sort((a, b) => b.score - a.score).slice(0, max).map(h => h.x);
}
