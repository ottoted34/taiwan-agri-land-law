import { emptyDisaster } from "./disaster";
import { memoryStore } from "./memory";
import { emptyPermit } from "./permit";
import { emptySurvey } from "./survey";
import { CENSUS } from "./census";
import { PLAN } from "./cropplan";
import { LEASE } from "./lease";
import { emptyList } from "./listcase";
import { emptyWork, WORKS, type WorkCase, type WorkId } from "./worksheets";

export const permitStore = memoryStore(emptyPermit);
export const disasterStore = memoryStore(emptyDisaster);
export const leaseStore = memoryStore(() => emptyList(LEASE));
export const planStore = memoryStore(() => emptyList(PLAN));
export const censusStore = memoryStore(() => emptyList(CENSUS));
export const listStores = [leaseStore, planStore, censusStore];
export const surveyStore = memoryStore(emptySurvey);
export const workStores = Object.fromEntries((Object.keys(WORKS) as WorkId[]).map(id => [id, memoryStore<WorkCase>(() => emptyWork(id))])) as Record<WorkId, ReturnType<typeof memoryStore<WorkCase>>>;
