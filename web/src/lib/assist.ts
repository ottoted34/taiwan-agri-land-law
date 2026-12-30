import { relatedLetters, rules, type Focus } from "./review";
import { facilities } from "./research";
import { COMMON_FACTS, SCENARIOS, type Scenario } from "./scenarios";
import { norm } from "./text";
import type { Article, InterpIdx, LawIdx, Manifest, TechIdx } from "./types";

export interface PreparedAssistLaw {
  law: LawIdx;
  articles: { raw: Article; normText: string }[];
}

export interface PreparedAssistInterp {
  raw: InterpIdx;
  normSubject: string;
  normContent: string;
}

export interface AssistCorpus {
  laws: PreparedAssistLaw[];
  lawsByName: Map<string, PreparedAssistLaw>;
  interps: PreparedAssistInterp[];
}

export interface BuiltAssistReport {
  matched: Scenario[];
  factKeywords: string[];
  openQuestions: string[];
  cautions: string[];
  articles: { law: LawIdx; items: LawIdx["a"]; amendments: { date: string; text: string }[] }[];
  interps: { x: InterpIdx; why: string }[];
  interpTotal: number;
  tech: TechIdx[];
}

const uniq = <T,>(xs: T[]) => Array.from(new Set(xs));

/** 高頻通用詞：避免洗版蓋過具體設施／情境專名詞 */
const GENERIC_TERMS = new Set(["面積", "使用", "申請", "規定", "部分", "審查", "實際", "變更", "核發", "認定", "現場", "設施"].map(norm));

/** 預先正規化語料（隨資料集建置一次，避免輸入每個字都重跑 4000+ 筆正規化） */
export function prepAssistCorpus(laws: LawIdx[], interps: InterpIdx[]): AssistCorpus {
  const prepLaws: PreparedAssistLaw[] = laws.map((law) => ({
    law,
    articles: law.a.map((raw) => ({ raw, normText: norm(raw[3]) })),
  }));
  const lawsByName = new Map(prepLaws.map((p) => [p.law.n, p]));
  const prepInterps: PreparedAssistInterp[] = interps.map((raw) => ({
    raw,
    normSubject: norm(raw.s),
    normContent: norm(raw.c),
  }));
  return { laws: prepLaws, lawsByName, interps: prepInterps };
}

/** 依同義詞表將事實文字中出現的詞彙展開（僅供情境辨識與關鍵詞比對，不改寫原始輸入） */
export function expandFactText(nf: string, synonyms: string[][]): string {
  const extras = new Set<string>();
  for (const group of synonyms) {
    const normed = group.map(norm).filter((k) => k.length >= 2);
    if (normed.some((k) => nf.includes(k))) {
      for (const k of normed) if (!nf.includes(k)) extras.add(k);
    }
  }
  return extras.size ? `${nf} ${[...extras].join(" ")}` : nf;
}

// 三種使用管理情境共用 facility_use。共用的「未依」、「撤銷」等只適合標記函釋。
const broadTerms = new Set(["未依", "依原核定", "原核定之計畫", "廢止", "撤銷", "臨時性"]);

export function matchScenarios(nfExpanded: string, man: Manifest, county: string): Scenario[] {
  const out = SCENARIOS.filter((s) =>
    s.id !== "local" &&
    uniq([
      ...s.interpTopics.flatMap((t) => t === "facility_use" ? [] : man.topics.legal_topics[t]?.keywords || []),
      ...(s.triggers || []),
    ]).some((k) => k && !broadTerms.has(k) && nfExpanded.includes(norm(k)))
  );
  const local = SCENARIOS.find((s) => s.id === "local");
  if (county && local) out.push(local);
  return out;
}

