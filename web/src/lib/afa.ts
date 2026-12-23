import { traceLead } from "./afaTrace";
import { cnToInt, rocToIso } from "./text";
import type { InterpIdx, LawIdx } from "./types";

export const groups = {
  mention: "其他公文提及農糧署",
  cited: "僅見引用",
  agency: "農糧署名下",
  delegated: "農授糧字",
  prefix: "其他農糧字頭",
  history: "法規沿革",
};
type Entry = {
  group: keyof typeof groups;
  no: string;
  record?: InterpIdx;
  context?: string;
  law?: LawIdx;
  citations: { source: InterpIdx; alternates: InterpIdx[]; lead: string; excerpt: string; date?: string }[];
};

const compact = (s: string) => s.normalize("NFKC").replace(/\s/g, "");
// Keep the prefix and leading zeros. A number alone cannot identify the issuer.
const pattern = /農(?:授糧|糧[一-龥]{0,3}?)字第?([0-9〇○零一二三四五六七八九]{7,12}[A-Za-z]?)(?![0-9〇○零一二三四五六七八九A-Za-z])號?/g;
const serial = (s: string) => s.toUpperCase().replace(/[〇○零一二三四五六七八九]/g, c => String(Math.max(0, "零一二三四五六七八九".indexOf(c))));

// Only convert individual numeral characters inside a serial. Leave the quoted text intact.
function* references(text: string) {
  for (const m of text.matchAll(pattern)) {
    if (/[○〇]{3,}/.test(m[1])) continue;
    const no = m[0].split("字")[0] + "字第" + serial(m[1]) + "號";
    yield {no, at: m.index!, length:m[0].length};
  }
}

export function afaQuery(raw: string) {
  const q = compact(raw).toUpperCase();
  const digits = q.match(/^(?:第)?([0-9〇○零一二三四五六七八九]{7,12}[A-Z]?)號?$/);
  if (digits && !/[○〇]{3,}/.test(q)) return serial(digits[1]);
  const ref = references(q).next().value;
  return ref && ref.length === q.length ? ref.no : q;
}

// 僅採用緊鄰文號的明確年月日。不同來源有歧異時保留各自的日期。
export function citationDate(prefix: string) {
  const m = compact(prefix).match(/(?:^|[^\d零〇一二三四五六七八九十百])(\d{2,4}|[零〇一二三四五六七八九十百]{2,5})年([\d一二三四五六七八九十]{1,2})月([\d一二三四五六七八九十廿]{1,3})日(?:以)?$/);
  if (!m) return undefined;
  const asNumber = (part: string) => /^[零〇一二三四五六七八九]+$/.test(part)
    ? Number([...part].map(ch => cnToInt(ch)).join(""))
    : cnToInt(part.replace("廿","二十"));
  const [y, mo, day] = m.slice(1).map(asNumber);
  if (!y || !mo || !day || mo > 12 || day > 31) return undefined;
  return rocToIso(y + "/" + mo + "/" + day) || undefined;
}

// Only merge identical documents. Keep each page link and prefer the dated page.
function addCitation(entry: Entry, source: InterpIdx, excerpt: string, date?: string) {
  const same = source.no && entry.citations.find(({source: r}) =>
    compact(r.no) === compact(source.no) && compact(r.s) === compact(source.s) &&
    (!r.d || !source.d || r.d === source.d) && compact(r.c || "") === compact(source.c || ""));
  if (!same) entry.citations.push({source, date, excerpt, lead: traceLead(source, entry.no), alternates: []});
  else if (source.d && !same.source.d) {
    same.alternates.push(same.source);
    same.source = source;
  } else same.alternates.push(source);
}

export function dateWarning(source: InterpIdx, date?: string) {
  return date && source.d && date > source.d
    ? "引文日期晚於來源頁標示的發文日（" + source.d + "），可能合併刊載，請分別核對原函。"
    : "";
}

