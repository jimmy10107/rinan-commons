function syncURL(){
 if(current.user||current.synthetic||!/^\d+$/.test(current[0]))return
 const key='tc-'+current[0]
 $('joinRide').href='/bike/team?route='+key
 $('backRoute').href='/bike/'+key+(current[6].length>1?'?part='+(idx+1):'')
 try{localStorage.setItem('bikeLastCity',JSON.stringify(key));localStorage.setItem('bikeLast',JSON.stringify(key))}catch{}
 history.replaceState(null,'','/bike/tools?route='+key+'&view='+tab+'&part='+(idx+1))
}
function namePoints(){
 const a=line[0],loop=dist(a,line.at(-1))<.08
 const b=loop?line[ds.findIndex(d=>d>=len/2)]:line.at(-1)
 const source=(current[6].length===1&&current[3]||current[1])+'（第 '+(idx+1)+' 段起點）'
 const dest=loop?current[1]+'（中途折返）':(current[6].length===1&&current[4]||current[1])+'（第 '+(idx+1)+' 段終點）'
 pointsP[source]=a.slice(0,2);pointsP[dest]=b.slice(0,2)
 $('fromP').dataset.auto='1';$('fromP').value=source;$('toP').value=dest
 clear('routeP')
}
function setEnd(k,i,n){
 const prev=val(k),xy=coordP(i),other=valCoordP(k==='fromP'?'toP':'fromP')
 if(other&&dist(xy,other)<.015)return toast('地點重複或太接近，請另選位置。')
 const label=i.label+'（附近 '+Math.round(i.pos*1000)+' 公尺處）'
 pointsP[label]=xy;$(k).value=label;$('fromP').dataset.auto='0';hubGo('routeBox')
 let box=clear('routeP');el('span',box,'已設為'+n+'：'+i.label+'　');button(box,'復原',()=>{$(k).value=prev;txt('routeP','已復原')})
}
for(const id of ['fromP','toP'])$(id).addEventListener('input',()=>{$('fromP').dataset.auto='0'})
$('wait5').remove()
document.querySelector('main').hidden=false
const queryCity=new URLSearchParams(location.search),viewCity=queryCity.get('view')
const chosenCity=routes.find(q=>!q.user&&'tc-'+q[0]===queryCity.get('route'))||routes.find(q=>q[0]==='1220')
choose(chosenCity,clamp((parseInt(queryCity.get('part'))||1)-1,0,chosenCity[6].length-1))
$('useLine').onclick=namePoints
namePoints()
show(['0','1','2','3','5','6','7','8'].includes(viewCity)?+viewCity:8)
if(viewCity==='plan'||viewCity==='weather')requestAnimationFrame(()=>hubGo(viewCity==='plan'?'routeBox':'weather5'))
async function customRoads(){
 if(!graph&&!$('makeP').disabled)await loadRoads5()
 if(graph){txt('routeP','計算中…');setTimeout(planP,30)}
 else $('makeP').onclick=customRoads
}
$('makeP').onclick=customRoads
$('actions5').firstElementChild.onclick=()=>{hubGo('routeBox');customRoads()}
if(viewCity==='plan')customRoads()
refresh5('refresh')
