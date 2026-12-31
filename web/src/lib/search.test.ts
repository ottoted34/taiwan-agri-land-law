import { afaEntries, afaQuery, matches, requestList, citationDate } from "./afa";
import { describe, expect, it } from "vitest";
import { groupListings, highlight, parseQuery, prepInterps, prepLaws, prepTech, searchArticles, searchInterps, searchTech, splitQuery, relaxQuery } from "./search";
import type { InterpIdx, LawIdx } from "./types";
import { articleKey, roc, rocToIso } from "./text";

const syn = [["資材室", "農業資材室", "資材倉庫"]];
const names = { M0020022: "申請農業用地作農業設施容許使用審查辦法", M0020001: "農業發展條例" };
const it1: InterpIdx = { id: "a", no: "農保規字第1150230515號", d: "2026-07-28", ag: "農業部農村發展及水土保持署", agid: "ardswc", h: false, cat: "解釋函",
  s: "有關申請農業資材室容許使用疑義案", c: "依審查辦法附表一規定…", tp: ["material_room"], v: "no_known_cessation", rel: [["M0020022", "3", "extracted"]], fl: [] };
const it2: InterpIdx = { ...it1, id: "b", no: "農企字第1010731383號", d: "2012-08-30", ag: "行政院農業委員會", agid: "moa", h: true, s: "菇類栽培場起造人變更", c: "依原核定之計畫內容使用", tp: [], rel: [["M0020022", null, "official"]] };
const law: LawIdx = { id: "M0020001", n: "農業發展條例", lv: "法律", st: "current", md: "2016-11-30", tp: [], core: true, src: "moj",
  a: [["8-1", "第 8-1 條", null, "農業用地上申請以竹木、稻草、塑膠布或其他材料搭建無固定基礎之臨時性與農業生產有關之設施…"], ["3", "第 3 條", null, "本條例用詞，定義如下：…十二、農業使用…"]] };

describe("query parsing", () => {
  it("recognises 發文字號", () => {
    const q = parseQuery("農保規字第 1150230515 號", syn, names);
    expect(q.docno).toBe("農保規字第1150230515號");
    const hits = searchInterps(prepInterps([it1, it2]), q);
    expect(hits.map((h) => h.r.id)).toEqual(["a"]);
  });
  it("recognises law + article", () => {
    const q = parseQuery("農業發展條例第八條之一", syn, names);
    expect(q.lawHint).toBe("M0020001");
    expect(q.article).toBe("8-1");
    const hits = searchArticles(prepLaws([law]), q);
    expect(hits.map((h) => h.a.key)).toEqual(["8-1"]);
  });
  it("expands synonyms: 資材室 finds 農業資材室", () => {
    const hits = searchInterps(prepInterps([it1, it2]), parseQuery("資材室", syn, names));
    expect(hits.map((h) => h.r.id)).toEqual(["a"]);
  });
  it("ROC and AD dates", () => {
    expect(rocToIso("115/7/28")).toBe("2026-07-28");
    expect(rocToIso("2026-07-28")).toBe("2026-07-28");
    expect(searchInterps(prepInterps([it1, it2]), parseQuery("115/7/28", syn, names)).length).toBe(1);
    expect(roc("2026-07-28")).toBe("115/07/28");
  });
  it("matches full-width Gregorian dates alongside keywords and preserves document numbers", () => {
    const q = parseQuery("資材室 ２０２６年７月２８日", syn, names);
    expect(q.date).toBe("2026-07-28");
    const other = { ...it1, id: "other", d: "2026-07-27" };
    expect(searchInterps(prepInterps([it1, other]), q).map(h => h.r.id)).toEqual(["a"]);
    expect(rocToIso("2024年2月29日")).toBe("2024-02-29");
    expect(rocToIso("2025年2月29日")).toBeNull();
    expect(parseQuery("20260728", syn, names).docno).toBe("20260728");
  });
  it("AND semantics across terms", () => {
    expect(searchInterps(prepInterps([it1, it2]), parseQuery("菇類 起造人", syn, names)).map((h) => h.r.id)).toEqual(["b"]);
    expect(searchInterps(prepInterps([it1, it2]), parseQuery("菇類 資材室", syn, names)).length).toBe(0);
  });
  it("filters historical agency letters", () => {
    expect(searchInterps(prepInterps([it1, it2]), parseQuery("", syn, names), { historical: "only" }).map((h) => h.r.id)).toEqual(["b"]);
  });
  it("sub-article queries do not match the parent article", () => {
    const x: InterpIdx = { ...it2, id: "c", c: "依審查辦法第29條規定", rel: [["M0020022", null, "official"]] };
    const y: InterpIdx = { ...it2, id: "d", c: "依審查辦法第29條之1規定", rel: [["M0020022", null, "official"]] };
    const q = parseQuery("申請農業用地作農業設施容許使用審查辦法第29-1條", syn, names);
    expect(searchInterps(prepInterps([x, y]), q).map((h) => h.r.id)).toEqual(["d"]);
  });
  it("date queries do not return every technical record", () => {
    const t = { id: "t", t: "芒果健康管理技術", se: "技術專刊", is: "", ag: "tndais", au: "", d: "2025-11", u: null, tp: [] };
    expect(searchTech(prepTech([t]), parseQuery("115/7/28", syn, names)).length).toBe(0);
    expect(searchTech(prepTech([t]), parseQuery("114/11/3", syn, names)).length).toBe(1);
  });
  it("article keys", () => {
    expect(articleKey("第 8-1 條")).toBe("8-1");
    expect(articleKey("第一百零五條")).toBe("105");
  });
  it("highlights", () => {
    const parts = highlight("申請農業資材室容許使用", parseQuery("資材室", syn, names).terms);
    expect(parts.some(([t, m]) => m && t.includes("資材室"))).toBe(true);
  });
});