function scoreArticlesForLaw(
  pl: PreparedAssistLaw,
  scenarioKws: string[],
  factKws: string[],
): LawIdx["a"] {
  const sSet = new Set(scenarioKws.map(norm).filter((k) => k.length >= 2));
  const fSet = new Set(factKws.map(norm).filter((k) => k.length >= 2));
  const allKws = uniq([...sSet, ...fSet]);
  if (!allKws.length) return [];
  return pl.articles
    .map(({ raw, normText }) => {
      let score = 0;
      for (const k of allKws) {
        if (!normText.includes(k)) continue;
        const base = GENERIC_TERMS.has(k) ? 0.5 : 1.5;
        const boost = sSet.has(k) && fSet.has(k) ? 1.5 : (fSet.has(k) ? 1.2 : 1.0);
        score += base * boost;
      }
      return { raw, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => x.raw);
}

function interpValidityFactor(x: InterpIdx): number {
  let w = 1;
  if (x.v === "ceased") w *= 0.45;
  else if (x.v === "needs_review") w *= 0.8;
  else if (x.v === "possibly_affected") w *= 0.95;
  if (x.fl.includes("course_summary")) w *= 0.8;
  return w;
}

export function buildAssistReport(
  facts: string,
  man: Manifest,
  corpus: AssistCorpus,
  tech: TechIdx[],
  caseDate: string | null,
  county: string,
  focus?: Focus,
): BuiltAssistReport {
  const nf = norm(facts);
  const nfExpanded = expandFactText(nf, man.synonyms || []);

  // 事實關鍵詞：優先保留原文實際出現的詞，再補入同義詞展開後命中的主題詞
  const allTopicKws = uniq([
    ...Object.values(man.topics.legal_topics).flatMap((t) => t.keywords),
    ...Object.values(man.topics.technical_topics).flatMap((t) => t.keywords),
  ]).filter((k) => k.length >= 2 && !broadTerms.has(k));
  const directKws = allTopicKws.filter((k) => nf.includes(norm(k)));
  const expandedOnlyKws = allTopicKws.filter((k) => !nf.includes(norm(k)) && nfExpanded.includes(norm(k)));
  const factKeywords = uniq([...directKws, ...expandedOnlyKws]).slice(0, 20);

  const matched = matchScenarios(nfExpanded, man, county);
  const lawKw = new Map<string, string[]>();
  for (const s of matched) {
    for (const { law, keywords } of s.laws) {
      lawKw.set(law, uniq([...(lawKw.get(law) || []), ...keywords]));
    }
  }

  const articles: BuiltAssistReport["articles"] = [];
  for (const [name, kws] of lawKw) {
    const pl = corpus.lawsByName.get(name);
    if (pl) {
      articles.push({ law: pl.law, items: scoreArticlesForLaw(pl, kws, factKeywords), amendments: [] });
    }
  }

  // 情境以外：事實關鍵詞在條文中出現 2 個以上之全國性法規，補列最多 4 部
  const normFactKws = uniq(factKeywords.map(norm)).filter((k) => k.length >= 2);
  if (normFactKws.length) {
    const seen = new Set(articles.map((a) => a.law.id));
    corpus.laws
      .filter((pl) => !pl.law.cty && !seen.has(pl.law.id))
      .map((pl) => {
        const items = pl.articles
          .map(({ raw, normText }) => {
            const hits = normFactKws.filter((k) => normText.includes(k));
            const specificHits = hits.filter((k) => !GENERIC_TERMS.has(k));
            const score = hits.length >= 2 && specificHits.length >= 1 ? hits.length + specificHits.length : 0;
            return { raw, score };
          })
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, 6)
          .map((x) => x.raw);
        return { law: pl.law, items };
      })
      .filter((x) => x.items.length > 0)
      .sort((a, b) => b.items.length - a.items.length)
      .slice(0, 4)
      .forEach((x) => articles.push({ law: x.law, items: x.items, amendments: [] }));
  }

  // 地方規定：所選縣市中，管理者指定情境相符或主題相符者
  const ids = new Set(matched.map((s) => s.id));
  const topics = new Set(matched.flatMap((s) => s.interpTopics));
  const localScenarioKws = uniq([...lawKw.values()].flat()).filter((k) => k.length >= 2);
  for (const pl of corpus.laws.filter((x) => county && x.law.cty === county)) {
    const l = pl.law;
    // 情境未涵蓋的設施（加工室、冷藏庫等），以事實與地方條文是否提到同一設施判斷。
    const sameFacility = facilities.some((f) => f.match.test(facts) && l.a.some((a) => f.match.test(a[3])));
    const ok = sameFacility || (l.scn && l.scn.length ? l.scn.some((s) => s !== "local" && ids.has(s)) : l.tp.some((t) => topics.has(t)));
    if (ok) articles.push({ law: l, items: scoreArticlesForLaw(pl, localScenarioKws, factKeywords), amendments: [] });
  }

  // Keep the selected legal question separate from user-entered case facts.
  if (focus) {
    for (const [key, keys] of Object.entries(focus.issue.refs).reverse()) {
      const id = rules[key as keyof typeof rules];
      const law = corpus.laws.find(p => p.law.id === id)?.law;
      if (!law) continue;
      const index = articles.findIndex(a => a.law.id === id);
      const previous = index < 0 ? [] : articles.splice(index, 1)[0].items;
      const pinned = keys.flatMap(k => law.a.filter(a => a[0] === k));
      articles.unshift({ law, items: [...pinned, ...previous.filter(a => !keys.includes(a[0]))], amendments: [] });
    }
  }

  if (caseDate) {
    for (const a of articles) {
      a.amendments = (a.law.h || [])
        .filter(([d, t]) => d > caseDate && !/權責事項|改由.{0,10}管轄/.test(t))
        .map(([date, text]) => ({ date, text }));
    }
  }

  // 建立「已檢索出之法規與條號」集合，供函釋精準加分
  const lawIds = new Set(articles.map((a) => a.law.id));
  const articleKeysByLaw = new Map<string, Set<string>>();
  for (const a of articles) {
    articleKeysByLaw.set(a.law.id, new Set(a.items.map((it) => it[0])));
  }

  const kws = uniq([...matched.flatMap((s) => s.interpKeywords), ...factKeywords].map(norm))
    .filter((k) => k.length >= 2);
  const specificKws = kws.filter((k) => !GENERIC_TERMS.has(k));

  // 一個直接出現的具體詞就可補回無主題、無關聯、主旨制式的函文。
  const direct = new Set(specificKws.filter(k => nf.includes(k)));
  const topicIds = [...topics];
  const related = focus ? relatedLetters(corpus.interps.map(p => p.raw), focus.area, focus.issue) : [];
  const bonuses = new Map(related.map(x => [x.id, focus?.issue.match.test(x.s) ? 8 : 4]));
  const scoredI = corpus.interps
    .map(({ raw: x, normSubject, normContent }) => {
      let s = bonuses.get(x.id) || 0;
      const why: string[] = s && focus ? ["查核主題「" + focus.issue.name + "」"] : [];

      const tp = topicIds.filter((t) => x.tp.includes(t));
      if (tp.length) {
        s += 3 * tp.length;
        why.push("主題：" + tp.map((t) => man.topics.legal_topics[t]?.label || t).join("、"));
      }

      const subjHits = kws.filter((k) => normSubject.includes(k));
      if (subjHits.length) {
        const w = subjHits.reduce((acc, k) => acc + (GENERIC_TERMS.has(k) ? 1 : 2.5), 0);
        s += w;
        why.push("主旨含「" + uniq(subjHits).slice(0, 5).join("、") + "」");
      }

      // 內文補搜（避免「有關貴府函詢容許使用疑義」等制式主旨漏抓重要函釋）
      const contentOnlyHits = specificKws.filter((k) => !normSubject.includes(k) && normContent.includes(k));
      if (contentOnlyHits.length) {
        s += Math.min(3, contentOnlyHits.length * 1.2);
        why.push("內文含「" + uniq(contentOnlyHits).slice(0, 4).join("、") + "」");
      }

      const exactArtHit = x.rel.some(([l, art]) => art && articleKeysByLaw.get(l)?.has(art));
      const lawHit = x.rel.some(([l]) => lawIds.has(l));
      if (exactArtHit) {
        s += 2;
        why.push("涉及檢索條文");
      } else if (lawHit) {
        s += 1;
        if (!why.length) why.push("關聯法規相符");
      }

      const directHit = [...subjHits, ...contentOnlyHits].some((k) =>
        direct.has(k) && !GENERIC_TERMS.has(k) && k.length >= 3);
      const finalScore = (s >= 3 || directHit) ? s * interpValidityFactor(x) : 0;
      return { x, s: finalScore, why: why.join("；") };
    })
    .filter((y) => y.s > 0)
    .sort((a, b) => b.s - a.s || (b.x.d || "").localeCompare(a.x.d || ""));

  const ttp = new Set(matched.flatMap((s) => s.techTopics));
  const techPatterns = facilities.filter(f => ids.has(f.id)).map(f => f.tech);
  const techHits = tech
    .map(t => {
      const title = norm(t.t);
      const specific = techPatterns.some(re => re.test(title)) ||
        normFactKws.some(k => !GENERIC_TERMS.has(k) && title.includes(k));
      return { t, score: specific ? 2 : t.tp.some(p => ttp.has(p)) ? 1 : 0 };
    })
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || (b.t.d || "").localeCompare(a.t.d || ""))
    .slice(0, 6)
    .map(x => x.t);

  const openQuestions = uniq([...(focus?.issue.checks || []), ...COMMON_FACTS, ...matched.flatMap((s) => s.facts)]);
  const cautions = uniq(matched.flatMap((s) => s.cautions));
  return {
    matched,
    factKeywords,
    openQuestions,
    cautions,
    articles,
    interps: scoredI.slice(0, 12),
    interpTotal: scoredI.length,
    tech: techHits,
  };
}
