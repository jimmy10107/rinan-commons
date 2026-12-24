// Only the public dictionary entry number leaves the site.
export default async function voice(req,res){
 const id=req.query.id
 if(req.method!=='GET'||typeof id!=='string'||!/^\d{1,5}$/.test(id)||+id>40000)return res.status(400).json([])
 try{
  const r=await fetch('https://sutian.moe.edu.tw/zh-hant/su/'+id+'/',{signal:AbortSignal.timeout(6500),redirect:'error'})
  if(!r.ok)throw Error()
  const html=await r.text(),out=[]
  for(const item of html.split('<li').slice(1)){
   const block=item.split('</li>')[0]
   const h=block.match(/<span class="mb-0">([^<]+)<\/span>/)
   const audio=block.match(/data-src="\/media\/senn\/mp3\/imtong\/leku\/\d+\/(\d+)\.mp3"/)
   if(h&&audio)out.push([h[1],+audio[1]])
  }
  res.setHeader('Cache-Control','public, max-age=86400, s-maxage=604800')
  return res.json(out)
 }catch{return res.status(502).json([])}
}