describe("農糧引文追查", () => {
  const a = { ...it1, c: "農糧企字第 ０９３１０１８２７５ 號函，農糧企字第0931018275號函" };
  const b = { ...it2, c: "溫室開口參見農糧企字0931018275號" };
  it("合併同文號並保留各引用來源", () => {
    const entries = afaEntries([a, b]);
    expect(entries).toHaveLength(1);
    expect(entries[0].citations.map(c => c.source.id)).toEqual(["a", "b"]);
    expect(matches(entries[0], "溫室")).toBe(true);
    expect(matches(entries[0], "0931018275")).toBe(true);
  });
  it("已收錄文號排除於僅見引用，保留不同字頭", () => {
    const other = { ...it2, no: "農授糧字第0931018275號" };
    expect(afaEntries([a, other]).map(e => e.group)).toEqual(["cited", "delegated"]);
    const original = { ...it1, agid: "afa", no: "農糧企字第0931018275號" };
    expect(afaEntries([a, other, original]).map(e => e.group)).toEqual(["delegated", "agency"]);
    expect(afaEntries([{ ...original, agid: "moa" }])[0].group).toBe("prefix");
  });
});

it("保留他機關提及的脈絡及已收錄函的反向引用", () => {
  const a = { ...it1, c: "依農糧 署表示，消毒室宜設於一樓。農糧企字第0931018275號函" };
  const b = { ...it2, agid: "afa", no: "農糧企字第0931018275號" };
  const entries = afaEntries([a, b]);
  expect(entries.map(e => e.group)).toEqual(["mention", "agency"]);
  expect(entries[0].context).toContain("消毒室");
  expect(entries[1].citations[0].source.id).toBe(a.id);
  expect(matches(entries[1], "消毒室")).toBe(true);
});

it("同號不同來源均顯示引用，不把同號文件當成外部引用", () => {
  const no = "農授糧字第1070225404號";
  const rows = afaEntries([{ ...it1, no, c: no }, { ...it2, no }, { ...it1, id: "c", c: no }]);
  expect(rows.map(e => e.citations.map(c => c.source.id))).toEqual([["c"], ["c"]]);
});

it("沿革保留英文尾碼，分開列出主旨引文，排除回饋金", () => {
  const law = {id:"law", n:"農場登記規則", h:[["","農糧字第 1020348Ａ 號令修正發布"],["","回饋金農糧字第1234567號"]]} as LawIdx;
  const items = afaEntries([{...it1,s:"參照農糧字第1020348號",c:""}],[law]);
  expect(items.map(e=>[e.group,e.no])).toEqual([["cited","農糧字第1020348號"],["history","農糧字第1020348A號"]]);
  expect(matches(items[1],"1020348a")).toBe(true);
  expect(matches(items[1],"農場")).toBe(true);
});

it("待查清單提供來源，排除已有正式資料的文號", () => {
  const original = { ...it1, agid:"afa", no:"農糧企字第0931018275號", c:"農糧字第1020348A號" };
  const course = { ...it2, agid:"afa", no:"農糧企字第1101000001號", fl:["course_summary"], courses:["講義甲"] };
  const list = requestList(afaEntries([original, course]), "https://example.org/");
  expect(list).toContain("□ 農糧字第1020348A號");
  expect(list).toContain("講義甲　https://example.org/#/interp/b");
  expect(list).not.toContain("□ " + original.no);
});

