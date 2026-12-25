export function activateSchedule(root: HTMLElement, now:()=>number=Date.now) {
  const entries=Array.from(root.querySelectorAll<HTMLDetailsElement>('.rn-event')).map(node=>({
    node, from:Date.parse(node.dataset.day+'T'+node.dataset.start+':00+08:00'),
    to:Date.parse(node.dataset.day+'T'+node.dataset.end+':00+08:00')
  }));
  const feature=root.querySelector<HTMLElement>('.rn-feature')!;
  const label=feature.querySelector<HTMLElement>('[data-when]')!;
  const title=feature.querySelector<HTMLElement>('[data-headline]')!;
  const caption=feature.querySelector<HTMLElement>('[data-info]')!;
  const desc=feature.querySelector<HTMLElement>('[data-description]')!;
  const next=feature.querySelector<HTMLAnchorElement>('[data-next]')!;
  const baseLink=next.getAttribute('href')!;
  const digits=feature.querySelector<HTMLElement>('.rn-split')!;
  const format=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'long',day:'numeric',weekday:'short'});
  let last='';
  function refresh(){
    const time=now();
    const current=entries.find(entry=>time<entry.to);
    const live=!!current && current.from<=time;
    const state=current?current.node.id+(live?'now':'soon'):'archive';
    if(last===state)return;
    last=state;
    entries.forEach(entry=>{
      const flag=entry===current?(live?'進行中':'下一場'):time>=entry.to?'已結束':'';
      entry.node.dataset.status=entry===current?'current':time>=entry.to?'past':'later';
      entry.node.querySelector<HTMLElement>('[data-state-label]')!.textContent=flag;
    });
    if(!current){
      label.textContent='冬季週三活動';title.textContent='本季已結束';
      caption.textContent='2026 年 12 月至 2027 年 2 月';desc.textContent='回顧七個週三晚上，從聖誕同樂會到真人圖書館。';
      digits.hidden=true;next.dataset.rinanControl='winter-recap';
      next.textContent='回顧全部場次';next.setAttribute('href',baseLink);return;
    }
    const e=current.node, day=e.dataset.day!, start=e.dataset.start!;
    const name=e.querySelector('strong')!.textContent!;
    next.dataset.rinanControl='winter-next';
    label.textContent=live?'正在進行':'下一場';
    title.textContent=name;
    const clock=document.createElement('span');
    clock.textContent=start+'–'+e.dataset.end;
    caption.replaceChildren(format.format(current.from)+'　',clock);
    desc.textContent=e.querySelector('.rn-fold p+p')!.textContent;
    next.setAttribute('href',e.querySelector('a.rn-link')!.getAttribute('href')!);
    next.textContent='看這場的詳情';
    const text=day.slice(5,7)+'月'+day.slice(8)+'日'+start;
    digits.hidden=false;
    Array.from(digits.children).forEach((n,i)=>{n.textContent=text[i]});
  }
  const openHash=()=>{
    const row=entries.find(x=>'#'+x.node.id===location.hash);
    if(row)row.node.open=true;
  };
  refresh();openHash();
  const timer=window.setInterval(refresh,15000);
  window.addEventListener('hashchange',openHash);
  window.addEventListener('pageshow',refresh);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{window.clearInterval(timer);window.removeEventListener('hashchange',openHash);window.removeEventListener('pageshow',refresh);document.removeEventListener('visibilitychange',refresh);};
}
