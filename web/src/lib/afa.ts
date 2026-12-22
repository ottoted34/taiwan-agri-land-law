import type { InterpIdx } from "./types";

export const groups = {
  mention: "其他公文提及農糧署",
  cited: "僅見引用",
  agency: "農糧署名下",
  delegated: "農授糧字",
  prefix: "其他農糧字頭",
};
type Entry = {
  group: keyof typeof groups;
  no: string;
  record?: InterpIdx;
  context?: string;
  citations: { source: InterpIdx; excerpt: string }[];
};

const compact = (s: string) => s.normalize("NFKC").replace(/\s/g, "");
// Keep the prefix and leading zeros. A number alone cannot identify the issuer.
const pattern = /農(?:授糧|糧[一-龥]{0,3}?)字第?(\d{7,12})(?!\d)號?/g;
const canonical = (s: string) => s.replace(/字第?/, "字第").replace(/號?$/, "號");

export function afaEntries(rows: InterpIdx[]): Entry[] {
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
    const body = compact(source.c || "");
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
  return [...missing.values(), ...records];
}

export function matches(entry: Entry, query: string) {
  const q = compact(query);
  if (!q || compact(entry.no).includes(q)) return true;
  const r = entry.record;
  return Boolean(r && compact([r.s, r.c, r.ag].join(" ")).includes(q)) || entry.citations.some(({ source, excerpt }) => compact([source.no, source.s, excerpt].join(" ")).includes(q));
}
