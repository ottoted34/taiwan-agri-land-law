import { useState } from "react";
import { CaseBar, Choice, FileButton, Memory, Notice, Text, type Message } from "../components/Tool";
import { download, today } from "../lib/caseFile";
import { compass, emptySurvey, exportSurvey, HEADINGS, importSurvey, MAX_PHOTOS, nextPhoto, placeOf, renumber, surveyDocx, type Photo, type Survey } from "../lib/survey";
import { cnDate } from "../lib/gov";
import { surveyStore as store } from "../lib/toolStores";

const patch = (p: Partial<Survey>) => store.set({ ...store.get(), ...p });
const patchPhoto = (id: string, p: Partial<Photo>) => patch({ photos: store.get().photos.map(x => x.id === id ? { ...x, ...p } : x) });
const now = () => new Date().toLocaleString("sv-SE", { timeZone: "Asia/Taipei" }).slice(0, 16);

/** 縮小並重新編碼。原檔的隱藏資訊（含定位）不會帶入，位置只由使用者按鈕取得。 */
async function shrink(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * k); canvas.height = Math.round(img.naturalHeight * k);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { data: canvas.toDataURL("image/jpeg", 0.8), width: canvas.width, height: canvas.height };
  } catch { throw new Error(`「${file.name}」不是可讀取的照片`); } finally { URL.revokeObjectURL(url); }
}
function locate(): Promise<Pick<Photo, "lat" | "lon" | "accuracy">> {
  return new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(
    p => ok({ lat: p.coords.latitude.toFixed(6), lon: p.coords.longitude.toFixed(6), accuracy: String(Math.round(p.coords.accuracy)) }),
    e => no(new Error(e.code === 1 ? "未允許使用位置，請在瀏覽器設定開啟，或自行填寫" : "目前無法取得位置，請到空曠處再試，或自行填寫")), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }) : no(new Error("此裝置不支援定位")));
}
type Orient = DeviceOrientationEvent & { webkitCompassHeading?: number };
async function heading(): Promise<string> {
  const api = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
  if (api?.requestPermission && await api.requestPermission() !== "granted") throw new Error("未允許使用方位，請自行選擇");
  return new Promise((ok, no) => {
    const names = ["deviceorientationabsolute", "deviceorientation"];
    const stop = () => { names.forEach(n => window.removeEventListener(n, read as EventListener)); clearTimeout(timer); };
    const read = (e: Orient) => {
      const deg = e.webkitCompassHeading ?? (e.absolute && e.alpha !== null ? 360 - e.alpha : null);
      if (deg === null) return;
      stop(); ok(compass(deg));
    };
    const timer = setTimeout(() => { stop(); no(new Error("此裝置沒有提供方位，請自行選擇")); }, 3000);
    names.forEach(n => window.addEventListener(n, read as EventListener));
  });
}

