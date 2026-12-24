import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
const site=existsSync('public/bike')?'public/bike':'bike'
const root=site+'/r05/pilot/'
const data=JSON.parse(readFileSync(root+'field.json'))
test('navigation and source attribution',()=>{
 const home=readFileSync(site+'/index.html','utf8')
 assert.ok(readFileSync(root+'index.html','utf8').includes('<base href="/bike/r05/pilot/">'))
 for(const id of ['#r05','#station500','#nine','pilot/?buildings=1'])assert.ok(home.includes(id))
 for(const file of ['index.html','world.js','pilot.js','stream.js','motion.js','detail.js'])assert.ok(existsSync(root+file))
 assert.equal(JSON.parse(readFileSync(root+'sources.json')).coordinates.epsg,3826)
})
test('station survey strip includes 500 continuous metres and a lookahead',()=>{
 let length=0,max=0
 for(let i=1;i<=500;i++){
  const [x,z,y]=data.route[i],[a,b,h]=data.route[i-1]
  const step=Math.hypot(x-a,z-b)
  assert.ok(step>.97&&step<1.03)
  length+=step;max=Math.max(max,Math.abs(y-h))
 }
 assert.ok(Math.abs(length-500)<.2);assert.ok(max<.1);assert.equal(data.route.length,511)
 assert.deepEqual(data.splits.map(s=>s[1]),[8,13,8])
 assert.ok(data.roads.length>30&&data.trees.length>250)
 assert.equal(data.grid.length,81*81)
 assert.ok(data.grid.every(Number.isFinite))
})
