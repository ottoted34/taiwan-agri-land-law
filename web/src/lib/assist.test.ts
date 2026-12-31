import { getFocus } from "./review";
import { describe, expect, it } from "vitest";
import { buildAssistReport, prepAssistCorpus } from "./assist";
import type { InterpIdx, LawIdx, Manifest } from "./types";

const man: Manifest = {
  built_at: "2026-12-23T00:00:00+08:00",
  git_sha: "test",
  counts: { laws: 2, articles: 2, interps: 3, tech: 0, law_versions: 0 },
  validity_counts: {},
  validity_labels: {},
  last_success_any: null,
  law_names: { M0020001: "農業發展條例", M0020022: "申請農業用地作農業設施容許使用審查辦法", M0020099: "農業用地興建農舍辦法" },
  agency_names: { moa: "農業部" },
  topics: {
    legal_topics: {
      farmhouse: { label: "農舍", keywords: ["農舍"] },
      green_energy: { label: "綠能設施", keywords: ["綠能", "光電", "太陽能"] },
      paving: { label: "農地鋪面", keywords: ["鋪面", "水泥", "柏油"] },
      material_room: { label: "農業資材室", keywords: ["資材室", "資材"] },
      facility_use: { label: "容許使用後使用管理", keywords: ["依原核定", "原核定之計畫"] },
    },
    technical_topics: {},
  },
  related: {}, synonyms: [
    ["資材室", "農業資材室", "資材倉庫"],
    ["菇類栽培場", "菇寮"],
    ["綠能設施", "太陽光電", "光電"],
  ],
  latest: { interps: [], tech: [], laws: [] },
};

const laws: LawIdx[] = [
  {
    id: "M0020099", n: "農業用地興建農舍辦法", lv: "命令", st: "current", md: "2020-01-01", tp: [], core: true, src: "moj",
    a: [["2", "第 2 條", null, "依本條例第十八條第一項規定申請興建農舍之申請人應為農民，其資格應符合下列條件…"]],
  },
  {
    id: "M0020022", n: "申請農業用地作農業設施容許使用審查辦法", lv: "命令", st: "current", md: "2024-01-01", tp: [], core: true, src: "moj",
    a: [
      ["13", "第 13 條", null, "農作產銷設施分為下列各類：農業資材室、農機具室…"],
      ["28", "第 28 條", null, "綠能設施附屬設置於農業設施屋頂，應與農業經營結合…"],
    ],
  },
];

const interps: InterpIdx[] = [
  {
    id: "i-active", no: "農企字第1120000001號", d: "2023-05-01", ag: "農業部", agid: "moa", h: false, cat: "解釋函",
    s: "有關貴府函詢農業設施容許使用疑義案", c: "有關農業資材室設置面積及存放資材之審查原則如下…",
    tp: ["material_room"], v: "no_known_cessation", rel: [["M0020022", "13", "extracted"]], fl: [],
  },
  {
    id: "i-ceased", no: "農企字第0950000001號", d: "2006-05-01", ag: "行政院農業委員會", agid: "moa", h: true, cat: "解釋函",
    s: "有關農業資材室面積疑義案", c: "農業資材室設置…",
    tp: ["material_room"], v: "ceased", rel: [["M0020022", "13", "extracted"]], fl: [],
  },
];

it("地方高度規定涵蓋未列情境的設施，且只限所選縣市", () => {
  const local: LawIdx = { id: "KHH-1", n: "高雄市申請農業設施興建高度及樓層審查自治條例", lv: "自治條例", st: "current", md: "2022-11-03",
    tp: ["material_room"], core: false, src: "local-kaohsiung", cty: "高雄市", scn: ["material", "aquaculture", "local"],
    a: [["4", "第 4 條", null, "六、菇類栽培場：五公尺以下。十一、冷藏（凍）庫：九公尺以下。十二、農糧產品加工室：九公尺以下。十五、室內循環水養殖設施：七公尺以下。"]] };
  const tax: LawIdx = { ...local, id: "KHH-2", n: "高雄市抽查作業要點", tp: ["tax"], scn: ["farm_cert", "local"], a: [["1", "第 1 點", null, "辦理定期抽查。"]] };
  const corpus = prepAssistCorpus([...laws, local, tax], interps);
  const ids = (facts: string, county: string) => buildAssistReport(facts, man, corpus, [], null, county).articles.map(a => a.law.id);
  for (const facts of ["申請室內循環水養殖設施，高度八公尺", "申請農糧產品加工室", "擬設冷藏庫高度十公尺", "申請菇類栽培場"]) {
    expect(ids(facts, "高雄市")).toContain("KHH-1");
    expect(ids(facts, "高雄市")).not.toContain("KHH-2");
    expect(ids(facts, "臺南市")).not.toContain("KHH-1");
  }
});