it("引文日期只採緊鄰文號的明確年月日", () => {
  expect(citationDate("行政院農業委員會農糧署九十三年九月廿二日")).toBe("2004-09-22");
  expect(citationDate("前於１０７年６月２６日以")).toBe("2018-06-26");
  expect(citationDate("同年貴會3月11日")).toBeUndefined();
  expect(citationDate("115年2月29日")).toBeUndefined();
  expect(citationDate("109年8月1日來函轉述")).toBeUndefined();
  const items = afaEntries([{...it1,c:"本會農糧署104年2月13日農糧企字第1041001706號函"}]);
  expect(requestList(items,"https://example.org/")).toContain("2015-02-13");
});

it("中文文號可用數字查詢，合併同文另頁仍保留日期疑點與連結", () => {
  const raw = "農糧企字第○九三一○○六八四○號";
  const no = "農糧企字第0931006840號";
  const first = {...it1, d:null, c:"（九十三年四月十四日" + raw + "函）"};
  const dated = {...first, id:"b", d:"2002-04-09"};
  const entries = afaEntries([first, dated]);
  expect(afaQuery(raw)).toBe(no);
  expect(afaQuery("第０９３１００６８４０號")).toBe("0931006840");
  expect(afaQuery("〇九三一零零六八四〇")).toBe("0931006840");
  expect(entries.map(e => e.no)).toEqual([no]);
  expect(entries[0].citations).toHaveLength(1);
  expect(entries[0].citations[0].excerpt).toContain(raw);
  expect(matches(entries[0], "０９３１００６８４０")).toBe(true);
  const list = requestList(entries, "/");
  for (const text of ["2004-04-14", "2002-04-09", "可能合併刊載", "#/interp/a", "#/interp/b"]) {
    expect(list).toContain(text);
  }
  expect(afaEntries([dated, {...dated, id:"c", d:"2005-04-09"}])[0].citations).toHaveLength(2);
  expect(afaEntries([{...it1, c:"農糧企字第○九三一○○○○○○號"}])).toHaveLength(0);
});

it("縣市追查方向以來源、文號和原文共同核對", () => {
  const doc = {...it1, no:"農授糧字第1050216567號", c:"中市農地字第1050008049號、中市農地字第1050015184號，農糧企字第1041037705號函釋（如附件）"};
  const items = afaEntries([doc]).filter(e=>e.group==="cited");
  expect(matches(items[0], "台中市")).toBe(true);
  expect(requestList(items,"/")).toContain("米食加工函釋");
  const changed = afaEntries([{...doc,c:doc.c.replace("如附件","略")}]);
  expect(changed.some(e => matches(e,"臺中市"))).toBe(false);
});

describe("準確度優化：台/臺正規化、多群組同義詞、法規簡稱與效力排序", () => {
  it("台/臺正規化與反白顯示", () => {
    const tInterp: InterpIdx = { ...it1, id: "tc", s: "臺中市農地填土疑義", c: "臺灣農地" };
    const hits = searchInterps(prepInterps([tInterp]), parseQuery("台中市", syn, names));
    expect(hits.map((h) => h.r.id)).toEqual(["tc"]);
    const hl = highlight("臺中市農地填土疑義", parseQuery("台中市", syn, names).terms);
    expect(hl.some(([t, m]) => m && t === "臺中市")).toBe(true);
  });

  it("跨群組同義詞完整合併展開", () => {
    const multiSyn = [["溫室", "溫網室", "設施栽培"], ["網室", "溫網室", "防蟲網室"]];
    const q = parseQuery("溫網室", multiSyn, names);
    expect(q.terms[0]).toEqual(expect.arrayContaining(["溫室", "網室", "防蟲網室", "設施栽培"]));
  });

  it("辨識法規簡稱搭配條號", () => {
    const q = parseQuery("農發條例第8條之1", syn, names, { 農發條例: "M0020001" });
    expect(q.lawHint).toBe("M0020001");
    expect(q.article).toBe("8-1");
  });

  it("現行官方函釋排序高於已停止適用與課程摘錄", () => {
    const active: InterpIdx = { ...it1, id: "active", v: "no_known_cessation", fl: [] };
    const ceased: InterpIdx = { ...it1, id: "ceased", v: "ceased", fl: [] };
    const course: InterpIdx = { ...it1, id: "course", v: "no_known_cessation", fl: ["course_summary"] };
    const hits = searchInterps(prepInterps([ceased, course, active]), parseQuery("資材室", syn, names))
      .sort((a, b) => b.score - a.score);
    expect(hits.map((h) => h.r.id)).toEqual(["active", "course", "ceased"]);
  });
});

