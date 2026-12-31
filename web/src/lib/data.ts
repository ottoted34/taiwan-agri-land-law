import type { AnnexData, Faq, UpdateRow, InterpDetail, InterpIdx, InterpRow, LawDetail, LawIdx, LawVersion, Manifest, TechIdx } from "./types";

declare global {
  interface Window { agriOffline?: Record<string,unknown> }
}
export const website="https://ottoted34.github.io/taiwan-agri-land-law/";
const cache = new Map<string, Promise<unknown>>();
export const base = "./data/";

export function load<T>(path: string): Promise<T> {
  if (window.agriOffline) {
    const key=decodeURIComponent(path);
    return Object.hasOwnProperty.call(window.agriOffline,key)
      ? Promise.resolve(window.agriOffline[key] as T)
      : Promise.reject(new Error("離線資料包未收錄此文件"));
  }
  if (!cache.has(path)) {
    const p = fetch(base + path, { cache: "no-cache" }).then((r) => {
      if (!r.ok) throw new Error(`無法載入資料（${r.status}）：${path}`);
      return r.json();
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return cache.get(path) as Promise<T>;
}

export const getManifest = () => load<Manifest>("manifest.json");
export const getLaws = () => load<LawIdx[]>("search-laws.json");
export const getInterps = () => load<InterpIdx[]>("search-interps.json");
/** 輕量清單約為完整索引的五分之一。離線包只附完整索引，欄位相容。 */
export const getInterpList = () => window.agriOffline ? getInterps() as Promise<InterpRow[]> : load<InterpRow[]>("list-interps.json");
export const getUpdates = () => load<{ since: string; rows: UpdateRow[] }>("updates.json");
export const getFaq = () => load<Faq>("faq.json");
export const getAnnexes = () => load<AnnexData>("annexes.json");
export const getTech = () => load<TechIdx[]>("search-tech.json");
async function lawId(id: string) {
  if (!id.startsWith("RMIS-")) return id;
  return (await getManifest()).law_redirects?.[id] ?? id;
}
export const getLaw = async (id: string) => load<LawDetail>(`laws/${encodeURIComponent(await lawId(id))}.json`);
export const getInterp = (id: string) => load<InterpDetail>(`interps/${encodeURIComponent(id)}.json`);
export const getVersion = async (law: string, v: string) => load<LawVersion>(`versions/${encodeURIComponent(await lawId(law))}/${encodeURIComponent(v)}.json`);
export const getSources = () => load<SourcesData>("sources.json");

export interface SourcesData {
  registry: { last_reviewed: string; sources: Record<string, unknown>[] };
  audit: Record<string, { reachable: boolean | null; robots_allowed?: boolean | null; http_status?: number; error?: string; checked_at: string }>;
  audit_checked_at?: string;
  agencies: { id: string; name: string; short?: string; level: string; priority: number; official_site: string | null; relevance?: string; note?: string }[];
  historical: { reorg_date: string; mappings: { historical: string; aliases?: string[]; successor: string; note?: string }[] };
  per_agency: Record<string, { laws: number; interps: number; tech: number }>;
  catalog: { discovered_at: string; datasets: { unit_id: string; title: string; organ: string; agency_id: string }[] } | null;
  local_candidates?: Record<string, { checked_at: string; candidates: { law_system_id: string; name: string; url: string }[] }> | null;
}
