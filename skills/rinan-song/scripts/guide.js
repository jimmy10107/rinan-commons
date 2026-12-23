// Eight-bar rehearsal WAV. 80 BPM at 16 kHz, mono, 16-bit PCM.
function rehearsal(){
  const rate=16000, beat=12000, n=beat*32;
  const view=new DataView(new ArrayBuffer(44+n*2));
  function str(i,s){for(const c of s)view.setUint8(i++,c.charCodeAt(0))}
  const u16=(i,v)=>view.setUint16(i,v,true), u32=(i,v)=>view.setUint32(i,v,true);
  str(0,'RIFF');u32(4,n*2+36);str(8,'WAVEfmt ');u32(16,16);
  u16(20,1);u16(22,1);u32(24,rate);u32(28,rate*2);u16(32,2);u16(34,16);
  str(36,'data');u32(40,n*2);
  const lead=[[60,62,64,67],[69,67,64,62],[64,67,69,67],[65,64,62,60]];
  const chords=[[48,52,55],[45,48,52],[50,53,57],[43,47,50],[48,52,55],[45,48,52],[41,45,48],[48,52,55]];
  const tone=(note,t)=>Math.sin(2*Math.PI*440*2**((note-69)/12)*t/rate);
  for(let i=0;i<n;i++){
    const bar=Math.floor(i/(4*beat)), j=i%(8*beat), k=i%(4*beat);
    const idx=Math.min(3,Math.floor(j/beat)), pos=j-idx*beat;
    const env=Math.min(1,pos/200,((idx===3?2:1)*beat-pos)/900);
    const mel=env>0?0.4*env*tone(lead[Math.floor(bar/2)][idx],pos):0;
    const backing=chords[bar].reduce((s,x)=>s+tone(x,k),0)*0.09*
      Math.min(1,k/300,(4*beat-k)/900)*Math.exp(-k/(3*beat));
    view.setInt16(44+i*2,Math.round(32767*(mel+backing)),true);
  }
  return view.buffer;
}
document.querySelector('#guide').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([rehearsal()],{type:'audio/wav'}));
  a.download='practice.wav';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
