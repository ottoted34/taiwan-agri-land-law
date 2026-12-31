/** 只處理 YYYY-MM-DD。國定假日與補班日不在此推算，由頁面提醒核對公告。 */
const text = (d: Date) => d.toISOString().slice(0, 10);
/** 不存在的日期（例如 2 月 30 日）視為無效，不自動進位。 */
const parse = (d: string) => { const x = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + "T00:00:00Z") : null; return x && !isNaN(+x) && text(x) === d ? x : null; };
export const validDate = (d: string) => !!parse(d);
export function addDays(d: string, n: number) { const x = parse(d); if (!x) return ""; x.setUTCDate(x.getUTCDate() + n); return text(x); }
const weekend = (d: string) => [0, 6].includes(new Date(d + "T00:00:00Z").getUTCDay());
/** 由翌日起算第 n 個工作日（只排除週六、週日）。 */
export function addWorkdays(d: string, n: number) { let x = d; if (!addDays(d, 0)) return ""; while (n > 0) { x = addDays(x, 1); if (!weekend(x)) n--; } return x; }
/** 末日遇週六、週日者順延至次一週一（行政程序法第 48 條第 4 項）。 */
export function rollWeekend(d: string) { let x = d; while (x && weekend(x)) x = addDays(x, 1); return x; }
/** 滿 n 個月的最後一日，例如 1 月 4 日起滿 4 個月為 5 月 3 日。 */
export function monthsEnd(d: string, n: number) {
  const x = parse(d); if (!x) return "";
  const day = x.getUTCDate(), y = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1)), last = new Date(Date.UTC(y.getUTCFullYear(), y.getUTCMonth() + 1, 0)).getUTCDate();
  if (day > last) return text(new Date(Date.UTC(y.getUTCFullYear(), y.getUTCMonth(), last)));
  return addDays(text(new Date(Date.UTC(y.getUTCFullYear(), y.getUTCMonth(), day))), -1);
}
