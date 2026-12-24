const {parse,render}=require('./lyrics.js'),assert=require('node:assert/strict');
const rows=parse(require('node:fs').readFileSync('examples/demo.txt','utf8'));
assert.equal(rows.length,4);
for(const text of ['', '0|1|a|','0|5|a|b\n4|8|c|d','2|1|a|b'])assert.throws(()=>parse(text));
for(const lang of ['han','tailo','both'])for(const fmt of ['srt','vtt','lrc']){
const s=render(rows,lang,fmt);assert.equal(s.split('\n').filter(x=>fmt==='lrc'?/\].+/.test(x):x.includes(' --> ')).length,4);
assert.equal(s.includes('天光'),lang!=='tailo');assert.equal(s.includes('Thinn'),lang!=='han')}
console.log('OK · 4 cues · 9 formats')
