/** 各項業務的工具、站內法規、未收錄的主要法規與常用查詢。official 的代碼於 2026-12-31 向全國法規資料庫查得。 */
export type Business = { id: string; name: string; about: string; tools: [string, string][]; laws: [string, string][]; official: [string, string][]; queries: string[]; note?: string; /** 主要規定不在站內時，搜尋頁據此提示。 */ outside?: RegExp };
const LAND: [string, string] = ["農用認定及核發證明辦法", "M0020015"], ACT: [string, string] = ["農業發展條例", "M0020001"], PERMIT: [string, string] = ["設施容許使用審查辦法", "M0020022"], HOUSE: [string, string] = ["農業用地興建農舍辦法", "M0110013"];
const MAP: [string, string] = ["找土地、量面積", "/overlay"], PHOTO: [string, string] = ["現勘照片", "/survey"];
export const BUSINESS: Business[] = [
  { id: "cert", name: "農用證明", about: "受理、會勘、補正、核發或駁回。", tools: [["審查工作單", "/worksheet/cert"], ["共有土地範本與持分試算", "/land/shared"], MAP, PHOTO], laws: [LAND, ACT, ["土地稅法", "G0340096"], ["遺產及贈與稅法", "G0340072"]], official: [], queries: ["農用證明 休耕", "農用證明 共有", "農用證明 貨櫃屋", "農用證明 抽查"] },
  { id: "permit", name: "農業設施容許使用", about: "經營計畫審查、面積核算、補正與同意。", tools: [["審查工作單", "/permit-review"], ["占地比例試算", "/area-check"], ["設施附表", "/annex"], MAP, PHOTO], laws: [PERMIT, ACT], official: [], queries: ["資材室 面積", "農機具室", "既有設施 補辦", "必要性 合理性"] },
  { id: "house", name: "農舍", about: "申請人資格、經營計畫、套繪與移轉。", tools: [["資格審查工作單", "/worksheet/house"], MAP, PHOTO], laws: [HOUSE, ACT, ["集村興建農舍獎勵及協助辦法", "M0110010"]], official: [], queries: ["農舍 滿二年", "解除套繪", "農舍 移轉", "農舍 民宿"] },
  { id: "disaster", name: "天然災害救助", about: "申報清冊、勘查、重複申報與試算。", tools: [["災害勘查助手", "/disaster"], PHOTO, MAP], laws: [["農業發展條例第 60 條", "M0020001"]], official: [["農業天然災害救助辦法", "M0090019"], ["農業保險法", "M0070072"]], outside: /現金救助|農損|救助金|損害率|災損|農業保險|天然災害/, queries: ["天然災害救助", "不可抗力 農業使用"], note: "救助地區、品項、金額及期限每次公告不同，請以農業部當次公告為準。" },
  { id: "violation", name: "農地違規查報", about: "受理檢舉、現勘、移送與複查。", tools: [["查報工作單", "/worksheet/violation"], MAP, PHOTO], laws: [ACT, ["違規使用檢舉獎勵辦法", "M0020016"], ["區域計畫法", "D0070030"], ["都市計畫法", "D0070001"], ["行政罰法", "A0030210"]], official: [], queries: ["農地違規使用 檢舉", "農地 鐵皮屋", "農地 罰鍰", "廢棄物 農地"] },
  { id: "inspect", name: "設施抽查與完工檢查", about: "完工檢查、使用查核、限期改善與廢止。", tools: [["抽查工作單", "/worksheet/inspect"], ["占地比例試算", "/area-check"], PHOTO], laws: [PERMIT], official: [], queries: ["完工檢查", "廢止 容許使用", "未依核定計畫使用"] },
  { id: "fill", name: "整地、填土與農地改良", about: "回填物質、高度、排水與申請程序。", tools: [["違規查報工作單", "/worksheet/violation"], MAP, PHOTO], laws: [ACT, ["農業發展條例施行細則", "M0020002"], ["水土保持法", "M0110001"]], official: [], queries: ["農地 填土", "整地 申請", "營建剩餘土石方"] },
  { id: "divide", name: "耕地分割與變更使用", about: "分割面積、例外情形與變更同意。", tools: [MAP], laws: [["耕地分割執行要點", "RMIS-3010"], ["農業用地變更使用審查作業要點", "RMIS-3008"], ["非都市土地使用管制規則", "D0060013"]], official: [], queries: ["耕地分割", "農業用地變更使用", "隔離綠帶"] },
  { id: "tenancy", name: "耕地租約與租佃管理", about: "三七五租約期滿、續訂、收回、終止與租佃爭議。", tools: [["租約期滿處理", "/lease"]], laws: [ACT], official: [["耕地三七五減租條例", "D0060008"]], outside: /三七五|減租|耕地租約|佃農|租佃|收回自耕|不自任耕作|自任耕作|租約.*(?:續訂|期滿|終止)|欠租/, queries: ["三七五租約", "耕地租約 終止"], note: "115 年底期滿的租約，自 116 年 1 月 1 日起受理續訂或收回，截止日請看公所公告。" },
  { id: "crop", name: "農糧轉作、農情與產銷班", about: "轉作休耕申報、農情調查、產銷班與有機。", tools: [["轉作休耕申報檢核", "/crop-plan"], ["農情調查彙整", "/census"], PHOTO, ["農糧署函釋線索", "/afa"]], laws: [ACT], official: [["農業產銷班設立及輔導辦法", "M0030076"], ["有機農業促進法", "M0030093"], ["農藥管理法", "M0140012"]], outside: /轉作|轉契作|稻作四選三|生產環境維護|作物調查|稻穀|公糧|產銷班|有機|農情|農藥|綠色環境給付|休耕給付/, queries: ["休耕", "綠色環境給付", "翻耕 田菁"], note: "給付標準、申報期間與作物代碼依當年度計畫公告，本站未收錄。" },
  { id: "machine", name: "農機與農業用電", about: "農機具室、農機使用證與動力用電。", tools: [["容許審查（農機具換算）", "/permit-review"]], laws: [["農業動力用電範圍標準", "M0030068"], PERMIT], official: [], outside: /農機使用證|農機證|免稅油|農機補助/, queries: ["農業動力用電", "農機具室", "農機使用證"], note: "農機使用證與免稅油憑證的最新規定請查農糧署公告，本站未收錄。" },
  { id: "livestock", name: "畜牧", about: "畜牧設施容許、登記與廢水。", tools: [["設施附表（畜牧）", "/annex?annex=5"], ["占地比例試算", "/area-check"], MAP], laws: [PERMIT, ["變更作專案輔導畜牧事業設施計畫審查要點", "RMIS-3002"]], official: [["畜牧法", "M0060023"], ["飼料管理法", "M0060001"], ["動物保護法", "M0060027"]], outside: /畜牧場登記|畜舍|斃死|飼料|禽流感|養豬|養雞/, queries: ["畜牧場登記", "雞舍", "畜牧設施 補辦"] },
  { id: "aqua", name: "水產養殖", about: "養殖設施容許與用水。", tools: [["設施附表（水產）", "/annex?annex=4"], MAP], laws: [PERMIT], official: [], queries: ["養殖池", "水產養殖設施", "養殖 用水"] },
  { id: "forest", name: "林業與山坡地", about: "林業設施、造林與水土保持。", tools: [["設施附表（林業）", "/annex?annex=2"], MAP], laws: [["山坡地保育利用條例", "M0110006"], ["水土保持法", "M0110001"], PERMIT], official: [["森林法", "M0040001"]], outside: /獎勵造林|林木採運|森林法/, queries: ["林業設施", "造林", "簡易水土保持"] },
  { id: "leisure", name: "休閒農業", about: "休閒農場、露營與農村民宿。", tools: [MAP], laws: [["休閒農業輔導管理辦法", "M0090014"], ["休閒農業設施容許使用審查作業要點", "RMIS-3013"]], official: [], queries: ["休閒農場", "露營", "農舍 民宿"] },
  { id: "energy", name: "農地綠能", about: "屋頂型、地面型與營農型光電。", tools: [["占地比例試算", "/area-check"]], laws: [PERMIT], official: [["再生能源發展條例", "J0130032"]], queries: ["農地 光電", "綠能設施 屋頂", "營農型 太陽能"] },
  { id: "farmer", name: "農民資格、農保與津貼", about: "農民認定、農保資格與老農津貼。", tools: [], laws: [ACT], official: [["農民健康保險條例", "D0050084"], ["申請參加農保認定標準及資格審查辦法", "M0090017"], ["老年農民福利津貼暫行條例", "M0090015"]], outside: /農保|老農津貼|農職保|農民退休|農民職業/, queries: ["農民資格", "農保 農地"], note: "農保與津貼主要由農會及勞保局辦理，公所多為轉介或協助查證。" },
  { id: "desk", name: "櫃台、總收與主管核稿", about: "快速回答、查函釋效力、核對依據。", tools: [["常見問題", "/faq"], ["表件中心", "/forms"], ["函釋查核清單", "/quality"], ["最近更新", "/updates"]], laws: [["行政程序法", "A0030055"], ["受理申請許可案件收費標準", "M0020017"]], official: [], queries: ["申請 收費", "補正 駁回", "停止適用"] },
];
/** 常用縣市為臺中市時，各業務另列的地方規定。 */
export const TAICHUNG: Record<string, [string, string][]> = {
  permit: [["容許使用審查要點", "TXG-GL000357"], ["高度及樓層審查標準", "TXG-GL000353"], ["保護區農業區土地使用審查辦法", "TXG-GL002048"]],
  cert: [["賦稅減免案件抽查作業要點", "TXG-GL000354"]], inspect: [["容許使用審查要點", "TXG-GL000357"]], fill: [["農業用地整地審查作業要點", "TXG-GL000356"]],
  livestock: [["容許使用審查要點", "TXG-GL000357"]], aqua: [["容許使用審查要點", "TXG-GL000357"]], forest: [["容許使用審查要點", "TXG-GL000357"]],
};
export const officialUrl = (code: string) => "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=" + code;
export const findBusiness = (q: string) => BUSINESS.find(b => b.outside?.test(q.normalize("NFKC")));
