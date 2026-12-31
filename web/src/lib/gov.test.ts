import { expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { checkCaseDates, cnDate, letterDocx, no, stop, withSource } from "./gov";

it("公文日期、項次與句尾", () => {
  expect(cnDate("2026-12-01")).toBe("115年12月1日"); expect(cnDate("")).toBe(""); expect(cnDate("115.12.1")).toBe("115.12.1");
  expect([1, 10, 11, 20, 23].map(no)).toEqual(["（一）", "（十）", "（十一）", "（二十）", "（二十三）"]);
  expect(stop("請補附清單")).toBe("請補附清單。"); expect(stop("請補附清單。 ")).toBe("請補附清單。"); expect(stop("【待填】")).toBe("【待填】。");
  expect(withSource("請補清單。", "計畫第2頁")).toBe("請補清單（見計畫第2頁）。"); expect(withSource("請補清單", "")).toBe("請補清單。");
});
it("Word 只有公文內容，標楷體並依層級縮排", () => {
  const xml = strFromU8(unzipSync(letterDocx("主旨：測試<案>。\n說明：\n一、依據。\n（一）補件。"))["word/document.xml"]);
  expect(xml).toContain("標楷體"); expect(xml).toContain("測試&lt;案&gt;");
  expect(xml).not.toMatch(/查詢日|資料建置|非官方/);
  const indents = [...xml.matchAll(/w:left="(\d+)" w:hanging="(\d+)"/g)].map(m => [+m[1], +m[2]]);
  expect(indents).toHaveLength(4); expect(indents[3][0]).toBeGreaterThan(indents[2][0]);
});
it("日期前後矛盾與未來日期會提醒", () => {
  expect(checkCaseDates("2026-12-01", "2026-11-30", "2026-12-31")).toEqual(["現勘日期早於收件日期，請核對。"]);
  expect(checkCaseDates("2027-01-05", "", "2026-12-31")).toEqual(["收件日期晚於今天，請核對。"]);
  expect(checkCaseDates("2026-12-01", "2027-01-05", "2026-12-31")).toEqual([]);
  expect(checkCaseDates("0026-12-01", "", "2026-12-31")).toEqual(["收件日期的年份不合理，請核對。"]);
});
