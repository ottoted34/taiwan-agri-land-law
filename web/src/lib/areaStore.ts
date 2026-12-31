import { useEffect, useSyncExternalStore } from "react";
import { emptyCase, type AreaCase } from "./area";

// 只放在記憶體。站內換頁時保留，重新整理或關閉分頁即消失。
let state = emptyCase();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const areaCase = () => state;
export function setAreaCase(next: AreaCase) { state = next; listeners.forEach(fn => fn()); }
export const useAreaCase = () => useSyncExternalStore(subscribe, areaCase);
export const isBlank = (c: AreaCase) => JSON.stringify(c) === JSON.stringify(emptyCase());

/** 案件在站內換頁時仍保留，因此離開提醒須掛在整個網站，不能只掛在工具頁。 */
export function useUnsavedWarning() {
  const blank = isBlank(useAreaCase());
  useEffect(() => {
    if (blank) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [blank]);
}
