import { it, expect } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { citation, recent } from "./library";
import { makeDocx } from "./word";
import { disputes } from "./review";
import type { InterpIdx } from "./types";

it("爭點皆可獨立連結，有查核條文及檢索詞",()=>{
  expect(new Set(disputes.map(p=>p.url)).size).toBe(disputes.length);
  expect(disputes.length).toBeGreaterThanOrEqual(80);
  expect(disputes.every(p=>Object.keys(p.issue.refs).length && p.words.length)).toBeTruthy();
});
it("課程引用保留警示，不補造機關與日期",()=>{
  const text=citation({fl:["course_summary"], no:"農字第12345678號"} as InterpIdx);
  expect(text).toContain("課程摘錄");
  expect(text).toContain("機關待核");
  expect(text).toContain("日期待核");
});
it("首次收錄與發文日期分開排序",()=>{
  const rows=[{d:"2023-02-01",seen:"2024-01-01"},{d:"2001-01-01",seen:"2025-01-01"}] as InterpIdx[];
  expect(recent(rows)[0]).toBe(rows[1]);
  expect(rows[0].d).toBe("2023-02-01");
});
it("Word 檔以純文字存入，保留段落並跳脫 XML 字元",()=>{
  const files = unzipSync(makeDocx([{title:"申請<附件>",lines:["A&B\n第二行"]}]));
  const xml=strFromU8(files["word/document.xml"]);
  expect(xml).toContain("申請&lt;附件&gt;");
  expect(xml).toContain("A&amp;B");
  expect(xml).toContain("第二行");
  expect(files["_rels/.rels"]).toBeTruthy();
});
