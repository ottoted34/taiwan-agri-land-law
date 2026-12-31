import { strToU8, zipSync } from "fflate";
import { openCase, packCase } from "./caseFile";
import { cnDate } from "./gov";
import { encode } from "./word";

export type Photo = { id: string; data: string; width: number; height: number; taken: string; lat: string; lon: string; accuracy: string; heading: string; note: string };
export type Survey = { title: string; date: string; place: string; people: string; note: string; photos: Photo[] };
export const MAX_PHOTOS = 60;
export const HEADINGS = ["北", "東北", "東", "東南", "南", "西南", "西", "西北"];
export const compass = (deg: number) => HEADINGS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
export const emptySurvey = (): Survey => ({ title: "", date: "", place: "", people: "", note: "", photos: [] });
export const nextPhoto = (rows: Photo[]) => "h" + (Math.max(0, ...rows.map(p => Number(p.id.slice(1)) || 0)) + 1);
/** 編號依排列順序產生，移動後自動更新。 */
export function renumber(rows: Photo[], id: string, step: number) {
  const i = rows.findIndex(p => p.id === id), j = i + step, next = [...rows];
  if (i < 0 || j < 0 || j >= rows.length) return rows;
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
export const placeOf = (p: Photo) => p.lat && p.lon ? `${p.lat}, ${p.lon}（WGS84${p.accuracy ? `，誤差約 ${p.accuracy} 公尺` : ""}）` : "未記錄位置";

export function surveyDocx(c: Survey) {
  const ns = "http://schemas.openxmlformats.org";
  const p = (text: string, size = 22, keep = false) => `<w:p><w:pPr>${keep ? "<w:keepNext/>" : ""}</w:pPr>` + text.split("\n").map((line, i) => `<w:r><w:rPr>${size > 24 ? "<w:b/>" : ""}<w:sz w:val="${size}"/></w:rPr>${i ? "<w:br/>" : ""}<w:t xml:space="preserve">${encode(line)}</w:t></w:r>`).join("") + "</w:p>";
  const media: Record<string, Uint8Array> = {};
  const body = c.photos.map((x, i) => {
    const n = i + 1, scale = Math.min(5_400_000 / x.width, 3_600_000 / x.height), [cx, cy] = [Math.round(x.width * scale), Math.round(x.height * scale)];
    media[`word/media/${n}.jpeg`] = Uint8Array.from(atob(x.data.split(",")[1]), ch => ch.charCodeAt(0));
    return p(`照片 ${n}`, 26, true) + `<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="照片 ${n}"/><a:graphic><a:graphicData uri="${ns}/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${n}.jpeg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="p${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
      + p(`時間　${x.taken || "未記錄"}　　拍攝方向　${x.heading || "未記錄"}\n位置　${placeOf(x)}\n說明　${x.note || "　"}`);
  }).join("");
  const head = p("現勘照片紀錄", 36) + p(`案件　${c.title || "　"}\n日期　${cnDate(c.date) || "　"}　　地點　${c.place || "　"}\n出席人員　${c.people || "　"}\n備註　${c.note || "　"}`);
  return zipSync({
    "[Content_Types].xml": strToU8(`<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
    "_rels/.rels": strToU8(`<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`),
    "word/_rels/document.xml.rels": strToU8(`<Relationships xmlns="${ns}/package/2006/relationships">${c.photos.map((_, i) => `<Relationship Id="p${i + 1}" Type="${ns}/officeDocument/2006/relationships/image" Target="media/${i + 1}.jpeg"/>`).join("")}</Relationships>`),
    "word/document.xml": strToU8(`<w:document xmlns:w="${ns}/wordprocessingml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships" xmlns:wp="${ns}/drawingml/2006/wordprocessingDrawing" xmlns:a="${ns}/drawingml/2006/main" xmlns:pic="${ns}/drawingml/2006/picture"><w:body>${head}${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`),
    ...media,
  });
}

const FILE = { format: "agri-survey", version: 1, maxRows: MAX_PHOTOS, maxText: 3_000_000,
  model: { ...emptySurvey(), photos: [{ id: "", data: "", width: 0, height: 0, taken: "", lat: "", lon: "", accuracy: "", heading: "", note: "" }] } as Survey };
export const exportSurvey = (c: Survey) => packCase(c, FILE);
export function importSurvey(text: string) {
  const c = openCase(text, FILE);
  if (c.photos.some(p => !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(p.data) || !(p.width > 0) || !(p.height > 0) || !/^h\d{1,9}$/.test(p.id)) || new Set(c.photos.map(p => p.id)).size !== c.photos.length) throw new Error("照片內容不符");
  return c;
}
