/** 案件檔的匯出入。依範本逐欄核對，多出、缺少或型別不符都拒絕，避免默默遺失資料。 */
type FileSpec<T> = { format: string; version: number; model: T; checks?: Record<string, readonly string[]>; maxRows?: number; maxText?: number;
  /** 舊版檔案的轉換，鍵為可開啟的舊版本。 */
  upgrade?: Record<number, (old: Record<string, unknown>) => unknown> };

export const packCase = <T>(value: T, { format, version }: FileSpec<T>) => JSON.stringify({ format, version, case: value }, null, 1);

export function openCase<T>(text: string, spec: FileSpec<T>): T {
  let root: { format?: unknown; version?: unknown; case?: unknown };
  try { root = JSON.parse(text); } catch { throw new Error("檔案不是有效的 JSON"); }
  if (!root || root.format !== spec.format) throw new Error("格式不符，請選擇由本工具匯出的檔案");
  const up = typeof root.version === "number" && root.case && typeof root.case === "object" ? spec.upgrade?.[root.version] : undefined;
  if (up) root.case = up(root.case as Record<string, unknown>);
  else if (root.version !== spec.version) throw new Error(`不支援的格式版本 ${String(root.version)}，目前支援版本 ${spec.version}`);
  const { checks = {}, maxRows = 5000, maxText = 5000 } = spec;
  const visit = (v: unknown, model: unknown, at: string, key: string): unknown => {
    const fail = () => new Error(`${at || "案件"}的 ${key} 欄位不符`);
    if (Array.isArray(model)) {
      if (!Array.isArray(v) || v.length > maxRows) throw fail();
      return v.map((x, i) => visit(x, model[0], `${at}${key} 第 ${i + 1} 筆`, key));
    }
    if (model && typeof model === "object") {
      if (!v || typeof v !== "object" || Array.isArray(v)) throw fail();
      const o = v as Record<string, unknown>, m = model as Record<string, unknown>;
      const extra = Object.keys(o).find(k => !Object.prototype.hasOwnProperty.call(m, k));
      if (extra) throw new Error(`${at || "案件"}有無法辨識的欄位 ${extra}`);
      return Object.fromEntries(Object.entries(m).map(([k, sample]) => [k, visit(o[k], sample, at, k)]));
    }
    if (typeof v !== typeof model || (typeof v === "string" && v.length > maxText) || (typeof v === "number" && !Number.isFinite(v))) throw fail();
    if (checks[key] && !checks[key].includes(v as string)) throw fail();
    return v;
  };
  return visit(root.case, spec.model, "", "case") as T;
}

export function download(name: string, data: BlobPart, type = "application/json") {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
export const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" });
