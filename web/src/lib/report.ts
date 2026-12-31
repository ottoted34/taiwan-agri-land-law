const FORM = "https://docs.google.com/forms/d/e/1FAIpQLScBHAvojG4NBcwu-4A1Nv018iPhtgrwyLI-pAyMLYenM-5Abg/viewform";
const SITE = "https://ottoted34.github.io/taiwan-agri-land-law/#";

/** 開啟既有回饋表單並帶入「是哪一筆」。只帶站內公開的標題與路徑，不帶使用者輸入的文字。 */
export function reportUrl(what: string, path: string) {
  const text = [`【內容回報】${what}`, SITE + path, "", "哪裡不對，或缺了什麼：", "", "正確依據（條文、函釋字號或官方網址，沒有可不填）：", "", "（請勿填姓名、地號、電話等個資）"].join("\n");
  return FORM + "?" + new URLSearchParams({ usp: "pp_url", "entry.1360726801": "只分享網站使用心得或改進建議", "entry.1787477529": text });
}
