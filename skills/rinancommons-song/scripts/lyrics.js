'use strict';
// UTF-8. All timing decisions use integer milliseconds.
function parse(text) {
  let last = 0;
  if (!text.trim()) throw Error('請先填入歌詞');
  return text.trim().split(/\r?\n/).map((line,i)=>{
    const fields = line.split('|').map(x=>x.trim());
    const [a,b,h,t] = fields, s=Number(a), e=Number(b);
    const fail=msg=>{throw Error('第 '+(i+1)+' 行 · '+msg)};
    if(fields.length!==4)fail('請用三個半形 | 分出四欄');
    if(!h||!t)fail('請填寫漢字和臺羅');
    if(!/^\d+$/.test(a)||!/^\d+$/.test(b))fail('時間請填整數毫秒');
    if(s<last)fail('起點早於上一句結束，請改為 '+last+' 或更晚');
    if(e<=s)fail('結束時間必須晚於起點');
    if(e>=360000000)fail('時間需小於 100 小時');
    if(/[<>\[\]\x00-\x1f]|-->/.test(h+t))
      fail('請移除尖括號、方括號或控制字元');
    last=e;
    return {s,e,h,t};
  });
}
const pad=(v,n=2)=>String(v).padStart(n,'0');
function clock(ms,fmt){
  const m=Math.floor(ms/60000), sec=pad(Math.floor(ms/1000)%60);
  if(fmt==='lrc') return '['+pad(m)+':'+sec+'.'+pad(ms%1000,3)+']';
  return pad(Math.floor(m/60))+':'+pad(m%60)+':'+sec+
    (fmt==='srt'?',':'.')+pad(ms%1000,3);
}
function render(rows,lang,fmt){
  let out=fmt==='vtt'?'WEBVTT\n\n':'';
  const at=x=>clock(x,fmt);
  rows.forEach(({s,e,h,t},i)=>{
    const words=lang==='han'?h:lang==='tailo'?t:h+(fmt==='lrc'?' ／ ':'\n')+t;
    if(fmt==='lrc'){
      out+=at(s)+words+'\n';
      if(rows[i+1]?.s!==e) out+=at(e)+'\n';
    }else{
      const safe=fmt==='vtt'?words.replaceAll('&','&amp;'):words;
      out+=(i+1)+'\n'+at(s)+' --> '+at(e)+'\n'+safe+'\n\n';
    }
  });
  return out;
}
const langs=['han','tailo','both'], formats=['srt','vtt','lrc'];
if(typeof document==='undefined'){
  module.exports={parse,render};
  if(require.main===module){
    const fs=require('node:fs'), path=require('node:path');
    const [src,dir]=process.argv.slice(2);
    if(!src||!dir) throw Error('node scripts/lyrics.js examples/demo.txt new-folder');
    const rows=parse(fs.readFileSync(src,'utf8'));
    fs.mkdirSync(dir);
    for(const l of langs) for(const f of formats)
      fs.writeFileSync(path.join(dir,l+'.'+f),render(rows,l,f));
    console.log(rows.length+' cues × 9 files');
  }
}else{
  const el=id=>document.getElementById(id);
  const audio=el('audio'), box=el('box'), status=el('status');
  let rows=[],url;
  function check(){
    try{
      rows=parse(box.value);
      status.textContent=rows.length+' 句 · '+(rows.at(-1).e/1000)+' 秒結束';
      if(audio.duration && rows.at(-1).e>audio.duration*1000)
        throw Error('字幕超過音檔長度，請檢查末句');
    }catch(e){rows=[]; status.textContent=e.message}
    el('save').disabled=!rows.length;
    el('lines').replaceChildren(...rows.map((r,i)=>{
      const b=document.createElement('button'); b.textContent=(i+1)+' '+r.h;
      b.onclick=()=>{if(!audio.src)loadSample();audio.currentTime=r.s/1000;start()};
      return b;
    }));
    show();
  }
  function show(){
    const now=Math.round(audio.currentTime*1000);
    el('time').textContent=now+' ms';
    const r=rows.find(x=>x.s<=now&&now<x.e);
    Array.from(el('lines').children).forEach((b,i)=>b.classList.toggle('current',rows[i]===r));
    el('cue').textContent=r?r.h+'\n'+r.t:'♪';
  }
  function start(){audio.play().catch(()=>el('source').textContent='請重新選音檔，並按播放')}
  function loadSample(){
    if(url)URL.revokeObjectURL(url);
    audio.src=url=URL.createObjectURL(new Blob([rehearsal()],{type:'audio/wav'}));
    el('source').textContent='練習伴奏 · 24 秒';el('file').value='';
  }
  el('practice').onclick=()=>{loadSample();start()};
  el('file').onchange=e=>{
    const f=e.target.files[0]; if(!f)return;
    if(url) URL.revokeObjectURL(url);
    audio.src=url=URL.createObjectURL(f);el('source').textContent=f.name;
  };
  audio.ontimeupdate=show;
  audio.onloadedmetadata=check;
  box.oninput=check;
  el('jump').onclick=()=>{if(!audio.src)loadSample();if(rows.length)audio.currentTime=rows[0].s/1000};
  function save(name,text){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    link.download=name; link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  el('backup').onclick=()=>save('draft.txt',box.value);
  el('save').onclick=()=>{
    check();if(!rows.length)return;
    const l=el('lang').value,f=el('fmt').value;
    save(l+'.'+f,render(rows,l,f));
  };
  check();
}
