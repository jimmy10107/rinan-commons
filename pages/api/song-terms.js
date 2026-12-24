// Only the explicit short Han query is sent. Do not forward cookies or article text.
export default async function terms(req,res){
 const word=req.query.q
 if(req.method!=='GET'||typeof word!=='string'||!/^\p{Script=Han}{1,10}$/u.test(word))return res.status(400).json({error:'限一至十個漢字'})
 try{
  const url=new URL('https://tggl.naer.edu.tw/corpora')
  url.search=new URLSearchParams({text:word,type:'kanji',comparison:'normal',category:'corpus'})
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(8500)})
  if(!response.ok)throw Error()
  const html=await response.text()
  const count=html.match(/<span>」 有<\/span>\s*<span>([\d,]+)<\/span>\s*<span>筆。/)
  if(!count)throw Error()
  const terms=[...html.matchAll(/href="\/corpora\?text=[^"]*?type=kanji">([\p{Script=Han}]{1,15})<\/a>/gu)].map(m=>m[1])
  res.setHeader('Cache-Control','public, s-maxage=86400, stale-while-revalidate=86400')
  return res.json({count:count[1],terms:[...new Set(terms)].filter(t=>t!==word).slice(0,6)})
 }catch{return res.status(502).json({error:'沒有取得國教院回覆'})}
}