it("只列法規名稱的函釋也按完整條號比對", () => {
  const docs = ["第29條", "第二十九條之一", "第29條之10"].map((c,i) =>
    ({...it2, id:String(i), c, rel:[["M0020022",null,"official"]]} as InterpIdx));
  for (const [key,index] of [["29","0"],["29-1","1"],["29-10","2"]]) {
    const q = parseQuery("舊審查辦法第"+key+"條", syn, names, {舊審查辦法:"M0020022"});
    expect(searchInterps(prepInterps(docs), q).map(h=>h.r.id)).toEqual([index]);
  }
});

it("指定字號查詢保留原始比對得分", () => {
  const docs = [it1, {...it1,v:"ceased",fl:["course_summary"]}];
  const hits = searchInterps(prepInterps(docs),parseQuery(it1.no,syn,names));
  expect(hits.map(x=>x.score)).toEqual([1001,1001]);
});

it("白話問題需命中違規事實，不能只含部分面積", () => {
  const q = parseQuery("農地只有一小塊違規",syn,names);
  const corpus = prepInterps([{...it1,s:"部分面積已移轉"},{...it2,s:"共有地部分面積違規"}]);
  expect(searchInterps(corpus,q).map(x=>x.r.id)).toEqual(["b"]);
});
it("區分主旨、說明與文號，並可按內文反查文號", () => {
  const corpus=prepInterps([it1,{...it2,c:it1.no+"提及資材室"}]);
  const q=parseQuery("資材室",syn,names);
  expect(searchInterps(corpus,q,{field:"subject"}).map(h=>h.r.id)).toEqual(["a"]);
  expect(searchInterps(corpus,q,{field:"body"}).map(h=>h.r.id)).toEqual(["b"]);
  expect(searchInterps(corpus,q,{field:"number"})).toHaveLength(0);
  expect(searchInterps(corpus,parseQuery(it1.no,syn,names),{field:"body"})[0].r.id).toBe("b");
});

it("同文另頁保留來源，標題相同但字號、日期、內容或效力不同則分列",()=>{
  const hits=[it1,{...it1,id:"copy"},{...it1,no:"別號"},{...it1,d:null},{...it1,c:"別文"},{...it1,v:"ceased"}];
  const grouped=groupListings(hits.map(r=>({r,score:1})));
  expect(grouped).toHaveLength(5);
  expect(grouped[0].other[0].id).toBe("copy");
});

it("「農地」等到處都有的字不擋結果，其餘字仍要符合", () => {
  const q = splitQuery(parseQuery("農地 鐵皮屋", [], {}, {}, { 鐵皮屋: ["違章建築"] }), [])!;
  expect(q.ignored).toEqual(["農地"]);
  expect(q.pq.terms).toEqual([["鐵皮屋", "違章建築"]]);
  expect(splitQuery(parseQuery("農地", [], {}), [])).toBeNull();
});

it("阿拉伯數字與單位也比對條文的國字寫法", () => {
  expect(parseQuery("330平方公尺", [], {}).terms[0]).toEqual(["330平方公尺", "三百三十平方公尺"]);
  expect(parseQuery("45㎡", [], {}).terms[0]).toContain("四十五平方公尺");
});
it("多個詞湊不到同一筆時，保留查得到且較具體的詞並說明", () => {
  const count = (q: { terms: string[][] }) => { const k = q.terms.map(t => t[0]).join("+"); return ({ 資材室: 70, 水稻: 40, "資材室+面積": 5, 面積: 400 } as Record<string, number>)[k] || 0; };
  const known = (w: string) => w === "資材室";
  expect(relaxQuery(parseQuery("水稻 資材室", [], {}), count, known)).toMatchObject({ kept: ["資材室"], dropped: ["水稻"], options: [{ word: "水稻", count: 40 }] });
  expect(relaxQuery(parseQuery("外埔 資材室 面積", [], {}), count, known)).toMatchObject({ kept: ["資材室", "面積"], dropped: ["外埔"] });
  expect(relaxQuery(parseQuery("外埔", [], {}), count, known)).toBeNull();
});
it("選了縣市時，該縣市的規定排在其他縣市之前", () => {
  const law = (cty: string) => ({ id: cty, n: cty + "整地要點", cty, a: [["P1", "第 1 點", null, "農地整地"]] }) as never;
  const rows = prepLaws([law("高雄市"), law("臺中市")]), q = parseQuery("整地", [], {});
  const top = (county?: string) => searchArticles(rows, q, undefined, county).sort((a, b) => b.score - a.score)[0].a.law.id;
  expect(top("臺中市")).toBe("臺中市"); expect(top("高雄市")).toBe("高雄市");
});
