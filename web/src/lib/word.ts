import { strToU8, zipSync } from "fflate";
import { dt, roc } from "./text";

export type DocumentEntry = { title:string; lines:string[] };
const ns = "http://schemas.openxmlformats.org";
export const encode = (s:string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"")
  .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");

export function makeDocx(entries: DocumentEntry[]) {
  const p = (text:string, size=22) => '<w:p><w:r><w:rPr>'+(size>22?"<w:b/>":"")+
    '<w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+encode(text)+'</w:t></w:r></w:p>';
  const content = entries.flatMap((entry,i)=>[p(i ? i+"　"+entry.title : entry.title,i ? 28 : 36),
    ...entry.lines.flatMap(x=>x.split(/\r?\n/).map(v=>p(v)))]).join("");
  return zipSync({
    "[Content_Types].xml": strToU8('<Types xmlns="'+ns+'/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    "_rels/.rels": strToU8('<Relationships xmlns="'+ns+'/package/2006/relationships"><Relationship Id="rId1" Type="'+ns+'/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    "word/document.xml": strToU8('<w:document xmlns:w="'+ns+'/wordprocessingml/2006/main"><w:body>'+content+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>'),
  });
}

export function makeOdt(entries:DocumentEntry[]){
  const mime="application/vnd.oasis.opendocument.text";
  const body=entries.map(entry=>'<text:h text:outline-level="1">'+encode(entry.title)+'</text:h>'+
    entry.lines.flatMap(line=>line.split(/\r?\n/)).map(line=>'<text:p>'+encode(line)+'</text:p>').join("")).join("");
  return zipSync({
    mimetype:[strToU8(mime),{level:0}],
    "content.xml":strToU8('<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2"><office:body><office:text>'+body+'</office:text></office:body></office:document-content>'),
    "META-INF/manifest.xml":strToU8('<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="'+mime+'" manifest:version="1.2"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>'),
  });
}

export const formats={docx:"Word",odt:"ODT",print:"列印／PDF"};
export type Format=keyof typeof formats;
export function exportFile(entries: DocumentEntry[], format:Format, version:string, name="農地案件參考資料") {
  const today=dt(new Date().toISOString()).split(" ")[0];
  const pages=[{title:name,lines:["查詢日 "+today+"　資料版本 "+(/^\d{4}-/.test(version)?roc(version):version),
    "非官方參考資料。請核對原函、適用時點、修法及後續解釋。摘錄與引文須另查原文。"]},...entries];
  if(format==="print"){
    const sheet=document.createElement("div");
    sheet.id="print-sheet";
    for(const page of pages){
      const title=document.createElement("h2");
      title.textContent=page.title;
      const text=document.createElement("div");
      text.textContent=page.lines.join("\n");
      sheet.append(title,text);
    }
    document.body.append(sheet);
    try {window.print();} finally {sheet.remove();}
    return;
  }
  const bytes=format==="docx"?makeDocx(pages):makeOdt(pages);
  const type=format==="docx"?"application/vnd.openxmlformats-officedocument.wordprocessingml.document":"application/vnd.oasis.opendocument.text";
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type}));
  link.download=name+"."+format;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
}
