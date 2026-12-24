import { expect, it } from "vitest";
import { getFocus, issues, relatedLetters } from "./review";
import type { InterpIdx } from "./types";

const row = (s: string, options: Partial<InterpIdx> = {}): InterpIdx => ({
  id: s, s, no: "農企字第1111111111號", c: "", ag: "農業部", agid: "moa",
  d: null, cat: "", tp: [], v: "no_known_cessation", fl: [], h: false,
  rel: [["M0020022", null, "official"]], ...options,
});

it("專區有唯一且可分享的疑義代碼", () => {
  for (const issue of [...issues.land, ...issues.permit]) expect(getFocus(issue.id)?.issue).toBe(issue);
  expect(getFocus("unknown")).toBeUndefined();
});

it("完工檢查排除單純建照、課程摘錄、停用函及無關展延，保留同號異旨", () => {
  const direct = row("農業設施完工檢查疑義");
  const body = row("設施疑義", {c: "申請展延"});
  const rows = [body, direct, row("免申請建築執照"), row("完工", {fl:["course_summary"]}),
    row("展延",{v:"ceased"}), row("稅務展延",{rel:[]}), {...direct, id:"duplicate"}];
  const issue = getFocus("completion")!.issue;
  expect(relatedLetters(rows, "permit", issue)).toEqual([direct, body]);
  expect(relatedLetters(rows, "permit", issue, "農業部 申請展延")).toEqual([body]);
});

it("設施變更與土地變更分流", () => {
  const rows = [row("農業用地變更使用"), row("農業設施申請變更容許使用")];
  expect(relatedLetters(rows, "permit", getFocus("change")!.issue)).toEqual([rows[1]]);
});

it("共有土地疑義限於農用認定脈絡", () => {
  const rows = [row("共有土地的分管"), row("共有土地農用證明", {rel:[]})];
  expect(relatedLetters(rows, "land", getFocus("shared")!.issue)).toEqual([rows[1]]);
});
