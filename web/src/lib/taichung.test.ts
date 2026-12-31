import { expect, it } from "vitest";
import annexes from "../../../config/facilities/annexes.json";
import rule from "../../../data/laws/TXG-GL000357.json";
import height from "../../../data/laws/TXG-GL000353.json";
import audit from "../../../data/laws/TXG-GL000354.json";
import grading from "../../../data/laws/TXG-GL000356.json";
import { authority, HEIGHTS, heightNotes, LOCAL_LAWS, PROOFS, trainingNote } from "./taichung";
import { drafts, emptyPermit, loadPermit, savePermit, type PermitCase } from "./permit";

const all = [rule, height, audit, grading] as { id: string; modified_date: string; articles: { key: string; text: string }[] }[];
const make = (p: Partial<PermitCase>): PermitCase => ({ ...emptyPermit(), county: "臺中市", annexItem: "1-13", applied: "45", special: "no", ...p });

it("引用的臺中市規定版本、點次與關鍵文字和收錄原文相同", () => {
  for (const [id, date] of Object.entries(LOCAL_LAWS)) expect(all.find(l => l.id === id)!.modified_date, id).toBe(date);
  for (const [id, key, proof] of PROOFS) expect(all.find(l => l.id === id)!.articles.find(a => a.key === key)!.text.replace(/\s/g, ""), id + key).toContain(proof);
});
it("高度表的細目都存在，數字合理", () => {
  const ids = new Set(annexes.annexes.flatMap((a, n) => a.items.map((_, i) => `${n + 1}-${i + 1}`)));
  for (const [id, rows] of Object.entries(HEIGHTS)) { expect(ids.has(id), id).toBe(true); for (const r of rows) expect([3.5, 5, 6, 7, 9]).toContain(r.max); }
});
it("330 平方公尺以下授權公所核定，超過送市府", () => {
  expect(authority(make({}))!.who).toBe("office");
  expect(authority(make({ applied: "330" }))!.who).toBe("office");
  expect(authority(make({ applied: "330.01" }))!.who).toBe("city");
});
it("菇類、加工室及保護區等不論面積送市府", () => {
  expect(authority(make({ annexItem: "1-5" }))!.who).toBe("city");
  expect(authority(make({ annexItem: "1-12" }))!.who).toBe("city");
  expect(authority(make({ special: "yes" }))!.who).toBe("city");
});
it("資料不足時不替承辦決定", () => {
  expect(authority(make({ special: "" }))!.who).toBe("");
  expect(authority(make({ applied: "" }))!.who).toBe("");
  expect(authority(make({ annexItem: "" }))!.who).toBe("");
  expect(authority(make({ county: "其他" }))).toBeNull();
});
it("變更設計合計 400 平方公尺以下由公所核定，另有但書情形者待確認", () => {
  expect(authority(make({ kind: "change", existing: "0", applied: "400" }))!.who).toBe("office");
  expect(authority(make({ kind: "change", existing: "0", applied: "400.5" }))!.who).toBe("city");
  expect(authority(make({ kind: "change", existing: "0", applied: "200", special: "yes" }))!.who).toBe("");
});
it("水產依第 13 點，林業與畜牧不在授權範圍", () => {
  expect(authority(make({ annexItem: "4-3" }))).toMatchObject({ who: "office", cite: "第13點第1款第1目" });
  expect(authority(make({ annexItem: "5-1" }))!.who).toBe("city");
  expect(authority(make({ annexItem: "2-2" }))!.who).toBe("city");
});
it("高度超過標準時逐列提醒", () => {
  expect(heightNotes(make({ height: "3.5" })).over).toEqual([]);
  expect(heightNotes(make({ height: "4" })).over).toEqual(["農業資材室 3.5 公尺"]);
  expect(heightNotes(make({ annexItem: "1-10", height: "5.5" })).over).toEqual(["冷藏（凍）庫及儲存場所 5 公尺"]);
  expect(heightNotes(make({ annexItem: "1-22" })).rows).toEqual([]);
});
it("訓練證明只對生產設施提示", () => { expect(trainingNote("1-1")).toContain("一百零八小時"); expect(trainingNote("1-2")).toContain("免附"); expect(trainingNote("1-13")).toBe(""); });
it("公文帶入臺中市要點，送市府案件不產生公所准駁理由", () => {
  const m = make({ applied: "500" }), d = drafts({ ...m, entries: m.entries.map(e => e.id === "doc-1" ? { ...e, verdict: "fix" as const, action: "補身分證影本" } : e) });
  expect(d.correction).toContain("「臺中市申請農業用地作農業設施容許使用審查要點」");
  expect(d.memo).toContain("送臺中市政府核定"); expect(d.decision).toMatch(/^尚不產生.*市府/); expect(d.forward).toMatch(/^尚不產生/);
  const c = make({ applied: "500", place: "測試段 1 地號", facility: "農業資材室", received: "2026-12-01" });
  const done = drafts({ ...c, entries: c.entries.map(e => ({ ...e, verdict: "ok" as const })) });
  expect(done.forward).toContain("主旨：檢送"); expect(done.forward).toContain("書面審查表");
  expect(drafts(make({ county: "其他" })).forward).toBe("");
  expect(drafts(make({ county: "其他" })).correction).toMatch(/^尚不產生補正通知/);
});
it("舊版案件檔可以開啟", () => {
  const old = JSON.parse(savePermit(make({}))); old.version = 2; for (const k of ["county", "special", "kind"]) delete old.case[k];
  expect(loadPermit(JSON.stringify(old))).toMatchObject({ county: "", special: "", kind: "" });
});
