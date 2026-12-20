import {useEffect,useRef} from 'react';

// A small procedural silk field. Its coordinate system follows the complete
// four-column grid so that the visible panel is a window into a larger field.
const vertex=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0,1);}`;
const fragment=`#version 300 es
precision highp float;
uniform vec2 size;
uniform vec2 offset;
uniform float time;
out vec4 outputColor;
vec3 tint(float l,float c,float h){
 vec2 ab=c*vec2(cos(h),sin(h));
 vec3 v=vec3(l)+vec3(dot(ab,vec2(.3963378,.2158038)),dot(ab,vec2(-.1055613,-.0638542)),dot(ab,vec2(-.0894842,-1.2914855)));
 v=v*v*v;
 return clamp(vec3(dot(v,vec3(4.0767417,-3.3077116,.2309699)),dot(v,vec3(-1.268438,2.6097574,-.3413194)),dot(v,vec3(-.0041961,-.7034186,1.7076147))),0.,1.);
}
vec3 field(vec2 pixel){
 vec2 p=(pixel-size*.5)/size.y;
 float breath=.5+.25*(sin(time*.36755+1.)-sin(time*.551325));
 vec2 u=(p-vec2(-.444135,-.564267))*(1.021-breath*.090945);
 float angle=1.292446;
 u=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*u;
 float flow=time*.411236+9.51678;
 mat2 fold=mat2(cos(2.111674),sin(2.111674),-.96933,cos(2.111674));
 vec3 light=vec3(0);
 for(int layer=1;layer<=80;layer++){
  float n=float(layer);
  u-=vec2(sin(u.y*.39899+flow+n*.007)*.157016,0.);
  u.y-=sin(u.x*2.963163-flow+n*.02)*.021374;
  u=fold*u*.953788;
  vec2 d=(u-vec2(.330064+breath*.1,.00528))*vec2(2.044144,.146094);
  float power=.0027/(dot(d,d)+.0055)*(.25+breath*.4)*exp2(-length(u)*.26);
  float k=.5+.5*sin(n*.14219+flow*1.2+length(u)*2.164926);
  light+=power*tint(.6+.313817*k,.17*(.75+.35*k),(.755+.01*k)*6.2831853);
 }
 light=(light*(2.51*light+.03))/(light*(2.43*light+.59)+.14);
 light=pow(clamp(light,0.,1.),vec3(.85,.92,.98));
 return vec3(.070588,.337255,.847059)+light*(1.-vec3(.070588,.337255,.847059));
}
float threshold(ivec2 p){
 int i=(p.x%4)*4+p.y%4;
 float b[16]=float[16](.94118,.29412,.76471,.05882,.47059,.70588,.23529,.52941,.82353,.11765,.88235,.17647,.35294,.58824,.41176,.64706);
 return b[i];
}
void main(){
 vec2 pixel=gl_FragCoord.xy+offset;
 vec3 ground=vec3(.070588,.337255,.847059);
 vec3 smoothInk=field(pixel)-ground;
 vec2 cell=floor(pixel/2.);
 vec3 ink=field((cell+.5)*2.)-ground;
 float value=dot(ink,vec3(.2126,.7152,.0722));
 float quant=pow(floor(pow(max(value,0.),.8)*8.+threshold(ivec2(cell)))/8.,1.25);
 vec3 grain=ink*quant/max(value,.0001);
 vec3 result=ground+mix(smoothInk,grain,smoothstep(.03,.14,value)*.47);
 outputColor=vec4(clamp(result,0.,1.),1.);
}`;
export default function Silk(){const ref=useRef(null);useEffect(()=>{
 const canvas=ref.current,gl=canvas.getContext('webgl2',{alpha:false,antialias:false});if(!gl)return;
 const program=gl.createProgram();
 for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(s));gl.attachShader(program,s);gl.deleteShader(s)}
 gl.linkProgram(program);gl.useProgram(program);
 const resolution=gl.getUniformLocation(program,'size'),offset=gl.getUniformLocation(program,'offset'),clock=gl.getUniformLocation(program,'time');
 let frame,last=0,start=performance.now(),visible=true;
 const resize=()=>{const box=canvas.getBoundingClientRect(),grid=canvas.closest('.story-grid').getBoundingClientRect();canvas.width=Math.round(box.width);canvas.height=Math.round(box.height);gl.viewport(0,0,canvas.width,canvas.height);gl.uniform2f(resolution,grid.width-2,grid.height-2);gl.uniform2f(offset,box.left-grid.left-1,grid.bottom-box.bottom-1)};
 const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const render=(now)=>{frame=requestAnimationFrame(render);if(!visible||now-last<32||reduced&&last)return;last=now;gl.uniform1f(clock,(now-start)/1000*.45);gl.drawArrays(gl.TRIANGLES,0,3)};
 const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting});io.observe(canvas);frame=requestAnimationFrame(render);
 return()=>{cancelAnimationFrame(frame);ro.disconnect();io.disconnect();gl.deleteProgram(program)};
 },[]);return <canvas ref={ref} aria-hidden="true"/>}
