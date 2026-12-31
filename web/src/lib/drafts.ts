import { useEffect } from "react";
import { emptyCase } from "./area";
import { isBlank, setAreaCase, useAreaCase } from "./areaStore";
import { emptyOverlay } from "./overlay";
import { disasterStore, listStores, permitStore, surveyStore, workStores } from "./toolStores";
import { isOverlayBlank, setOverlayCase, useOverlayCase } from "./overlayStore";

export function clearDrafts() { setAreaCase(emptyCase()); setOverlayCase(emptyOverlay()); permitStore.clear(); disasterStore.clear(); surveyStore.clear(); listStores.forEach(s => s.clear()); Object.values(workStores).forEach(s => s.clear()); }

/** 案件在站內換頁時仍保留，因此離開提醒須掛在整個網站，不能只掛在工具頁。 */
export function useUnsavedWarning() {
  const area = useAreaCase(), overlay = useOverlayCase(), permit = permitStore.use(), disaster = disasterStore.use(), survey = surveyStore.use();
  // 工作單種類固定，呼叫順序不變。
  const works = Object.values(workStores).map(s => s.isBlank(s.use())).every(Boolean);
  const lists = listStores.map(s => s.isBlank(s.use())).every(Boolean);
  const blank = isBlank(area) && isOverlayBlank(overlay) && permitStore.isBlank(permit) && disasterStore.isBlank(disaster) && surveyStore.isBlank(survey) && works && lists;
  useEffect(() => {
    if (blank) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [blank]);
}
