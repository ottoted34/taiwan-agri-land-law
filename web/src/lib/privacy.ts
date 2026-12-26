// Reject recognizable identifiers before placing input in a URL, draft or local folder.
export function hasPrivateData(value:string){
  const text=value.normalize("NFKC");
  return /[A-Z][1289]\d{8}(?!\d)|09\d{2}[- ]?\d{3}[- ]?\d{3}(?!\d)|(?:電話|聯絡|手機)\s*[:：]?\s*[0-9(]|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:姓名|申請人|所有權人)\s*[:：]\s*[一-龥]{2,}|地號\s*[:：]?\s*\d+|\d+(?:[-之]\d+)?\s*地號|段\s*\d+(?:[-之]\d+)?\s*號|[路街巷弄]\s*\d+號/i.test(text.replace(/字第\s*[0-9A-Z-]+\s*號/gi,""));
}
export const privateWarning="可能含有姓名、聯絡方式、證號或地號，請先移除，再使用概括描述。";
export function publicSource(value:string){
  try {
    const u=new URL(value);
    return u.protocol==="https:"&&u.hostname.endsWith(".gov.tw")&&!u.username&&!u.password&&!u.port&&
      ![...u.searchParams.keys()].some(k=>/token|session|password|secret|auth|signature/i.test(k))&&
      !hasPrivateData(decodeURIComponent(value));
  } catch {return false;}
}
