// 保留原持分精度。顯示到小數第六位，判斷時不使用截位後的數字。
const scale = 1_000_000n;

function area(raw: string) {
  const [whole, fraction = ""] = raw.split(".");
  return BigInt(whole + fraction.padEnd(6, "0"));
}

export function compareShare(total: string, numerator: string, denominator: string, violation: string) {
  if (![total, numerator, denominator, violation].every(Boolean)) return "";
  if (![total, violation].every(x => /^\d{1,15}(\.\d{1,6})?$/.test(x)))
    return "面積請輸入非負數，整數最多 15 位，小數最多 6 位。";
  if (![numerator, denominator].every(x => /^\d{1,16}$/.test(x)))
    return "持分的分子和分母請填正整數，最多 16 位。";
  const n = BigInt(numerator), d = BigInt(denominator);
  if (n === 0n || n >= d) return "共有持分須大於 0 且小於 1，請確認分子與分母。";
  const land = area(total), used = area(violation);
  if (!land || used > land) return "總面積須大於 0，違規面積不得超過總面積。";

  const limit = land * n;
  const value = limit / d;
  const fraction = String(value % scale).padStart(6, "0").replace(/0+$/, "");
  const digits = String(value / scale) + (fraction ? "." + fraction : "");
  const amount = value === 0n ? "小於 0.000001" : (limit % d ? "約 " : "為 ") + digits;
  const relation = used * d > limit ? "大於" : used * d === limit ? "等於" : "小於";
  return `應有部分面積${amount} 平方公尺。違規面積${relation}應有部分面積。`;
}