describe("審查輔助邏輯", () => {
  const corpus = prepAssistCorpus(laws, interps);

  it("辨識農舍情境並對應農業用地興建農舍辦法", () => {
    const r = buildAssistReport("民眾申請興建農舍，欲確認套繪管制範圍", man, corpus, [], null, "");
    expect(r.matched.map((s) => s.id)).toContain("farmhouse");
    expect(r.articles.map((a) => a.law.id)).toContain("M0020099");
  });

  it("透過同義詞展開辨識菇寮與資材倉庫", () => {
    const r = buildAssistReport("現場擬搭建菇寮與資材倉庫", man, corpus, [], null, "");
    const ids = r.matched.map((s) => s.id);
    expect(ids).toContain("mushroom");
    expect(ids).toContain("material");
  });

  it("收斂觸發詞：避免店鋪與臨時電力誤觸發鋪面與貨櫃情境", () => {
    const r = buildAssistReport("鄰近店鋪旁申請臨時電力接電", man, corpus, [], null, "");
    const ids = r.matched.map((s) => s.id);
    expect(ids).not.toContain("paving");
    expect(ids).not.toContain("container");
  });

  it("制式主旨函釋可透過內文補搜命中，且現行函釋排在已停止適用函釋之前", () => {
    const r = buildAssistReport("申請設置農業資材室", man, corpus, [], null, "");
    expect(r.interps.map((x) => x.x.id)).toEqual(["i-active", "i-ceased"]);
    expect(r.interps[0].why).toContain("內文含");
    expect(r.interps[0].why).toContain("涉及檢索條文");
  });
});

describe("情境辨識與補搜", () => {
  const realTopics = { ...man, topics: { ...man.topics, legal_topics: {
    ...man.topics.legal_topics,
    facility_use: {label:"使用管理", keywords:["未依", "廢止", "撤銷", "變更經營計畫"]},
    container: {label:"臨時設施", keywords:["貨櫃", "臨時性", "無固定基礎"]},
  }}};
  const corpus = prepAssistCorpus(laws, interps);
  const report = (facts: string) => buildAssistReport(facts, realTopics, corpus, [], null, "");
  it.each([
    ["套繪管制", "farmhouse"], ["興建豬舍", "livestock"], ["魚塭", "aquaculture"],
    ["休閒農場籌設", "leisure"], ["與農業經營不可分離", "inseparable"],
    ["太陽光電", "energy"], ["未依核定計畫使用", "not_per_plan"],
  ])("%s 可找到 %s", (facts, id) => {
    expect(report(facts).matched.map(s => s.id)).toContain(id);
  });
  it("使用管理的共用關鍵字不會誤觸違規情境", () => {
    expect(report("未依規定申請臨時性電力").matched).toEqual([]);
    expect(report("變更經營計畫").matched.map(s => s.id)).not.toContain("not_per_plan");
    expect(report("變更經營計畫").matched.map(s => s.id)).toContain("facility_change");
  });
  it("制式主旨、無標籤及條文關聯時，內文單一具體詞也可命中", () => {
    const c = prepAssistCorpus([], [{...interps[0], s:"復如說明", c:"設置加工室", tp:[], rel:[]}]);
    const result = buildAssistReport("申請加工室", realTopics, c, [], null, "");
    expect(result.interps[0].why).toContain("內文含");
  });
  it("優先列出與冷藏設施直接相關的技術資料", () => {
    const row = {id:"new", t:"栽培技術", is:"", se:"", ag:"", au:"", d:"2026-01-01", u:null, tp:["mgmt"]};
    const result = buildAssistReport("冷藏庫", man, corpus, [row, {...row, id:"match", d:"2020-01-01", t:"採收後低溫貯藏技術",tp:[]}], null, "");
    expect(result.tech[0].id).toBe("match");
  });
});

it("未填事實時，帶入容許疑義的查核清單、條文和函釋，不虛構案件事實", () => {
  const focus = getFocus("size")!;
  const r = buildAssistReport("", man, prepAssistCorpus(laws, interps), [], null, "", focus);
  expect(r.factKeywords).toEqual([]);
  expect(r.openQuestions[0]).toBe(focus.issue.checks[0]);
  expect(r.articles[0].items[0][0]).toBe("13");
  expect(r.interps[0].x.id).toBe("i-active");
});
