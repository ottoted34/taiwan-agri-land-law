import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { encode } from "./word";

const letters = (n: number): string => (n >= 26 ? letters(Math.floor(n / 26) - 1) : "") + String.fromCharCode(65 + (n % 26));
const ns = "http://schemas.openxmlformats.org";
/** 全部以文字儲存格寫出，保留地號前導零，也不會被當成公式執行。 */
export function writeXlsx(rows: string[][], sheet = "工作表1") {
  const body = rows.map((r, i) => `<row r="${i + 1}">${r.map((v, j) => `<c r="${letters(j)}${i + 1}" t="inlineStr" s="1"><is><t xml:space="preserve">${encode(v)}</t></is></c>`).join("")}</row>`).join("");
  const width = rows[0]?.length || 1;
  return zipSync({
    "[Content_Types].xml": strToU8(`<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`),
    "_rels/.rels": strToU8(`<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${ns}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets><sheet name="${encode(sheet)}" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/styles.xml": strToU8(`<styleSheet xmlns="${ns}/spreadsheetml/2006/main"><fonts count="1"><font><sz val="12"/><name val="新細明體"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf numFmtId="49" applyNumberFormat="1"/></cellXfs></styleSheet>`),
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet xmlns="${ns}/spreadsheetml/2006/main"><cols><col min="1" max="${width}" width="14" style="1" customWidth="1"/></cols><sheetData>${body}</sheetData></worksheet>`),
  });
}

/** 讀第一個工作表的顯示值。日期儲存格為序號時轉成年月日。 */
export function readXlsx(bytes: Uint8Array): string[][] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: f => {
      if (!/^xl\/(?:sharedStrings|styles|workbook|worksheets\/[^/]+|_rels\/workbook\.xml)\.(?:xml|rels)$/.test(f.name)) return false;
      if (f.originalSize > 60_000_000) throw new Error("size");
      return true;
    } });
  } catch { throw new Error("無法讀取 Excel，請確認為 .xlsx，且沒有密碼保護"); }
  const xml = (name: string) => files[name] && new DOMParser().parseFromString(strFromU8(files[name]), "application/xml");
  const tags = (el: Element | Document, t: string) => Array.from(el.getElementsByTagNameNS("*", t));
  const book = xml("xl/workbook.xml"), rels = xml("xl/_rels/workbook.xml.rels");
  const rid = book && tags(book, "sheet")[0]?.getAttributeNS(ns + "/officeDocument/2006/relationships", "id");
  const target = rels && tags(rels, "Relationship").find(r => r.getAttribute("Id") === rid)?.getAttribute("Target");
  const sheet = target && xml(target.startsWith("/") ? target.slice(1) : "xl/" + target);
  if (!book || !sheet) throw new Error("Excel 檔案缺少工作表");
  const text = (el: Element) => tags(el, "t").filter(t => t.parentElement?.localName !== "rPh").map(t => t.textContent || "").join("");
  const strings = xml("xl/sharedStrings.xml"), shared = strings ? tags(strings, "si").map(text) : [];
  const styles = xml("xl/styles.xml");
  const custom = new Set(styles ? tags(styles, "numFmt").filter(n => /[ymde]/i.test((n.getAttribute("formatCode") || "").replace(/"[^"]*"|\[[^\]]*\]/g, ""))).map(n => n.getAttribute("numFmtId")) : []);
  const xfs = styles ? tags(tags(styles, "cellXfs")[0] || styles, "xf").map(x => { const id = x.getAttribute("numFmtId") || "0"; return custom.has(id) || (Number(id) >= 14 && Number(id) <= 17) || (Number(id) >= 27 && Number(id) <= 36) || (Number(id) >= 50 && Number(id) <= 58); }) : [];
  const base = tags(book, "workbookPr")[0]?.getAttribute("date1904") === "1" ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  return tags(sheet, "row").map(row => {
    const out: string[] = [];
    tags(row, "c").forEach((c, i) => {
      const ref = /^[A-Z]+/.exec(c.getAttribute("r") || "")?.[0];
      const col = ref ? [...ref].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : i;
      if (col > 200) return;
      const type = c.getAttribute("t"), v = tags(c, "v")[0]?.textContent || "";
      let value = type === "s" ? shared[Number(v)] || "" : type === "inlineStr" ? text(c) : v;
      if ((!type || type === "n") && v && xfs[Number(c.getAttribute("s") || 0)]) value = new Date(base + Number(v) * 86400000).toISOString().slice(0, 10);
      while (out.length < col) out.push("");
      out[col] = value.trim();
    });
    return out;
  }).filter(r => r.some(Boolean));
}
