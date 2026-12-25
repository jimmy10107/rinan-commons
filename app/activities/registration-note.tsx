'use client';
import { useEffect, useState } from 'react';

export function RegistrationNote({day,end}:{day:string;end:string}) {
  const [past,setPast]=useState(day==='2026-12-23');
  useEffect(()=>{
    const cutoff=Date.parse(day+'T'+end+':00+08:00');
    let timer:number;
    const check=()=>{
      window.clearTimeout(timer);
      const remaining=cutoff-Date.now();
      setPast(remaining<=0);
      if(remaining>0)timer=window.setTimeout(check,Math.min(remaining,86400000));
    };
    check();
    window.addEventListener('pageshow',check);
    document.addEventListener('visibilitychange',check);
    return ()=>{
      window.clearTimeout(timer);
      window.removeEventListener('pageshow',check);
      document.removeEventListener('visibilitychange',check);
    };
  },[day,end]);
  return <p>{past?'本場活動已結束，歡迎回顧其他週三場次。':'報名方式與活動異動請查看官方 Facebook、Instagram 公告。'}</p>;
}
