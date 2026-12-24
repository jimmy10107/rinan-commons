'use strict'
const {strict:assert}=require('node:assert'),fs=require('node:fs')
const S=require('../scripts/song'),dict=require('../scripts/run').dict(),fromWords=require('../scripts/provider')
const src=fs.readFileSync('examples/umbrella.txt','utf8').trim()
const {rows}=S.prepare(src,dict)
assert.equal(rows.length,4)
assert.equal(rows[0].t,'hué tshia kàu tsām hōo iáu leh lo̍h')
assert.equal(rows[1].units[2].tl,'the̍h')
assert.equal(S.prepare('這杯茶',dict).rows[0].t,'tsit pue tê')
for(const story of ['阿母提傘到火車站接我','在夜市收攤留一張椅子','離開臺北回家陪爸爸','海邊的風吹來，想著阿母'])assert.equal(S.prepare(story,dict,true).rows.length,4)
for(const input of ['','abc','唱歌|á','食|<b>','咱|123'])assert.throws(()=>S.prepare(input,dict))
assert.throws(()=>S.detect(rows,new Float32Array(160000)))
assert.throws(()=>fromWords(rows,[{word:'風',start_s:1,end_s:2}]))
let n=0,got=0,corrected=0,falseHits=0
for(const id of ['A','B']){
 const v=S.compose(rows,id),a=S.ass(v.score),base=v.score.flatMap(r=>r.units)
 assert.equal((a.match(/\\kf/g)||[]).length,58)
 const scan=S.detect(rows,v.pcm)
 assert.ok(scan.flatMap(r=>r.units).every((u,i)=>Math.abs(u.s-base[i].s)<130))
 const clean=S.compare(v.pcm,scan)
 assert.equal(clean.length,0)
 for(const i of [9,10,12,14,20,25,28]){
  const changed=structuredClone(rows);changed.flatMap(r=>r.units)[i].tl=i===25?'á':'bí'
  const x=S.compose(changed,id),score=S.detect(rows,x.pcm),flags=S.compare(x.pcm,score)
  n++;falseHits+=flags.filter(f=>f.i!==i).length
  if(flags.some(f=>f.i===i)){
   got++
   const fixed=S.repair(x.pcm,score,[i]),u=score.flatMap(r=>r.units)[i]
   assert.deepEqual(fixed.slice(0,u.s*16),x.pcm.slice(0,u.s*16))
   assert.deepEqual(fixed.slice(u.e*16),x.pcm.slice(u.e*16))
   if(!S.compare(fixed,score).some(f=>f.i===i))corrected++
  }
 }
}
assert.ok(got>=6&&corrected>=6)
console.log(JSON.stringify({trials:n,detected:got,afterRepairNoFlag:corrected,falseHits}))