export function afaEntries(rows: InterpIdx[], laws: LawIdx[] = []): Entry[] {
  const known = new Map<string, Entry[]>();
  const missing = new Map<string, Entry>();
  const records: Entry[] = [];
  for (const record of rows) {
    const no = compact(record.no || "");

    const group = record.agid === "afa" ? "agency" : no.includes("農授糧字") ? "delegated"
      : /農糧[一-龥]{0,3}字/.test(no) ? "prefix" : null;
    if (group) {
      const entry: Entry = { group, no: record.no, record, citations: [] };
      records.push(entry);
      for (const key of new Set([...references(no)].map(m => m.no))) {
        known.set(key, [...(known.get(key) || []), entry]);
      }
    } else {
      const text = compact(record.c || "");
      const i = text.indexOf("農糧署");
      if (i >= 0 || compact(record.s || "").includes("農糧署")) {
        const context = i < 0 ? undefined : (i > 24 ? "…" : "") +
          text.slice(Math.max(0, i - 24), i + 90) + (text.length > i + 90 ? "…" : "");
        records.push({ group: "mention", no: record.no, record, context, citations: [] });
      }
    }
  }
  for (const source of rows) {
    const body = compact([source.s, source.c].join("。"));
    const seen = new Set<string>();
    for (const { no, at: i, length } of references(body)) {
      const targets = known.get(no);
      if (seen.has(no) || targets?.some(t => t.record?.id === source.id)) continue;
      seen.add(no);
      const date = citationDate(body.slice(Math.max(0, i - 24), i));
      const end = i + length + 65;
      const excerpt = (i > 35 ? "…" : "") + body.slice(Math.max(0, i - 35), end) + (end < body.length ? "…" : "");
      if (targets) {
        for (const target of targets) addCitation(target, source, excerpt, date);
      } else {
        const entry: Entry = missing.get(no) ?? { group: "cited", no, citations: [] };
        addCitation(entry, source, excerpt, date);
        missing.set(no, entry);
      }
    }
  }
  // 修正令、格式修正函與函釋分列。沿革可能早於農糧署成立。
  for (const law of laws) {
    for (const [, context] of law.h || []) {
      const body = compact(context);
      if (/回[饋餽馈]金/.test(body)) continue;
      const numbers = new Set([...references(body)].map(m => m.no));
      for (const no of numbers) records.push({group: "history", no, law, context, citations: []});
    }
  }
  return [...missing.values(), ...records];
}

export function matches(entry: Entry, query: string) {
  const q = afaQuery(query);
  if (!q || compact(entry.no).toUpperCase().includes(q)) return true;
  if (entry.law) return compact(entry.law.n + entry.context).toUpperCase().includes(q);
  const r = entry.record;
  return Boolean(r && compact([r.s, r.c, r.ag].join(" ")).toUpperCase().includes(q)) || entry.citations.some(({ source, excerpt, lead }) =>
    compact([source.no, source.s, excerpt, lead].join(" ")).toUpperCase().replaceAll("台","臺").includes(q.replaceAll("台","臺")));
}

export function needsOriginal(e: Entry) {
  return e.group === "cited" || (e.group !== "mention" && !!e.record?.fl.includes("course_summary"));
}

export function requestList(entries: Entry[], base: string) {
  const link = (r: InterpIdx) => base + "#/interp/" + encodeURIComponent(r.id);
  return entries.filter(needsOriginal).map(e => {
    const sources = e.citations.map(({source, date, alternates, lead}) =>
      (date ? "引文所載日期　" + date + "　" : "") + "來源頁　" + source.no + "　" + link(source) +
      alternates.map(r => "\r\n同文另頁　" + link(r)).join("") +
      (lead ? "\r\n追查方向　" + lead : "") +
      (dateWarning(source, date) ? "\r\n" + dateWarning(source, date) : "") +
      (source.citation_pdf ? "\r\n引用公文 PDF（非原函）　" + source.citation_pdf : ""));
    if (e.record) {
      const course = e.record.courses?.join("、") || "講義名稱待查";
      sources.unshift("講義摘錄　" + course + "　" + link(e.record));
    }
    return ["□ " + e.no + (e.record?.d ? "　" + e.record.d : ""), ...sources].join("\r\n");
  }).join("\r\n\r\n");
}
