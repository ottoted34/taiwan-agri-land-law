import { useCallback } from "react";
import ListTool, { Table } from "../components/ListTool";
import { ExtLink } from "../components/ui";
import { checkPlan, ENV, PLAN, planTotals } from "../lib/cropplan";
import { landKey } from "../lib/disaster";
import { blankRow, emptyList, ha, type Cell, type ListCase } from "../lib/listcase";
import { leaseStore, planStore as store } from "../lib/toolStores";

function sample(): ListCase {
  const c = emptyList(PLAN), base = { section: "測試段", farm: "0.3", area: "0.3", applied: "2027-01-11" };
  const rows: Cell[] = [{ applicant: "A01", landNo: "0012", kind: "轉（契）作", crop: "硬質玉米", party: "虛構農會", from: "2027-02-15", to: "2027-06-30", visited: "2027-04-10", found: "硬質玉米", real: "0.28", pass: "是" }, { applicant: "A01", landNo: "0012", kind: ENV, crop: "田菁", from: "2027-07-01", to: "2027-10-31" }, { applicant: "A02", landNo: "0013", kind: "轉（契）作", crop: "南瓜", from: "2027-02-01", to: "2027-05-10" }, { applicant: "A03", landNo: "0013", kind: ENV, crop: "田菁", from: "2027-10-01", to: "2028-01-31" }];
  return { ...c, title: "虛構申報清冊", settings: { ...c.settings, parties: "虛構農會" }, rows: rows.map((r, i) => ({ ...blankRow(PLAN, []), ...base, ...r, id: "r" + (i + 1) })) };
}
export default function CropPlan() {
  const leases = leaseStore.use();
  const check = useCallback((x: ListCase) => {
    const out = checkPlan(x), lands = new Map(leases.rows.map(r => [landKey(r as { section: string; landNo: string }), r.no || "未填字號"]));
    for (const r of x.rows) { const no = lands.get(landKey(r as { section: string; landNo: string })); if (no) out.set(r.id, [...(out.get(r.id) || []), `這筆地有三七五租約（${no}），請確認申報人是實際耕作人`]); }
    return out;
  }, [leases]);
  return <><ListTool spec={PLAN} store={store} check={check} sample={sample} printCols={["applicant", "section", "landNo", "kind", "crop", "area", "from", "to", "found", "real", "pass"]} hint="公糧稻穀的期程另有規定，不檢查四個月。"
    summary={r => `${r.section || "未填地段"} ${r.landNo || "未填地號"}　${r.applicant || "未填代號"}　${r.kind || "未填措施"} ${r.crop}`} status={r => <span className={"tag " + (r.pass === "是" ? "law" : r.pass === "否" ? "warn" : "neutral")}>{r.pass === "是" ? "勘查合格" : r.pass === "否" ? "勘查不合格" : "未勘查"}</span>}
    top={<ul className="small"><li>每年最多申報 2 次耕作措施，每次要連續 4 個月以上，期間不可重疊。</li><li>生產環境維護（休耕）每年 1 次，不可跨年度。其他措施可以跨年度。</li><li>契作對象須先登錄並經農糧署分署審查。上方作物只列發布內容舉例的項目，請依正式名單增減。</li></ul>}
    bottom={x => x.rows.length > 0 && <section className="card research-head"><h2>四、統計</h2><Table label="申報統計" head={["措施與作物", "筆數", "申報面積（公頃）", "已勘查", "合格面積（公頃）"]} rows={planTotals(x.rows).map(t => [t.name, t.count, ha(t.area), t.done, ha(t.pass)])} />{[...checkPlan(x).values()].some(m => m.some(t => t.includes("重複申報"))) && <p className="area-notes"><span className="warn">清冊有重複申報，上表會重複加總，請先核對。</span></p>}</section>} />
    <div className="area-tool intake no-print"><p className="callout"><strong>沒有判斷的部分</strong>　基期年資格、每公頃金額、面積上限與公有地限制，本站沒有取得 116 年正式規範，所以不計算金額。請以<ExtLink href="https://www.afa.gov.tw/">農糧署</ExtLink>「糧食產業調整與轉型計畫專區」為準。</p>
      <p className="small muted">檢查規則依農糧署 115/12/28 發布的 116 年申報說明整理（<ExtLink href="https://www.cdns.com.tw/articles/1511864">媒體轉載全文</ExtLink>）。年度更換時，請先更新上方日期與作物清單。</p></div></>;
}
