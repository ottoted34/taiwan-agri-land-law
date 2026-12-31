import { useSyncExternalStore } from "react";
import { emptyCase } from "./area";
import { setAreaCase } from "./areaStore";
import { roc } from "./text";
import type { InterpIdx, InterpRow } from "./types";

export const sourceNames = {
  official: "官方發布", published: "官方系統轉載", excerpt: "部分摘錄",
  number: "僅見文號與主旨", unknown: "來源待核",
};
export const sourceName = (r: Pick<InterpRow, "kind" | "fl">) => sourceNames[r.kind || (r.fl.includes("course_summary") ? "excerpt" : "unknown")];

export function citation(r: InterpIdx) {
  const date = r.d ? roc(r.d, true).replace("/", "年").replace("/", "月")+"日" : "【日期待核】";
  const caution = r.fl.includes("course_summary") ? "【課程摘錄，請查原函】" :
    r.v !== "no_known_cessation" || !r.c || r.fl.includes("source_missing") ? "【引用前請查核原文與效力】" : "";
  return caution + (r.ag && !r.ag.includes("推定") ? r.ag : "【機關待核】") + date + (r.no || "【字號待核】") + (r.cat === "解釋令" ? "令" : r.cat === "解釋函" ? "函" : "");
}

export const recent = <T extends Pick<InterpRow, "seen" | "kind">>(rows: T[]) => rows.filter(r => r.seen && r.kind !== "excerpt")
  .sort((a,b) => b.seen!.localeCompare(a.seen!));

export type Shelf = { saved: Record<string,string>; history: string[]; selected: string[]; paused: boolean; county?:string };
const key = "agri-library-v1";
const empty: Shelf = {saved:{}, history:[], selected:[], paused:false};
function read(): Shelf {
  try {
    const s = JSON.parse(localStorage.getItem(key) || "null");
    if (s && s.saved && typeof s.saved==="object" && Object.values(s.saved).every(x=>typeof x==="string")
        && Array.isArray(s.history) && Array.isArray(s.selected)) return s;
  } catch { /* storage unavailable */ }
  return empty;
}
const mode="agri-shared-tab";
let shared=false;
try { shared=sessionStorage.getItem(mode)==="1"; } catch { /* tab only */ }
function restore(){
  const value=read();
  try { return {...value,county:value.county??localStorage.getItem("assist-county")??""}; }
  catch { return value; }
}
let state:Shelf = shared ? {...empty,paused:true} : restore();
let temporary = false;
const listeners = new Set<()=>void>();
function subscribe(fn:()=>void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
if (typeof window !== "undefined") window.addEventListener("storage", e => {
  if (!shared && (e.key===key || e.key===null || e.key==="assist-county")) {
    state = restore();
    listeners.forEach(fn=>fn());
  }
});
export function useShelf() {
  const current = useSyncExternalStore(subscribe, () => state);
  return {...current, shared, temporary:shared||temporary};
}
export function updateShelf(patch: Partial<Shelf>) {
  state = {...state, ...patch};
  if (!shared) try { localStorage.setItem(key,JSON.stringify(state)); temporary=false; }
  catch { temporary=true; }
  listeners.forEach(fn=>fn());
}
export function save(id:string, folder?:string) {
  const saved = {...state.saved};
  if (folder) saved[id]=folder.trim() || "未分類";
  else delete saved[id];
  updateShelf({saved});
}
export function visit(id:string) {
  if (!shared && !state.paused && state.history[0] !== id) updateShelf({history:[id,...state.history.filter(x=>x!==id)].slice(0,50)});
}
export function select(id:string) {
  updateShelf({selected: state.selected.includes(id) ? state.selected.filter(x=>x!==id) : [...state.selected,id]});
}
export function articleId(law:string, key:string) { return law+"#"+key; }

export function setShared(active:boolean){
  if (!active) setAreaCase(emptyCase());
  shared=active;
  state=active ? {...empty,paused:true} : {...restore()};
  listeners.forEach(fn=>fn());
  try { sessionStorage.setItem(mode,active?"1":"0"); return true; }
  catch { return false; }
}
export function clearApp(){
  setAreaCase(emptyCase());
  state={...empty,paused:shared};
  listeners.forEach(fn=>fn());
  try { localStorage.removeItem("assist-county"); localStorage.removeItem(key); return true; }
  catch { return false; }
}
