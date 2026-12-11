'use client';

import { useEffect, useRef, useState } from 'react';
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
  const form = useRef<HTMLDetailsElement>(null);
  const [palette,setPalette]=useState('green');
  const [fullPreview,setFullPreview]=useState(false);
  useEffect(()=>{
    if (!available) return;
    const openEditor=()=>{if(location.hash==='#edit-home' && form.current) form.current.open=true;};
    openEditor();
    window.addEventListener('hashchange',openEditor);
    return ()=>window.removeEventListener('hashchange',openEditor);
  },[available]);
  useEffect(()=>{
    setAvailable(true);
    try {
      if(localStorage.getItem(key+'-palette')==='clay') setPalette('clay');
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
  const template=palette==='clay'?starter.replace('<style>','<style>:root{--paper:#fbf4e9;--ink:#342a22;--accent:#884625}'):starter;
  const html=template.replace(/溪邊手作社|我們把回收的紙，做成可以帶回家的小書。|每週三下午兩點到五點。/g,v=>replacements.get(v)!);
  const [previewUrl,setPreviewUrl]=useState('');
  useEffect(()=>{
    if (!fullPreview) {setPreviewUrl('');return;}
    const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
    setPreviewUrl(url);
    return ()=>URL.revokeObjectURL(url);
  },[fullPreview,html]);
  const complete=draft.every(v=>v.trim());
  if (!available) return null;
  return <details ref={form} className="workbench"><summary>直接在這裡改首頁（手機也可以）</summary>
    <p>填入想公開的三行文字，下方就能預覽。草稿存在這個瀏覽器，共用電腦請使用私密視窗。</p>
    {labels.map((label,i)=><label key={label}>{label}<input value={draft[i]} required aria-invalid={!draft[i].trim()} aria-describedby={!draft[i].trim()?'hint-'+i:undefined} onChange={e=>edit(i,e.target.value)}/>{!draft[i].trim()&&<small id={'hint-'+i}>請填入{label}，下載的首頁才會有這一欄。</small>}</label>)}
    <label>首頁配色<select value={palette} onChange={e=>{
      const value=e.target.value;setPalette(value);
      try {localStorage.setItem(key+'-palette',value);setStatus('已儲存首頁配色。');}
      catch {setStatus('配色已套用，可下載首頁留存。');}
    }}><option value="green">稻葉綠 × 米白</option><option value="clay">陶土棕 × 暖米色</option></select></label>
    <div className={'lesson-example draft-'+palette} aria-label="首頁文字預覽"><small>首頁預覽</small><h4>{draft[0]||'品牌名稱'}</h4><p>{draft[1]}</p><p><strong>開放時間　</strong>{draft[2]}</p></div>
    <details onToggle={e=>setFullPreview(e.currentTarget.open)}><summary>試用完整首頁與按鈕</summary>
      {fullPreview&&previewUrl&&<iframe sandbox="" title="下載成品的實際預覽" src={previewUrl}/>}
    </details>
    {complete?<a className="guide-action" download="index.html" href={'data:text/html;charset=utf-8,'+encodeURIComponent(html)} onClick={()=>setStatus('已送出下載，請在下載清單找 index.html。')}>下載我的首頁</a>:<p>補齊上方三欄即可下載。</p>}
    <p role="status">{status}</p>
  </details>;
}
