"use client";
import { useEffect, useRef, useState } from "react";

export function ScanBook({ onCode }: { onCode:(code:string)=>void }) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const latest = useRef(onCode);
  useEffect(()=>{latest.current=onCode},[onCode]);
  useEffect(()=>{
    if (!active) return;
    let stopped=false, stream:MediaStream|undefined, timer=0;
    async function scan() {
      try {
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
        if(stopped){stream.getTracks().forEach(t=>t.stop());return;}
        const element=video.current!;
        element.srcObject=stream;
        await element.play();
        const decode=(await import("jsqr")).default;
        const canvas=document.createElement("canvas");
        const ctx=canvas.getContext("2d",{willReadFrequently:true})!;
        async function frame(){
          if(stopped)return;
          if(element.videoWidth){
            canvas.width=Math.min(640,element.videoWidth);
            canvas.height=Math.round(canvas.width*element.videoHeight/element.videoWidth);
            ctx.drawImage(element,0,0,canvas.width,canvas.height);
            const img=ctx.getImageData(0,0,canvas.width,canvas.height);
            const code=decode(img.data,img.width,img.height)?.data.trim();
            if(code){
              const id=code.match(/(?:^|#)(book-\d{3,})$/i)?.[1];
              if(id || /^[\da-f]{8}$/i.test(code)){latest.current(id?.toLowerCase()||code);setActive(false);return;}
              setError("這個 QR 碼不是館藏連結或借閱碼，請換面掃描或輸入書名。");
            }
          }
          if(!stopped)timer=window.setTimeout(frame,200);
        }
        await frame();
      } catch {if(!stopped){setError("無法開啟相機，請允許相機權限，或輸入借閱碼。");setActive(false);}}
    }
    void scan();
    return ()=>{stopped=true;clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());};
  },[active]);
  return <div><button type="button" onClick={()=>{setError("");setActive(!active)}}>{active?"關閉相機":"掃描館藏 QR 碼"}</button>
    {active&&<video ref={video} muted playsInline style={{width:"100%",maxWidth:400}}/>}{error&&<p role="status">{error}</p>}</div>;
}

type Catalog = {id:string;title:string;roomOnly:boolean};
export function CatalogPolicies({load,save}:{load:()=>Promise<Catalog[]>; save:(ids:string[],roomOnly:boolean)=>Promise<unknown>}){
  const [books,setBooks]=useState<Catalog[]>([]),[query,setQuery]=useState(""),[ids,setIds]=useState<string[]>([]),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
  async function open(){try{setBooks(await load())}catch{setMsg("無法取得館藏，請重新開啟。")}}
  async function apply(policy:boolean){setBusy(true);try{await save(ids,policy);setMsg("已更新 "+ids.length+" 本館藏");setIds([]);await open()}catch{setMsg("儲存失敗，請重新確認館藏。")}finally{setBusy(false)}}
  return <details onToggle={e=>{if(e.currentTarget.open)void open()}}><summary>館藏外借資格</summary><input type="search" aria-label="篩選館藏" placeholder="書名或館藏編號" value={query} onChange={e=>setQuery(e.target.value)}/>
    <fieldset disabled={busy} style={{maxHeight:260,overflow:"auto"}}>{books.filter(b=>(b.id+b.title).includes(query)).map(b=><label key={b.id} style={{display:"block"}}><input type="checkbox" checked={ids.includes(b.id)} onChange={e=>setIds(e.target.checked?[...ids,b.id]:ids.filter(id=>id!==b.id))}/>{b.id} {b.title} · {b.roomOnly?"限館內閱讀":"可外借"}</label>)}</fieldset>
    <p>已選 {ids.length} 本</p>{[true,false].map(p=><button key={String(p)} type="button" disabled={busy||!ids.length} onClick={()=>apply(p)}>{p?"設為限館內閱讀":"設為可外借"}</button>)}<p role="status">{msg}</p></details>;
}

type RecordRow={title:string;borrowed_at:string;returned_at:string|null;due_at:string;overdue?:number};
function localDay(date:string){return new Date(Date.parse(date.includes("T")?date:date.replace(" ","T")+"Z")+28800000).toISOString().slice(0,10)}
export function Metrics({loans}:{loans:RecordRow[]}){
 const [month,setMonth]=useState(()=>localDay(new Date().toISOString()).slice(0,7));
 const borrowed=loans.filter(r=>localDay(r.borrowed_at).startsWith(month));
 const returned=loans.filter(r=>r.returned_at&&localDay(r.returned_at).startsWith(month));
 const timely=returned.filter(r=>localDay(r.returned_at!)<=localDay(r.due_at)).length;
 const counts=new Map<string,number>();for(const r of borrowed)counts.set(r.title,(counts.get(r.title)||0)+1);
 return <details><summary>借閱營運統計</summary><label>統計月份 <input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>
 <p>當月借出 {borrowed.length} 冊次 · 當月歸還 {returned.length} 冊次 · 準時歸還率 {returned.length?Math.round(100*timely/returned.length)+"%":"—"}（{timely}／{returned.length}）</p><p>目前逾期未還 {loans.filter(r=>r.overdue).length} 冊。準時以臺灣日期及最終到期日計算。</p>
 <strong>當月熱門書</strong><ol>{[...counts].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,n])=><li key={name}>{name} · {n} 次</li>)}</ol></details>;
}
