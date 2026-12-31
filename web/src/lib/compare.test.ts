import { expect, it } from "vitest";
import old from "../../../data/laws/versions/M0020022/rmis-h211.json";
import { compareArticles, plainText } from "./compare";
import { dt, norm } from "./text";

const a = (key: string, text: string) => ({ key, text });
it("注音ㄧ誤植為一、空白與換行差異不算修正，實質增刪仍列出", () => {
  const rows = compareArticles([a("1", "千分之ㄧ。\n二、有"), a("2", "甲及乙"), a("3", "刪")], [a("1", "千分之一。二、有"), a("2", "甲、乙"), a("4", "增")]);
  expect(rows.map(r => [r.k, r.kind])).toEqual([["1", "same"], ["2", "changed"], ["3", "removed"], ["4", "added"]]);
  expect(plainText("之ㄧ者")).toBe("之一者"); expect(norm("百分之ㄧ")).toBe("百分之一");
});
it("條號依數字排序，含之一", () => { expect(compareArticles([a("10", "x"), a("2", "x"), a("2-1", "x")], []).map(r => r.k)).toEqual(["2", "2-1", "10"]); });
it("實際舊版資料中的ㄧ不再造成假修正", () => {
  const v = (old as { articles: { key: string; text: string }[] }).articles, fixed = v.map(x => ({ ...x, text: x.text.replace(/ㄧ/g, "一") }));
  expect(compareArticles(v, fixed).every(r => r.kind === "same")).toBe(true);
});
it("時間以民國顯示", () => { expect(dt("2026-12-31T08:33:00+08:00")).toBe("115/12/31 08:33"); expect(dt(null)).toBe("—"); });
