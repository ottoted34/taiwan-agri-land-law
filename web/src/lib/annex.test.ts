import { expect, it } from "vitest";
import source from "../../../config/facilities/annexes.json";
import { annexTitle, findAnnex, keyLines } from "./annex";
import { parseQuery, splitQuery } from "./search";
import type { AnnexData } from "./types";

const alias: Record<string, string[]> = { "1 農業資材室": ["資材室", "倉庫", "工寮"], "5 指禽舍": ["雞舍", "禽舍"], "1 一、農路": ["農路", "圍牆"] };
const data = { law: "M0020022", modified_date: "", annexes: [], notes: { 工寮: "附表未列" },
  items: source.annexes.flatMap(a => a.items.map((r, i) => ({ ...r, id: `${a.annex}-${i + 1}`, annex: a.annex,
    alias: Object.entries(alias).filter(([k]) => `${a.annex} ${r.name}`.startsWith(k)).flatMap(([, v]) => v) }))) } as AnnexData;

it("由面積提問直接找到附表原文", () => {
  for (const q of ["資材室面積上限", "資材室可以多大", "農業資材室"]) {
    const [top] = findAnnex(data, q);
    expect(annexTitle(top.item)).toBe("農業資材室");
    expect(top.lines.join("")).toContain("以二百平方公尺為限");
  }
  expect(findAnnex(data, "農機具室面積")[0].item.rule).toContain("二．五倍");
  expect(annexTitle(findAnnex(data, "農地蓋圍牆")[0].item)).toBe("其他農作產銷設施");
});
it("俗稱附提醒；長條文只摘相關項次且為原文", () => {
  expect(findAnnex(data, "果園蓋工寮")[0].note).toBe("附表未列");
  const coop = findAnnex(data, "雞舍")[0].item;
  expect(annexTitle(coop)).toBe("養禽設施");
  expect(keyLines(coop, "雞舍").join()).toContain("蛋雞、白色肉雞每百隻六至三十平方公尺");
  for (const line of keyLines(coop, "雞舍")) expect(coop.rule.split("\n")).toContain(line);
});
it("節錄保留所屬項次與子項，無法定位時不任意挑數字", () => {
  const water = data.items.find(i => i.category.startsWith("水產品初級加工"))!;
  const cold = keyLines(water, "冷藏庫").join("\n");
  expect(cold).toMatch(/^七、冷藏或冷凍庫/);
  expect(cold).toContain("六百六十平方公尺");
  expect(cold).not.toContain("八百平方公尺");
  expect(keyLines(water, "無此用語")).toEqual([]);
  expect(keyLines(findAnnex(data, "雞舍")[0].item, "雞舍")[0]).toBe("一、其最小至最大興建面積如下：");
  const packing = data.items.find(i => i.name.startsWith("集貨運銷"))!;
  expect(keyLines(packing, "冷藏庫")[0]).toContain("以九百九十平方公尺為限");
});
it("文號、條號與泛用詞不帶出附表", () => {
  for (const q of ["農企字第1080232427號", "第38條之1", "農業", "設施", "農舍可以賣嗎", ""]) expect(findAnnex(data, q)).toEqual([]);
});
it("連寫查詢拆成已知用語並告知未辨識的字", () => {
  const syn = [["圍牆", "圍籬"], ["溫室", "溫網室"], ["水泥", "混凝土"]], rel = { 賣: ["移轉"], 寵物: ["犬隻"], 水泥地: ["水泥"] };
  const split = (q: string) => splitQuery(parseQuery(q, syn, {}, {}, rel), syn, rel);
  expect(split("農地蓋圍牆")).toMatchObject({ ignored: [] });
  expect(split("農地蓋圍牆")!.pq.terms).toHaveLength(1);
  expect(split("溫室水泥地")!.pq.terms.map(t => t[0])).toEqual(["溫室", "水泥地"]);
  expect(split("寵物墓園")!.ignored).toEqual(["墓園"]);
  expect(split("量子電腦")).toBeNull();
  expect(split("農企字第1080232427號")).toBeNull();
  expect(parseQuery("農舍可以賣嗎", syn, {}, {}, rel).terms).toContainEqual(["移轉"]);
});
