import { expect, it } from "vitest";
import { matchFaq } from "./faq";
import type { FaqItem } from "./types";

const items = ["農舍可以賣嗎？", "容許使用同意書過期怎麼辦？", "農用證明可以用多久？"].map((q, i) => ({ id: String(i), q } as FaqItem));
it("問句對應常見問題，短關鍵字、文號與條號不帶出", () => {
  expect(matchFaq(items, "農舍可以賣嗎")[0].id).toBe("0");
  expect(matchFaq(items, "容許過期怎麼辦")[0].id).toBe("1");
  for (const q of ["農舍", "農用證明", "農企字第1080232427號", "農業發展條例第18條", "溫室水泥地鋪設"]) expect(matchFaq(items, q)).toEqual([]);
});
