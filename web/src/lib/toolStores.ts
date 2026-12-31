import { emptyDisaster } from "./disaster";
import { memoryStore } from "./memory";
import { emptyPermit } from "./permit";
import { emptySurvey } from "./survey";

export const permitStore = memoryStore(emptyPermit);
export const disasterStore = memoryStore(emptyDisaster);
export const surveyStore = memoryStore(emptySurvey);
