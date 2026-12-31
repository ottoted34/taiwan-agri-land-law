import { strToU8, zipSync } from "fflate";
import { encode } from "./word";

/** 公文用民國年月日。格式不明時保留原文。 */
export function cnDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[1]) - 1911}年${Number(m[2])}月${Number(m[3])}日` : iso;
}
const D = "零一二三四五六七八九";
export const no = (n: number) => `（${n < 10 ? D[n] : (n < 20 ? "" : D[Math.floor(n / 10)]) + "十" + (n % 10 ? D[n % 10] : "")}）`;
export const stop = (s: string) => { const t = s.trim(); return /[。！？]$/.test(t) ? t : t.replace(/[，、；,;.]$/, "") + "。"; };

/** 證據出處放在句號之前。 */
export const withSource = (s: string, source: string) => source.trim() ? stop(stop(s).replace(/[。！？]$/, "") + `（見${source.trim().replace(/[。．.]$/, "")}）`) : stop(s);

export function checkCaseDates(received: string, visited: string, today: string) {
  const out: string[] = [], odd = (d: string) => !!d && (d < "1950" || d > "2100");
  if (odd(received)) out.push("收件日期的年份不合理，請核對。"); else if (received && received > today) out.push("收件日期晚於今天，請核對。");
  if (odd(visited)) out.push("現勘日期的年份不合理，請核對。"); else if (received && visited && !odd(received) && visited < received) out.push("現勘日期早於收件日期，請核對。");
  return out;
}

/** 公文草稿專用 Word。只放公文內容，不加網站說明，依主旨、一、（一）的層級縮排。 */
export function letterDocx(text: string) {
  const ns = "http://schemas.openxmlformats.org", ch = 320;
  const level = (line: string): [number, number] => /^(?:主旨|說明|擬辦)：/.test(line) ? [3 * ch, 3 * ch] : /^[一二三四五六七八九十]+、/.test(line) ? [3 * ch, 2 * ch] : /^（[一二三四五六七八九十]+）/.test(line) ? [6 * ch, 3 * ch] : /^\s/.test(line) ? [7 * ch, 0] : [0, 0];
  const body = text.split("\n").map(line => { const [left, hang] = level(line); return `<w:p><w:pPr><w:spacing w:line="500" w:lineRule="exact"/><w:ind w:left="${left}" w:hanging="${hang}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="標楷體" w:hAnsi="標楷體" w:eastAsia="標楷體"/><w:sz w:val="32"/></w:rPr><w:t xml:space="preserve">${encode(line.trim())}</w:t></w:r></w:p>`; }).join("");
  return zipSync({
    "[Content_Types].xml": strToU8(`<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
    "_rels/.rels": strToU8(`<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`),
    "word/document.xml": strToU8(`<w:document xmlns:w="${ns}/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="851" w:footer="851" w:gutter="0"/></w:sectPr></w:body></w:document>`),
  });
}