export default function SurveyPage() {
  const c = store.use();
  const [msg, setMsg] = useState<Message>({ text: "" });
  const [busy, setBusy] = useState("");
  const run = async (what: string, job: () => Promise<string>) => {
    setBusy(what);
    try { setMsg({ text: await job() }); } catch (e) { setMsg({ text: (e as Error).message + "。", bad: true }); } finally { setBusy(""); }
  };
  const add = (files: File[], live: boolean) => run("處理照片中…", async () => {
    let n = 0;
    const failed: string[] = [];
    for (const f of files) {
      if (store.get().photos.length >= MAX_PHOTOS) { failed.push(`最多 ${MAX_PHOTOS} 張，其餘未加入`); break; }
      try {
        const img = await shrink(f), rows = store.get().photos;
        // 由相簿選取時無法確知拍攝時間，留空由使用者填寫。
        patch({ photos: [...rows, { id: nextPhoto(rows), ...img, taken: live ? now() : "", lat: "", lon: "", accuracy: "", heading: "", note: "" }] });
        n++;
      } catch (e) { failed.push((e as Error).message); }
    }
    if (failed.length) throw new Error(`已加入 ${n} 張。${failed.join("、")}`);
    return `已加入 ${n} 張照片。`;
  });
  return <>
    <div className="area-tool intake no-print">
      <h1>現勘照片紀錄</h1>
      <p>用手機拍照、記下位置與方向，再產生 Word 照片附件。照片會自動編號。</p>
      <Memory>　<strong>手機離線保存尚未提供</strong>，離開現場前請先存成案件檔。請避免拍到人臉、車牌及門牌。</Memory>
      <CaseBar store={store} file="現勘照片" pack={exportSurvey} open={importSurvey} print="列印" sample={() => ({ ...emptySurvey(), title: "虛構案件乙", date: today(), place: "測試段 0012-0001 地號", people: "承辦人、申請人（虛構）" })}>
        <button className="btn ghost small" disabled={!c.photos.length} onClick={() => run("產生 Word 中…", async () => { download(`現勘照片_${today()}.docx`, new Uint8Array(surveyDocx(c)), "application/vnd.openxmlformats-officedocument.wordprocessingml.document"); return "已產生 Word 照片附件。"; })}>匯出 Word 附件</button></CaseBar>
      <section className="card"><div className="area-fields"><Text id="v-title" label="案件代稱" value={c.title} set={title => patch({ title })} /><Text id="v-date" label="現勘日期" type="date" value={c.date} set={date => patch({ date })} />
        <Text id="v-place" label="地點" value={c.place} set={place => patch({ place })} /><Text id="v-people" label="出席人員（以職稱代替姓名）" value={c.people} set={people => patch({ people })} /></div>
        <Text id="v-note" label="現場情形（只記客觀事實）" value={c.note} set={note => patch({ note })} rows={3} /></section>
      <div className="row survey-add"><FileButton main label="拍照" accept="image/*" capture on={f => void add(f, true)} /><FileButton main label="從相簿選照片" accept="image/*" multiple on={f => void add(f, false)} /></div>
      <p role="status" className="small">{busy}</p><Notice msg={msg} />
      {!c.photos.length && <p className="muted">還沒有照片。</p>}
      {c.photos.map((p, i) => { const at = "v." + p.id; return <section className="card survey-photo" key={p.id} aria-label={`照片 ${i + 1}`}>
        <img src={p.data} width={p.width} height={p.height} alt={p.note || `照片 ${i + 1}`} />
        <div><div className="row"><strong>照片 {i + 1}</strong><div className="spacer" />
          <button className="btn ghost small" disabled={!i} aria-label={`照片 ${i + 1} 往前移`} onClick={() => patch({ photos: renumber(c.photos, p.id, -1) })}>↑</button><button className="btn ghost small" disabled={i === c.photos.length - 1} aria-label={`照片 ${i + 1} 往後移`} onClick={() => patch({ photos: renumber(c.photos, p.id, 1) })}>↓</button>
          <button className="btn ghost small" aria-label={`刪除照片 ${i + 1}`} onClick={() => { if (confirm(`刪除照片 ${i + 1}？`)) patch({ photos: c.photos.filter(x => x.id !== p.id) }); }}>刪除</button></div>
          <Text id={at + ".note"} label="說明" value={p.note} set={note => patchPhoto(p.id, { note })} placeholder="例 由東側往西拍，現況種植水稻" />
          <div className="area-fields"><Text id={at + ".taken"} label="拍攝時間" value={p.taken} set={taken => patchPhoto(p.id, { taken })} placeholder="例 2026-10-05 09:30" /><Choice id={at + ".heading"} label="拍攝方向" value={p.heading} empty="未記錄" options={HEADINGS.map(h => [h, h] as const)} set={h => patchPhoto(p.id, { heading: h })} />
            <Text id={at + ".lat"} label="緯度" decimal value={p.lat} set={lat => patchPhoto(p.id, { lat, accuracy: "" })} /><Text id={at + ".lon"} label="經度" decimal value={p.lon} set={lon => patchPhoto(p.id, { lon, accuracy: "" })} /></div>
          <div className="row"><button className="btn ghost small" disabled={!!busy} onClick={() => run("取得位置中…", async () => { const at = await locate(); patchPhoto(p.id, at); return `照片 ${i + 1} 已記錄目前位置，誤差約 ${at.accuracy} 公尺。`; })}>記錄目前位置</button>
            <button className="btn ghost small" disabled={!!busy} onClick={() => run("讀取方位中…", async () => { const h = await heading(); patchPhoto(p.id, { heading: h }); return `照片 ${i + 1} 方向為${h}，請核對。`; })}>讀取手機方位</button>{p.accuracy && <span className="small">誤差約 {p.accuracy} 公尺</span>}</div></div>
      </section>; })}
    </div>
    <section className="area-print survey-print" aria-hidden><p className="print-title">現勘照片紀錄</p><p>案件　{c.title || "—"}　　日期　{cnDate(c.date) || "—"}　　地點　{c.place || "—"}<br />出席人員　{c.people || "—"}<br />{c.note}</p>
      {c.photos.map((p, i) => <figure key={p.id}><img src={p.data} alt="" /><figcaption><strong>照片 {i + 1}</strong>　{p.taken || "時間未記錄"}　方向　{p.heading || "未記錄"}<br />{placeOf(p)}<br />{p.note}</figcaption></figure>)}</section>
  </>;
}
