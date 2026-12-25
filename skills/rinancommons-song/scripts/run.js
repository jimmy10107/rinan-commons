'use strict'
const fs=require('node:fs'),path=require('node:path'),S=require('./song.js'),{render}=require('./lyrics.js')
function dict(){return JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(__dirname,'dict.gz'))))}
function write(dir,name,score,pcm){
 for(const fmt of ['srt','vtt','lrc'])fs.writeFileSync(path.join(dir,name+'.'+fmt),render(score,'both',fmt))
 fs.writeFileSync(path.join(dir,name+'.ass'),S.ass(score))
 fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(score,null,2))
 if(pcm)fs.writeFileSync(path.join(dir,name+'.wav'),S.wav(pcm))
}
function run(input,dir,args){
 const {rows,issues}=S.prepare(fs.readFileSync(input,'utf8'),dict(),args.includes('--story'))
 fs.mkdirSync(dir)
 fs.writeFileSync(path.join(dir,'lyrics.txt'),rows.map(r=>r.h+'|'+r.t).join('\n'))
 const report={issues,takes:{}}
 for(const name of ['A','B']){
  const {score,pcm}=S.compose(rows,name)
  const flags=S.compare(pcm,score)
  report.takes[name]=flags
  write(dir,name,score,pcm)
  if(flags.length)write(dir,name+'-guide',score,S.repair(pcm,score,flags.map(f=>f.i)))
 }
 if(args.includes('--frames')){
  const data=JSON.parse(fs.readFileSync(args[args.indexOf('--frames')+1],'utf8'))
  const {score,flags,anchors}=S.phonetic(rows,data)
  const units=score.flatMap(r=>r.units)
  report.input={anchors,suspects:flags.map(f=>({...f,...units[f.i]})),longGaps:units.filter((u,i)=>i&&u.s-units[i-1].s>1600).map(u=>u.s)}
  write(dir,'input',score)
 }
 fs.writeFileSync(path.join(dir,'review.json'),JSON.stringify(report,null,2))
 console.log(rows.length+' 句，A、B 試唱與字幕已存入 '+dir)
}
if(require.main===module){
 const [input,out,...args]=process.argv.slice(2)
 if(!out)throw Error('node scripts/run.js lyrics.txt new-folder [--story] [--frames phones.json]')
 run(input,out,args)
}
module.exports={dict,run}
