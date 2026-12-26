import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { clearApp, setShared, useShelf } from "../lib/library";

export function Privacy(){
  const {shared}=useShelf();
  const nav=useNavigate();
  const [msg,show]=useState("");
  return <span className="privacy-tools">
    <button aria-pressed={shared} onClick={()=>{
      if(shared&&!confirm("離開共用模式會捨棄暫存，並恢復這個瀏覽器原有的收藏及偏好。")) return;
      show(setShared(!shared)?(!shared?"這個分頁暫停記錄，重新整理會捨棄暫存。":"已恢復個人模式。"):"此瀏覽器不允許儲存模式，重新整理後請再確認。");
    }}>共用電腦{shared?" ✓ 已開啟":"模式"}</button>
    <button onClick={()=>{
      if(!confirm("將刪除此瀏覽器的本站收藏、選取、最近瀏覽及縣市偏好，並回首頁。瀏覽器歷史與已下載檔案需另行清理。"))return;
      show(clearApp()?"已清除本站紀錄與偏好。":"無法存取本機儲存空間，請檢查瀏覽器設定。");
      nav("/",{replace:true,state:{reset:Date.now()}});
    }}>清除本站紀錄</button>
    <span role="status">{msg}</span>
  </span>;
}
