import { exportFile, formats, type DocumentEntry, type Format } from "../lib/word";

export default function Exports({entries,version,name}:{entries:DocumentEntry[];version:string;name:string}){
  return <div className="chips no-print">{(Object.keys(formats) as Format[]).map(f=>
    <button key={f} className="chip" onClick={()=>exportFile(entries,f,version,name)}>{formats[f]}</button>)}</div>;
}
