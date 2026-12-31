import { memoryStore } from "./memory";
import { emptyOverlay, type OverlayCase } from "./overlay";

export const { get: overlayCase, set: setOverlayCase, use: useOverlayCase } = memoryStore(emptyOverlay);
/** 只選了坐標系不算有內容，不必提醒。 */
export const isOverlayBlank = (c: OverlayCase) => !c.shapes.length && !c.lines.length && !c.title.trim() && !c.note.trim();
