const {parse,render}=require('./lyrics.js'),assert=require('node:assert/strict');
const fs=require('node:fs');
const rows=parse(fs.readFileSync('examples/rinan.txt','utf8'));
assert.equal(rows.length,48);
assert.equal(rows.filter(r=>r.h.startsWith('走傱')).length,6);
assert.match(rows[20].h,/廟堂/);
assert.match(rows[18].h,/田裡/);
assert.match(rows[34].h,/田來/);
for(const x of ['', '0|5|一|','0|0|一|it','1|4|一|it\n3|8|二|jī','-1|1|一|it','0|1|<b>|it'])
  assert.throws(()=>parse(x));
for(const l of ['han','tailo','both'])for(const f of ['srt','vtt','lrc']){
  const s=render(rows,l,f);
  assert.equal(s,fs.readFileSync('tracks/'+l+'.'+f,'utf8'));
  assert.equal(s.split('\n').filter(x=>f==='lrc'?/\].+/.test(x):x.includes(' --> ')).length,48);
  assert.equal(s.includes('Ji̍t-lâm'),l!=='han');
  assert.equal(s.includes('日南'),l!=='tailo');
}
assert.match(render(rows,'both','vtt'),/^WEBVTT\n\n1\n00:00:14.441 --> 00:00:17.793/);
assert.match(render(parse('3600001|3600010|一|it'),'han','srt'),/01:00:00,001/);
console.log('OK');
