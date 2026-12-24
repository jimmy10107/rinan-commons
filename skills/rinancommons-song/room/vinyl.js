// Bundle as an ES module with esbuild. The cover and centre pin remain in the HTML.
import {Scene,OrthographicCamera,CylinderGeometry,ShaderMaterial,Mesh,WebGLRenderer} from 'three'
export function mount(button,press){
 const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2',{alpha:true,antialias:true})
 if(!gl)return
 const renderer=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
 const scene=new Scene(),camera=new OrthographicCamera(-1,1,1,-1,.1,8)
 camera.position.z=3
 const u={phase:{value:0},tilt:{value:0}}
 const material=new ShaderMaterial({uniforms:u,vertexShader:`
 varying vec3 pos;
 void main(){pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,fragmentShader:`
 varying vec3 pos;
 uniform float phase,tilt;
 void main(){
 vec2 p=pos.xz;
 float r=length(p),a=atan(p.y,p.x);
 float shine=pow(abs(cos(a+.68+tilt+.04*sin(phase))),12.);
 float second=pow(abs(cos(a-.79+tilt)),29.);
 float groove=sin(r*400.+.16*cos(a-phase))*.5+.5;
 float grain=fract(sin(dot(floor(p*510.),vec2(127.1,311.7)))*4375.54);
 vec3 color=vec3(.048,.061,.062)+vec3(.34,.36,.36)*(shine+.31*second)*(.53+.47*groove)+.032*grain+.029*groove;
 if(r<.43||abs(r-.66)<.006||abs(r-.84)<.005||r>.969)color*=.53;
 if(abs(r-.424)<.002||abs(r-.972)<.002)color+=.19;
 if(r<.352)discard;
 gl_FragColor=vec4(color,1.);
 }`})
 const disc=new Mesh(new CylinderGeometry(1,1,.05,192),material)
 disc.rotation.x=Math.PI/2;scene.add(disc)
 const still=matchMedia('(prefers-reduced-motion: reduce)')
 let visible=false,frame=0,last=0
 function draw(time=0){
  frame=0
  if(!visible||document.hidden||document.querySelector('dialog[open]'))return
  const running=press.classList.contains('spinning')&&!still.matches
  if(!running||!time||time-last>=40){
   if(running)u.phase.value=time*.001257
   renderer.render(scene,camera);last=time
  }
  // Rotation is handled by the compositor on the paper label.
 }
 function update(){cancelAnimationFrame(frame);draw()}
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;update()}).observe(button)
 new MutationObserver(update).observe(press,{attributes:true,attributeFilter:['class']})
 document.querySelectorAll('dialog').forEach(d=>new MutationObserver(update).observe(d,{attributes:true,attributeFilter:['open']}))
 new ResizeObserver(()=>{const w=Math.min(800,Math.ceil(button.clientWidth*Math.min(2,devicePixelRatio)));renderer.setSize(w,w,false);update()}).observe(button)
 document.addEventListener('visibilitychange',update)
 button.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&!still.matches){u.tilt.value=(e.clientX-button.getBoundingClientRect().left)/button.clientWidth*.6-.3;update()}})
 button.addEventListener('pointerleave',()=>{u.tilt.value=0;update()})
 canvas.addEventListener('webglcontextlost',()=>{visible=false;canvas.remove()})
 button.append(canvas)
}
