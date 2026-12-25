'use strict'
// Optional FFmpeg bridge for recordings and Suno timing exports.
const S=require('./song'),fs=require('node:fs'),path=require('node:path')
const {dict}=require('./run'),{render}=require('./lyrics'),fromWords=require('./provider')
const [lyrics,wav,out,info]=process.argv.slice(2)
if(!out)throw Error('node scripts/audio.js lyrics.txt recording.mp3 new-folder [phones-or-words.json]')
const input=fs.readFileSync(lyrics,'utf8'),{rows}=S.prepare(input,dict())
const raw=require('node:child_process').execFileSync('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file,pipe','-i',path.resolve(wav),'-t','481','-ac','1','-ar','16000','-f','f32le','-'],{maxBuffer:32*1024*1024})
const pcm=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4)
if(pcm.length>S.rate*480||pcm.length<6400)throw Error('錄音限 0.4 秒至 8 分鐘')
let score,flags,method
if(info){
 const data=JSON.parse(fs.readFileSync(info,'utf8'))
 if(data.words){score=fromWords(rows,data.words);method='逐詞時間，合併字推估'}
 else{
  if(Math.abs(data.duration-pcm.length/16)>250)throw Error('音檔與音素時間長度不同')
  ;({score,flags}=S.phonetic(rows,data));method='音素推估'
 }
}else{score=S.detect(rows,pcm);method='聲音起點推估'}
if(score.at(-1).e>pcm.length/16+1)throw Error('時間超出音檔')
flags=flags||S.compare(pcm,score)
const units=score.flatMap(r=>r.units)
fs.mkdirSync(out)
const write=(name,value)=>fs.writeFileSync(path.join(out,name),value,{flag:'wx'})
write('input.ass',S.ass(score))
for(const fmt of ['srt','vtt','lrc'])write('input.'+fmt,render(score,'both',fmt))
const report={method,score,suspects:flags.map(f=>({...f,...units[f.i]}))}
if(flags.length){
 const guide=S.repair(pcm,score,flags.map(f=>f.i))
 write('guide-only.wav',S.wav(guide))
 report.note='試改會以合成音取代整字（含伴奏），僅供回聽。'
}
write('review.json',JSON.stringify(report,null,2))
console.log(units.length+' 字，'+flags.length+' 處待聽。')
