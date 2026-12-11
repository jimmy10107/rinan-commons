'use client';

import { useEffect, useState } from 'react';
import { starter } from './starter';

const defaults = ['溪邊手作社','我們把回收的紙，做成可以帶回家的小書。','每週三下午兩點到五點。'];
const labels = ['品牌名稱','一句話介紹','開放時間'];
const key = 'rinan-guide-draft-v1';
function escape(value: string) {
  return value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
}
export function Workbench() {
  const [draft,setDraft]=useState(defaults);
  const [status,setStatus]=useState('');
  const [available,setAvailable]=useState(false);
  useEffect(()=>{
    setAvailable(true);
    try {
      const saved: unknown=JSON.parse(localStorage.getItem(key)||'null');
      if(Array.isArray(saved)&&saved.length===3&&saved.every(v=>typeof v==='string')){
        setDraft(saved);setStatus('已接續這部裝置的草稿。');
      }
    } catch { /* Editing still works without storage. */ }
  },[]);
  function edit(i: number,value: string) {
    const updated=draft.map((v,n)=>n===i?value:v);
    setDraft(updated);
    try {localStorage.setItem(key,JSON.stringify(updated));setStatus('草稿已存在這部裝置。');}
    catch {setStatus('瀏覽器無法保存草稿，請下載首頁留存。');}
  }
  const replacements=new Map(defaults.map((v,i)=>[v,escape(draft[i].trim())]));
  const html=starter.replace(/溪邊手作社|我們把回收的紙，做成可以帶回家的小書。|每週三下午兩點到五點。/g,v=>replacements.get(v)!);
  const complete=draft.every(v=>v.trim());
  if (!available) return null;
  return <details className="workbench"><summary>直接在這裡改首頁（手機也可以）</summary>
    <p>填入想公開的三行文字，下方就能預覽。草稿存在這個瀏覽器，共用電腦請使用私密視窗。</p>
    {labels.map((label,i)=><label key={label}>{label}<input value={draft[i]} required aria-invalid={!draft[i].trim()} aria-describedby={!draft[i].trim()?'hint-'+i:undefined} onChange={e=>edit(i,e.target.value)}/>{!draft[i].trim()&&<small id={'hint-'+i}>請填入{label}，下載的首頁才會有這一欄。</small>}</label>)}
    <div className="lesson-example" aria-label="首頁文字預覽"><small>首頁預覽</small><h4>{draft[0]||'品牌名稱'}</h4><p>{draft[1]}</p><p><strong>開放時間　</strong>{draft[2]}</p></div>
    {complete?<a className="guide-action" download="index.html" href={'data:text/html;charset=utf-8,'+encodeURIComponent(html)} onClick={()=>setStatus('已送出下載，請在下載清單找 index.html。')}>下載我的首頁</a>:<p>補齊上方三欄即可下載。</p>}
    <p role="status">{status}</p>
  </details>;
}
