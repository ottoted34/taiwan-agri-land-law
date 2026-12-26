import { strToU8, zipSync } from "fflate";

export type DocumentEntry = { title:string; lines:string[] };
const ns = "http://schemas.openxmlformats.org";
const encode = (s:string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"")
  .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");

export function makeDocx(entries: DocumentEntry[]) {
  const p = (text:string, size=22) => '<w:p><w:r><w:rPr>'+(size>22?"<w:b/>":"")+
    '<w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+encode(text)+'</w:t></w:r></w:p>';
  const content = [p("農地案件參考資料",36),
    p("非官方整理。適用前請核對法規版本、原函及後續變更。課程摘錄和引文不得視為原函。"),
    ...entries.flatMap((entry,i)=>[p((i+1)+"　"+entry.title,28), ...entry.lines.flatMap(x=>x.split(/\r?\n/).map(v=>p(v)))])].join("");
  return zipSync({
    "[Content_Types].xml": strToU8('<Types xmlns="'+ns+'/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    "_rels/.rels": strToU8('<Relationships xmlns="'+ns+'/package/2006/relationships"><Relationship Id="rId1" Type="'+ns+'/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    "word/document.xml": strToU8('<w:document xmlns:w="'+ns+'/wordprocessingml/2006/main"><w:body>'+content+'<w:sectPr/></w:body></w:document>'),
  });
}
export function downloadWord(entries: DocumentEntry[]) {
  const blob = new Blob([new Uint8Array(makeDocx(entries))], {type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "農地案件參考資料.docx";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
}
