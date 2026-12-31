/** 官方舊版文字常把「一」打成注音「ㄧ」，並夾雜換行。比對前先統一，避免把打字差異當成修正。 */
export const plainText = (t: string) => t.replace(/ㄧ/g, "一").replace(/[ \t\u3000]*\r?\n[ \t\u3000]*(?=[。，、；：])/g, "");
type Article = { key: string; text: string };
export type CompareRow = { k: string; ta?: string; tb?: string; kind: "added" | "removed" | "same" | "changed" };
const order = (k: string) => { const [a, b = 0] = k.replace("P", "").split("-").map(Number); return a * 1000 + b; };
export function compareArticles(before: Article[], after: Article[]): CompareRow[] {
  const ma = new Map(before.map(x => [x.key, plainText(x.text)])), mb = new Map(after.map(x => [x.key, plainText(x.text)]));
  return [...new Set([...ma.keys(), ...mb.keys()])].sort((x, y) => order(x) - order(y)).map(k => {
    const ta = ma.get(k), tb = mb.get(k);
    return { k, ta, tb, kind: ta === undefined ? "added" : tb === undefined ? "removed" : ta.replace(/\s/g, "") === tb.replace(/\s/g, "") ? "same" : "changed" };
  });
}
