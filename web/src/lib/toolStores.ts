import { emptyDisaster } from "./disaster";
import { memoryStore } from "./memory";
import { emptyPermit } from "./permit";
import { emptySurvey } from "./survey";
import { emptyWork, WORKS, type WorkCase, type WorkId } from "./worksheets";

export const permitStore = memoryStore(emptyPermit);
export const disasterStore = memoryStore(emptyDisaster);
export const surveyStore = memoryStore(emptySurvey);
export const workStores = Object.fromEntries((Object.keys(WORKS) as WorkId[]).map(id => [id, memoryStore<WorkCase>(() => emptyWork(id))])) as Record<WorkId, ReturnType<typeof memoryStore<WorkCase>>>;
