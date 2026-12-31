import { expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { compass, emptySurvey, exportSurvey, importSurvey, renumber, surveyDocx, type Photo } from "./survey";

const jpeg = "data:image/jpeg;base64,/9j/2Q==";
const photo = (id: string, o: Partial<Photo> = {}): Photo => ({ id, data: jpeg, width: 400, height: 300, taken: "2026-10-05 09:30", lat: "", lon: "", accuracy: "", heading: "", note: "", ...o });

it("方位角轉為八方位", () => { expect([0, 44, 90, 200, 359].map(compass)).toEqual(["北", "東北", "東", "南", "北"]); });
it("照片附件含編號、時間、位置、方位及圖檔", () => {
  const zip = unzipSync(surveyDocx({ ...emptySurvey(), title: "虛構<案>", photos: [photo("h1", { note: "東側&界線", lat: "24.1", lon: "120.6", accuracy: "8", heading: "東" }), photo("h2")] }));
  const xml = strFromU8(zip["word/document.xml"]);
  for (const s of ["照片 1", "照片 2", "東側&amp;界線", "虛構&lt;案&gt;", "24.1, 120.6", "誤差約 8 公尺", "拍攝方向　東", "未記錄位置"]) expect(xml).toContain(s);
  expect(Object.keys(zip).filter(k => k.startsWith("word/media/"))).toEqual(["word/media/1.jpeg", "word/media/2.jpeg"]);
  expect(strFromU8(zip["word/_rels/document.xml.rels"])).toContain("media/2.jpeg");
});
it("排序後編號跟著更新", () => { expect(renumber([photo("h1"), photo("h2"), photo("h3")], "h3", -1).map(p => p.id)).toEqual(["h1", "h3", "h2"]); });
it("匯出再匯入一致，非圖片內容拒絕", () => {
  const c = { ...emptySurvey(), photos: [photo("h1")] };
  expect(importSurvey(exportSurvey(c))).toEqual(c);
  expect(() => importSurvey(exportSurvey({ ...c, photos: [photo("h1", { data: "data:text/html;base64,AA==" })] }))).toThrow("照片");
});
