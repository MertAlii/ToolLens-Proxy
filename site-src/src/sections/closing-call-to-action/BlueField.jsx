import {useEffect,useRef} from 'react';

// An editable two-pass light field: folded filaments, then a fine ordered print screen.
const vertex=`#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1); }`;
const field=`#version 300 es
precision highp float;
uniform vec2 size;
uniform float time;
out vec4 color;
vec3 tint(float l,float c,float h){
 vec2 ab=c*vec2(cos(h),sin(h));
 vec3 v=vec3(l+.39633778*ab.x+.21580376*ab.y,l-.10556135*ab.x-.06385417*ab.y,l-.08948418*ab.x-1.29148555*ab.y);v=v*v*v;
 return clamp(vec3(dot(v,vec3(4.07674166,-3.30771159,.23096993)),dot(v,vec3(-1.268438,2.6097574,-.3413194)),dot(v,vec3(-.00419609,-.70341861,1.7076147))),0.,1.);
}
void main(){
 float b=.5+.25*(sin(time*.36755006+1.)-sin(time*.55132509));
 float phase=9.5167815+time*.41123604;
 vec2 p=(gl_FragCoord.xy/size-.5)*vec2(size.x/size.y,1.);
 vec2 q=(p-vec2(-.44,-.9))*(.8-b*.09094518);
 float a=1.29244596; q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
 mat2 fold=mat2(cos(2.1116742),sin(2.1116742),-.96933013,cos(2.1116742));
 vec3 light=vec3(0);
 for(int j=1;j<=80;j++){
 float i=float(j);
 q-=vec2(sin(q.y*.39899003+phase+i*.007)*.15701559,0);
 q.y-=sin(q.x*2.96316262-phase+i*.02)*.02137374;
 q=fold*q*.95378811;
 vec2 d=(q-vec2(.33006376+b*.1,.00528014))*vec2(2.04414448,.14609429);
 float energy=.0022/(dot(d,d)+.0055)*(.25+b*.4)*exp2(-length(q)*.26);
 float k=.5+.5*sin(i*.1421904+phase*1.2+length(q)*2.16492594);
 light+=energy*tint(.6+.31381671*k,.17*(.75+.35*k),6.2831853*(.755+.01*k));
 }
 vec3 c=light*(2.51*light+.03)/(light*(2.43*light+.59)+.14);
 c=pow(clamp(c,0.,1.),vec3(.85,.92,.98));
 color=vec4(vec3(.07058824,.3372549,.8470588)+c*(1.-vec3(.07058824,.3372549,.8470588)),1);
}`;
const screen=`#version 300 es
precision highp float;
uniform sampler2D image;
uniform vec2 size;
out vec4 color;
const mat4 pattern=mat4(.94118,.29412,.76471,.05882,.47059,.70588,.23529,.52941,.82353,.11765,.88235,.17647,.35294,.58824,.41176,.64706);
void main(){
 vec2 xy=gl_FragCoord.xy,cell=floor(xy/2.);
 vec3 bg=vec3(.07058824,.3372549,.8470588);
 vec3 soft=texture(image,xy/size).rgb-bg;
 vec3 ink=texture(image,(cell+.5)*2./size).rgb-bg;
 float l=dot(ink,vec3(.2126,.7152,.0722));
 ivec2 at=ivec2(mod(cell,4.));
 float stepTone=pow(floor(pow(max(l,0.),.8)*8.+pattern[at.x][at.y])/8.,1.25);
 vec3 c=bg+mix(soft,ink*stepTone/max(l,.0001),smoothstep(.03,.14,l)*.47);
 color=vec4(clamp(c,0.,1.),1);
}`;
export default function BlueField(){
 const ref=useRef(null);
 useEffect(()=>{
 const canvas=ref.current,gl=canvas.getContext('webgl2',{alpha:false,antialias:false}); if(!gl)return;
 function program(fragment){const p=gl.createProgram();for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s);gl.deleteShader(s);}gl.linkProgram(p);return p;}
 const first=program(field),second=program(screen),texture=gl.createTexture(),buffer=gl.createFramebuffer();
 gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 let width=0,height=0,fw=0,fh=0,raf,last=0,elapsed=0,lastInput=performance.now();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const input=()=>{lastInput=performance.now()};
 ['pointermove','pointerdown','scroll','wheel','keydown','touchstart'].forEach(e=>window.addEventListener(e,input,{passive:true}));
 function draw(now){raf=requestAnimationFrame(draw);if(now-last<32)return;const dt=Math.min((now-last)/1000,.1);last=now;
 if(!reduced.matches&&now-lastInput<30000)elapsed+=dt*.45;
 const w=Math.round(canvas.clientWidth),h=Math.round(canvas.clientHeight);if(!w||!h)return;
 if(width!==w||height!==h){width=canvas.width=w;height=canvas.height=h;fw=Math.round(w*.5);fh=Math.round(h*.5);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,fw,fh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);}
 gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);gl.viewport(0,0,fw,fh);gl.useProgram(first);gl.uniform2f(gl.getUniformLocation(first,'size'),fw,fh);gl.uniform1f(gl.getUniformLocation(first,'time'),elapsed);gl.drawArrays(gl.TRIANGLES,0,3);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);gl.useProgram(second);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(gl.getUniformLocation(second,'image'),0);gl.uniform2f(gl.getUniformLocation(second,'size'),w,h);gl.drawArrays(gl.TRIANGLES,0,3);
 }
 raf=requestAnimationFrame(draw);return()=>{cancelAnimationFrame(raf);['pointermove','pointerdown','scroll','wheel','keydown','touchstart'].forEach(e=>window.removeEventListener(e,input));gl.deleteProgram(first);gl.deleteProgram(second);gl.deleteTexture(texture);gl.deleteFramebuffer(buffer);};
 },[]);
 return <canvas className="blue-field" ref={ref} aria-hidden="true"/>;
}
