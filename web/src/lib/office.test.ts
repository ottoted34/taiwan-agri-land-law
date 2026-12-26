import { expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { makeOdt } from "./word";
import { facilityArea } from "./research";
import { evidence,sheets } from "./forms";
import { issues } from "./review";
import { hasPrivateData,publicSource } from "./privacy";
import { citation } from "./library";
import type { InterpIdx } from "./types";

it("拒絕識別資訊、非官方及含憑證的連結，允許正式字號",()=>{
  for(const value of ["申請人：王小明","測試段123-2地號","A123456789","０９１２３４５６７８"])expect(hasPrivateData(value)).toBe(true);
  expect(hasPrivateData("農企字第0912345678號")).toBe(false);
  for(const url of ["https://a.gov.tw.evil.com","http://a.gov.tw","https://a.gov.tw/?token=x","https://a.gov.tw/?name=%ZZ"])expect(publicSource(url)).toBe(false);
  expect(publicSource("https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=M0020022")).toBe(true);
});
it("不補寫未確認機關或文種",()=>{
  const t=citation({ag:"某局（推定）",no:"農字第111號",fl:[]} as unknown as InterpIdx);
  expect(t).toContain("機關待核");expect(t.endsWith("號")).toBe(true);
});
it("工作紙與查核提醒對應所有主題",()=>{
  const ids=Object.values(issues).flat().map(i=>i.id);
  expect(ids.every(k=>!!evidence[k])).toBe(true);
  expect(sheets.every(s=>ids.includes(s[3]))).toBe(true);
});
it("試算合併面積，只接受非負定點數及正分母",()=>{
  expect(facilityArea("10000","0.1","0.2")).toEqual({total:.3,ratio:.003,hectares:1,exceeds:false});
  for(const v of ["-1","1e6","","0.00001"])expect(facilityArea("10",v,"1")).toBeUndefined();
  expect(facilityArea("0","1","1")).toBeUndefined();
  expect(facilityArea("1","1","1")?.exceeds).toBe(true);
});
it("ODT 封裝保留純文字和中文",()=>{
  const bytes=makeOdt([{title:"審查",lines:["A&B<附件>"]}]);
  const zip=unzipSync(bytes);
  expect(Object.keys(zip)[0]).toBe("mimetype");
  expect(strFromU8(zip["content.xml"])).toContain("A&amp;B&lt;附件&gt;");
  expect(zip["META-INF/manifest.xml"]).toBeTruthy();
});
