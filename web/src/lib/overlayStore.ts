import { memoryStore } from "./memory";
import { emptyOverlay } from "./overlay";

export const { get: overlayCase, set: setOverlayCase, use: useOverlayCase, isBlank: isOverlayBlank } = memoryStore(emptyOverlay);
