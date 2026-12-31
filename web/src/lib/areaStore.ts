import { emptyCase } from "./area";
import { memoryStore } from "./memory";

export const { get: areaCase, set: setAreaCase, use: useAreaCase, isBlank } = memoryStore(emptyCase);
