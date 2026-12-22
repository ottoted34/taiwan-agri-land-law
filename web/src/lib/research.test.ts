import { estimates, questionWords } from "./research";
import { it, expect } from "vitest";
import { contains, facilities, remedies } from "./research";
import type { InterpIdx } from "./types";

const row = (id:string,c:string,s="函復疑義") => ({id,no:"農訴字第1060701871號",c,s} as InterpIdx);

it("同院連引案號分列，同一文號引用同案只算一次",()=>{
  const cases = remedies([
    row("a","最高行政法院91年判字第2018號、107年判字第266號判決。最高行政法院107年度判字第266號"),
    row("b","最高行政法院 107 年度判字第 266 號"),
    row("c","臺北高等行政法院107年度判字第266號"),
    row("d","臺北高等行政法院102年9月4日判決"),
  ]);
  expect(cases.map(x=>x.refs.length)).toEqual([1,2,1]);
  expect(cases[1].title).toBe("最高行政法院107年度判字第266號");
});
it("區分寄送函與決定書文號",()=>{
  const items = remedies([row("a","依據答辯資料","檢送訴願決定書"),row("b","105年9月20日府訴二字第10509129300號訴願決定書")]);
  expect(items[0].kind).toBe("決定書寄送函");
  expect(items[1].title).toBe("府訴二字第10509129300號");
});
it("地名、全形文號和複合條件",()=>{
  expect(contains("臺中市農糧字第123號","台中市 １２３")).toBe(true);
  expect(contains("臺中市農糧字第123號","台中市 456")).toBe(false);
  expect(facilities.length).toBe(10);
  for (const f of facilities) expect(f.match.test(f.name), f.name).toBe(true);
});

it("只在辨認出設施提問時分組比對",()=>{
  expect(questionWords("農業資材室可以設廁所嗎？")[1]).toContain("衛生設備");
  expect(questionWords("第12條是否適用？")).toEqual([]);
  expect(questionWords("農路")).toEqual([]);
});
it("試算保留負差額，空值不推估",()=>{
  expect(estimates({area:"2000",space:"45",density:"300",yieldKg:"20",peak:"100",days:"3",capacity:"200"}))
    .toEqual({share:2.25,trees:60,annual:1200,stock:300,difference:-100});
  expect(estimates({area:"0",space:"-2"}).share).toBeUndefined();
});
