// Convert a word alignment supplied by the owner. No network or account access.
function fromWords(rows,words){
 const units=rows.flatMap(r=>r.units),starts=[],estimates=[],ends=[]
 let prev=0
 for(const item of words){
  const chars=Array.from(item.word.replace(/[\s\p{P}]+/gu,''))
  if(!chars.length)continue
  const s=Math.round(item.start_s*1000),e=Math.round(item.end_s*1000)
  if(item.success===false||!Number.isFinite(s+e)||s<prev||e-s<chars.length*20)throw Error('時間碼重疊或辨識失敗，請核對來源')
  prev=e
  chars.forEach((c,i)=>{
   if(units[starts.length]?.char!==c)throw Error('時間碼與歌詞不同，停止套用。')
   if(chars.length>1)estimates.push(starts.length)
   starts.push(Math.round(s+(e-s)*i/chars.length))
   ends.push(Math.round(s+(e-s)*(i+1)/chars.length))
  })
 }
 if(starts.length!==units.length)throw Error('缺少歌詞時間碼')
 let k=0
 return rows.map(r=>{
  const mapped=r.units.map((u,i)=>{
   const n=k++
   return {...u,s:starts[n],e:i<r.units.length-1?starts[n+1]:ends[n],estimated:estimates.includes(n)}
  })
  return {...r,units:mapped,s:mapped[0].s,e:mapped.at(-1).e}
 })
}
if(typeof module!=='undefined')module.exports=fromWords
