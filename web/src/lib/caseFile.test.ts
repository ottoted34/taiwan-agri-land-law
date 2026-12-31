import { expect, it } from "vitest";
import { openCase, packCase } from "./caseFile";

const model = { title: "", ok: false, n: 0, kind: "a", rows: [{ id: "", tags: [""] }] };
const file = { format: "t", version: 1, model, checks: { kind: ["a", "b"] } };
const value = { title: "x", ok: true, n: 2, kind: "b", rows: [{ id: "r1", tags: ["q"] }, { id: "r2", tags: [] }] };

it("匯出再匯入一致", () => { expect(openCase(packCase(value, file), file)).toEqual(value); });
it("格式、版本、欄位、型別、選項不符時指出位置", () => {
  const bad = (f: (d: any) => void) => { const d = JSON.parse(packCase(value, file)); f(d); return () => openCase(JSON.stringify(d), file); };
  expect(() => openCase("{", file)).toThrow("JSON");
  expect(bad(d => { d.format = "z"; })).toThrow("格式");
  expect(bad(d => { d.version = 2; })).toThrow("版本");
  expect(bad(d => { d.case.rows[1].id = 3; })).toThrow("rows 第 2 筆的 id");
  expect(bad(d => { delete d.case.title; })).toThrow("title");
  expect(bad(d => { d.case.more = 1; })).toThrow("more");
  expect(bad(d => { d.case.kind = "c"; })).toThrow("kind");
  expect(bad(d => { d.case.rows = {}; })).toThrow("rows");
});
