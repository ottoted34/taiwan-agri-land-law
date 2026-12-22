import type { InterpIdx } from "./types";

export const groups = {
  cited: "僅見引用",
  agency: "農糧署名下",
  delegated: "農授糧字",
  prefix: "其他農糧字頭",
};
type Entry = {
  group: keyof typeof groups;
  no: string;
  record?: InterpIdx;
  citations: { source: InterpIdx; excerpt: string }[];
};

const compact = (s: string) => s.normalize("NFKC").replace(/\s/g, "");
// Keep the prefix and leading zeros. A number alone cannot identify the issuer.
const pattern = /農(?:授糧|糧[一-龥]{0,3}?)字第?(\d{7,12})號?/g;
const canonical = (s: string) => s.replace(/字第?/, "字第").replace(/號?$/, "號");

export function afaEntries(rows: InterpIdx[]): Entry[] {
  const known = new Set<string>();
  const missing = new Map<string, Entry>();
  const records: Entry[] = [];
  for (const record of rows) {
    const no = compact(record.no || "");
    for (const m of no.matchAll(pattern)) known.add(canonical(m[0]));
    const group = record.agid === "afa" ? "agency" : no.includes("農授糧字") ? "delegated"
      : /農糧[一-龥]{0,3}字/.test(no) ? "prefix" : null;
    if (group) records.push({ group, no: record.no, record, citations: [] });
  }
  for (const source of rows) {
    const body = compact(source.c || "");
    const seen = new Set<string>();
    for (const match of body.matchAll(pattern)) {
      const no = canonical(match[0]);
      if (known.has(no) || seen.has(no)) continue;
      seen.add(no);
      const entry: Entry = missing.get(no) ?? { group: "cited", no, citations: [] };
      const i = match.index!;
      const end = i + match[0].length + 65;
      const excerpt = (i > 35 ? "…" : "") + body.slice(Math.max(0, i - 35), end) + (end < body.length ? "…" : "");
      entry.citations.push({ source, excerpt });
      missing.set(no, entry);
    }
  }
  return [...missing.values(), ...records];
}

export function matches(entry: Entry, query: string) {
  const q = compact(query);
  if (!q || compact(entry.no).includes(q)) return true;
  const r = entry.record;
  return r ? compact([r.s, r.c, r.ag].join(" ")).includes(q)
    : entry.citations.some(({ source, excerpt }) => compact([source.no, source.s, excerpt].join(" ")).includes(q));
}
