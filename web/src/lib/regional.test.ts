import { expect, it } from "vitest";
import { regionalSheet } from "./regional";
import type { County } from "./types";

const c:County={name:"測試縣",checked:false,laws:0,law_system:"https://law.example.gov.tw/",
  scan:{status:"unavailable",checked:"2026-12-27",run:"1"}};

it("連線失敗仍提供查核入口，不能視為當地無規定",()=>{
  const lines=regionalSheet(c,[]).lines.join("\n");
  expect(lines).toContain(c.law_system);
  expect(lines).toContain("暫時無法讀取");
  expect(lines).toContain("請從官方法規入口");
});

it("重複網址只列一次並保留異動提示",()=>{
  const entry={name:"測試要點",url:c.law_system+"law",date:"2025-01-01",docno:"測試函"};
  const lines=regionalSheet({...c,directory:[entry],previews:[{...entry,id:"a",run:"1",
    comparison:"changed",captured:"2026-12-26",articles:[],attachments:[]}]},[]).lines;
  expect(lines.filter(s=>s===entry.url)).toHaveLength(1);
  expect(lines.join(" ")).toContain("待核正文");
  expect(lines.join(" ")).toContain("有異動");
});
