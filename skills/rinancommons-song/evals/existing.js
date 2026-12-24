// Use official lyrics as text only. Timing references are held out until scoring.
'use strict'
const {readFileSync:read}=require('node:fs'),S=require('../scripts/song'),dict=require('../scripts/run').dict()
const html=read(process.argv[2],'utf8')
const source=key=>JSON.parse(html.split('const '+key+'=')[1].split(';')[0])
for(const [i,key] of ['train','sit'].entries()){
 const rows=S.prepare(source('books')[key].map(r=>r.slice(2).join('|')).join('\n'),dict).rows
 const {score,flags,anchors}=S.phonetic(rows,JSON.parse(read(process.argv[3+i],'utf8')))
 const u=score.flatMap(r=>r.units),beats=source('beats')[key].flat()
 if(beats.length!==u.length)throw Error('歌詞字數已變動')
 const errors=u.map((x,i)=>Math.abs(x.s-beats[i])).sort((a,b)=>a-b)
 const quantile=f=>errors[Math.floor(errors.length*f)]
 console.log({key,lines:score.length,units:u.length,anchors,medianMs:quantile(.5),p90Ms:quantile(.9),maxMs:errors.at(-1),within200ms:errors.filter(e=>e<=200).length,review:flags.map(f=>[u[f.i].char,u[f.i].s])})
}
