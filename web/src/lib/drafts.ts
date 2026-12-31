import { useEffect } from "react";
import { emptyCase } from "./area";
import { isBlank, setAreaCase, useAreaCase } from "./areaStore";
import { emptyOverlay } from "./overlay";
import { isOverlayBlank, setOverlayCase, useOverlayCase } from "./overlayStore";

export function clearDrafts() { setAreaCase(emptyCase()); setOverlayCase(emptyOverlay()); }

/** 案件在站內換頁時仍保留，因此離開提醒須掛在整個網站，不能只掛在工具頁。 */
export function useUnsavedWarning() {
  const area = useAreaCase(), overlay = useOverlayCase();
  const blank = isBlank(area) && isOverlayBlank(overlay);
  useEffect(() => {
    if (blank) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [blank]);
}
