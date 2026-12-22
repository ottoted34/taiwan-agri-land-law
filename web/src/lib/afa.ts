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
  citations: { source: InterpIdx; excerpt: string }[];
};

const compact = (s: string) => s.normalize("NFKC").replace(/\s/g, "");
// Keep the prefix and leading zeros. A number alone cannot identify the issuer.
const pattern = /農(?:授糧|糧[一-龥]{0,3}?)字第?(\d{7,12}[A-Za-z]?)(?![\dA-Za-z])號?/g;
const canonical = (s: string) => s.toUpperCase().replace(/字第?/, "字第").replace(/號?$/, "號");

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
      for (const key of new Set([...no.matchAll(pattern)].map(m => canonical(m[0])))) {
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
    for (const match of body.matchAll(pattern)) {
      const no = canonical(match[0]);
      const targets = known.get(no);
      if (seen.has(no) || targets?.some(t => t.record?.id === source.id)) continue;
      seen.add(no);
      const i = match.index!;
      const end = i + match[0].length + 65;
      const excerpt = (i > 35 ? "…" : "") + body.slice(Math.max(0, i - 35), end) + (end < body.length ? "…" : "");
      if (targets) {
        for (const target of targets) target.citations.push({ source, excerpt });
      } else {
        const entry: Entry = missing.get(no) ?? { group: "cited", no, citations: [] };
        entry.citations.push({ source, excerpt });
        missing.set(no, entry);
      }
    }
  }
  // 修正令、格式修正函與函釋分列。沿革可能早於農糧署成立。
  for (const law of laws) {
    for (const [, context] of law.h || []) {
      const body = compact(context);
      if (/回[饋餽馈]金/.test(body)) continue;
      const numbers = new Set([...body.matchAll(pattern)].map(m => canonical(m[0])));
      for (const no of numbers) records.push({group: "history", no, law, context, citations: []});
    }
  }
  return [...missing.values(), ...records];
}

export function matches(entry: Entry, query: string) {
  const q = compact(query).toUpperCase();
  if (!q || compact(entry.no).toUpperCase().includes(q)) return true;
  if (entry.law) return compact(entry.law.n + entry.context).toUpperCase().includes(q);
  const r = entry.record;
  return Boolean(r && compact([r.s, r.c, r.ag].join(" ")).toUpperCase().includes(q)) || entry.citations.some(({ source, excerpt }) => compact([source.no, source.s, excerpt].join(" ")).toUpperCase().includes(q));
}

export function needsOriginal(e: Entry) {
  return e.group === "cited" || (e.group !== "mention" && !!e.record?.fl.includes("course_summary"));
}

export function requestList(entries: Entry[], base: string) {
  const link = (r: InterpIdx) => base + "#/interp/" + encodeURIComponent(r.id);
  return entries.filter(needsOriginal).map(e => {
    const sources = e.citations.map(({source}) => "引用公文　" + source.no + "　" + link(source));
    if (e.record) {
      const course = e.record.courses?.join("、") || "講義名稱待查";
      sources.unshift("講義摘錄　" + course + "　" + link(e.record));
    }
    return ["□ " + e.no + (e.record?.d ? "　" + e.record.d : ""), ...sources].join("\r\n");
  }).join("\r\n\r\n");
}
