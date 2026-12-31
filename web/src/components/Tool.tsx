import { useState, type ReactNode } from "react";
import { download, today } from "../lib/caseFile";

export function Text({ id, label, value, set, placeholder, type, decimal, rows, bad }: { id: string; label: string; value: string; set: (v: string) => void; placeholder?: string; type?: string; decimal?: boolean; rows?: number; bad?: boolean }) {
  const common = { id, value, placeholder, maxLength: type ? undefined : 2000, "aria-invalid": bad || undefined };
  return <div><label htmlFor={id}>{label}</label>{rows ? <textarea {...common} rows={rows} onChange={e => set(e.target.value)} />
    : <input {...common} type={type} inputMode={decimal ? "decimal" : undefined} autoComplete="off" onChange={e => set(e.target.value)} />}</div>;
}
export function Choice({ id, label, value, set, options, empty }: { id: string; label: string; value: string; set: (v: string) => void; options: (readonly [string, string])[]; empty?: string }) {
  return <div><label htmlFor={id}>{label}</label><select id={id} value={value} onChange={e => set(e.target.value)}>{empty !== undefined && <option value="">{empty}</option>}{options.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>;
}
export function FileButton({ label, accept, on, capture, multiple, main }: { label: string; accept: string; on: (files: File[]) => void; capture?: boolean; multiple?: boolean; main?: boolean }) {
  return <label className={(main ? "btn" : "btn ghost small") + " area-file"}>{label}<input type="file" accept={accept} multiple={multiple} capture={capture ? "environment" : undefined}
    onChange={e => { const f = Array.from(e.target.files || []); e.target.value = ""; if (f.length) on(f); }} /></label>;
}
export type Message = { text: string; bad?: boolean };
export const Notice = ({ msg }: { msg: Message }) => <p role={msg.bad ? "alert" : "status"} className={msg.bad ? "callout danger" : "small"}>{msg.text}</p>;

/** 各工具共用的案件檔操作。內容只存在分頁記憶體。 */
export function CaseBar<T>({ store, file, pack, open, sample, print, children }: {
  store: { get: () => T; set: (v: T) => void; clear: () => void; isBlank: (v: T) => boolean }; file: string; pack: (v: T) => string; open: (text: string) => T; sample?: () => T; print?: string; children?: ReactNode;
}) {
  const [msg, setMsg] = useState<Message>({ text: "" });
  const ok = () => store.isBlank(store.get()) || confirm("目前的內容會被取代，且無法復原。要繼續嗎？");
  return <><div className="row research-tools">
    {sample && <button className="btn ghost small" onClick={() => { if (ok()) { store.set(sample()); setMsg({ text: "已載入虛構範例。" }); } }}>載入虛構範例</button>}
    <FileButton label="開啟案件檔" accept=".json,application/json" on={async ([f]) => {
      try {
        if (f.size > 200_000_000) throw new Error("檔案過大");
        const next = open(await f.text());
        if (ok()) { store.set(next); setMsg({ text: "已開啟案件檔。" }); }
      } catch (e) { setMsg({ text: `無法開啟：${(e as Error).message}。目前內容未變更。`, bad: true }); }
    }} />
    <button className="btn ghost small" onClick={() => { download(`${file}_${today()}.json`, pack(store.get())); setMsg({ text: "已存成案件檔。檔案含所填內容，請依機關規定保管。" }); }}>存成案件檔</button>
    {print && <button className="btn ghost small" onClick={() => window.print()}>{print}</button>}
    {children}
    <button className="btn ghost small" onClick={() => { if (store.isBlank(store.get()) || confirm("清除全部內容？清除後無法復原。")) { store.clear(); setMsg({ text: "已清除暫存。" }); } }}>清除暫存</button>
  </div><Notice msg={msg} /></>;
}
export const Memory = ({ children }: { children?: ReactNode }) => <div className="callout"><strong>試辦階段請用虛構案件。</strong>內容只在這個分頁的記憶體，不上傳，也不存入瀏覽器。重新整理或關閉分頁就會消失，需要保留請存成案件檔。{children}</div>;
