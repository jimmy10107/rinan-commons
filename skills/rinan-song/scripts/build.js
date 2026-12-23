const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const sample=read('examples/rinan.txt').replaceAll('&','&amp;').replaceAll('<','&lt;');
fs.writeFileSync('studio.html',read('scripts/studio.tpl').replace('SAMPLE',()=>sample).replace('ENGINE',()=>read('scripts/lyrics.js')+'\n'+read('scripts/guide.js')));
