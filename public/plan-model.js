// Modèle 3D OBJ · lecture des faces et vue ombrée WebGL sur l’appareil. Aucune bibliothèque, aucun envoi.
;(()=>{
  const fail=m=>{throw Error(m)},MAX=1000000
  // Sommets recentrés pour garder la précision des coordonnées UTM en simple précision.
  function parse(text,{up='z',max=MAX}={}){
    if(text.includes('\\'))text=text.replace(/\\\r?\n/g,' ')
    const v=[],f=[];let bad=0,over=false,total=0
    for(const m of text.matchAll(/^[ \t]*([vf])[ \t]+(.+)$/gm)){
      const w=m[2].trim().split(/\s+/)
      if(m[1]==='v'){const a=+w[0],b=+w[1],c=+w[2];if(!Number.isFinite(a+b+c))fail('Sommet illisible dans le modèle OBJ.');if(v.length>=15e6)fail('5 millions de sommets au maximum.');if(up==='y')v.push(a,-c,b);else v.push(a,b,c);continue}
      // « 3/1/2 » : seul le premier numéro désigne le sommet. Un numéro négatif compte depuis le dernier sommet lu.
      const count=v.length/3,ids=[];for(const x of w){if(x[0]==='#')break;const n=parseInt(x,10),i=n<0?count+n:n-1;ids.push(Number.isInteger(n)&&n!==0&&i>=0?i:-1)}
      if(ids.length<3||ids.includes(-1)){bad++;continue}
      total+=ids.length-2
      if(total>max){over=true;f.length=0;continue}
      if(!over)for(let i=1;i<ids.length-1;i++)f.push(ids[0],ids[i],ids[i+1])
    }
    const n=v.length/3;if(!n)fail('Aucun sommet dans ce modèle OBJ.')
    if(over)return {over:true,triangles:total,vertices:n,max,bad}
    const index=[];for(let i=0;i<f.length;i+=3){if(f[i]<n&&f[i+1]<n&&f[i+2]<n)index.push(f[i],f[i+1],f[i+2]);else bad++}
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const i of index)for(let k=0;k<3;k++){const x=v[3*i+k];if(x<lo[k])lo[k]=x;if(x>hi[k])hi[k]=x}
    if(!index.length)return {triangles:0,vertices:n,bad}
    const mid=lo.map((x,k)=>(x+hi[k])/2),pos=new Float32Array(v.length);for(let i=0;i<v.length;i++)pos[i]=v[i]-mid[i%3]
    return {triangles:index.length/3,vertices:n,bad,pos,index:new Uint32Array(index),size:lo.map((x,k)=>hi[k]-x),center:mid}
  }

  // --- Vue --------------------------------------------------------------------------------------------
  // Angles : tour autour de la verticale, puis inclinaison de -90 (dessous) à 90 degrés (dessus).
  const START={turn:35,tilt:35,zoom:1},VIEWS={dessus:{turn:0,tilt:90,zoom:1},face:{turn:0,tilt:0,zoom:1},cote:{turn:90,tilt:0,zoom:1},biais:START}
  const limit=v=>({...v,turn:((v.turn%360)+360)%360,tilt:Math.max(-90,Math.min(90,v.tilt)),zoom:Math.max(.3,Math.min(20,v.zoom))})
  // Projection parallèle, colonne par colonne : aucune déformation de perspective.
  function matrix(view,size,ratio){
    const r=Math.PI/180,c=Math.cos(view.turn*r),s=Math.sin(view.turn*r),a=Math.sin(view.tilt*r),b=Math.cos(view.tilt*r),R=Math.hypot(...size)/2||1,k=view.zoom/R,kx=ratio>1?k/ratio:k,ky=ratio>1?k:k*ratio
    const x=[c,s,0],y=[-s*a,c*a,b],z=[s*b,-c*b,a]
    return new Float32Array([x[0]*kx,y[0]*ky,-z[0]/R*.5,0,x[1]*kx,y[1]*ky,-z[1]/R*.5,0,x[2]*kx,y[2]*ky,-z[2]/R*.5,0,0,0,0,1])
  }
  const VERTEX=`#version 300 es
in vec3 p;uniform mat4 m;out vec3 q;void main(){q=p;gl_Position=m*vec4(p,1.);}`
  const PIXEL=`#version 300 es
precision highp float;in vec3 q;uniform vec3 eye;uniform vec2 h;uniform bool tint;out vec4 o;
void main(){vec3 n=normalize(cross(dFdx(q),dFdy(q)));if(dot(n,eye)<0.)n=-n;
float l=.35+.65*max(dot(n,normalize(eye+vec3(.35,.2,.6))),0.);float t=clamp((q.z-h.x)/max(h.y-h.x,1e-6),0.,1.);
vec3 c=tint?mix(mix(vec3(.16,.45,.62),vec3(.55,.70,.35),min(t*2.,1.)),vec3(.86,.48,.22),max(t*2.-1.,0.)):vec3(.80,.74,.64);o=vec4(c*l,1.);}`
  function show(canvas,model,start,changed){
    const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,preserveDrawingBuffer:true});if(!gl)fail('Cet appareil n’affiche pas la 3D (WebGL 2 absent). Les points restent utilisables.')
    const build=(type,code)=>{const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);return s},prog=gl.createProgram()
    gl.attachShader(prog,build(gl.VERTEX_SHADER,VERTEX));gl.attachShader(prog,build(gl.FRAGMENT_SHADER,PIXEL));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))fail('La vue 3D n’a pas pu démarrer sur cet appareil.')
    gl.useProgram(prog);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,model.pos,gl.STATIC_DRAW)
    const at=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,3,gl.FLOAT,false,0,0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,model.index,gl.STATIC_DRAW)
    if(gl.getError())fail('Modèle trop lourd pour la carte graphique de cet appareil.')
    gl.enable(gl.DEPTH_TEST);const u=n=>gl.getUniformLocation(prog,n),um=u('m'),ue=u('eye'),uh=u('h'),ut=u('tint')
    let view=limit({...START,...start}),wait=0
    const draw=()=>{
      wait=0;if(!canvas.isConnected||gl.isContextLost())return
      const d=Math.min(2,globalThis.devicePixelRatio||1),W=Math.max(1,Math.round(canvas.clientWidth*d)),H=Math.max(1,Math.round(canvas.clientHeight*d));if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
      const r=Math.PI/180,b=Math.cos(view.tilt*r);gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      gl.uniformMatrix4fv(um,false,matrix(view,model.size,W/H));gl.uniform3f(ue,Math.sin(view.turn*r)*b,-Math.cos(view.turn*r)*b,Math.sin(view.tilt*r));gl.uniform2f(uh,-model.size[2]/2,model.size[2]/2);gl.uniform1i(ut,view.tint?1:0)
      gl.drawElements(gl.TRIANGLES,model.index.length,gl.UNSIGNED_INT,0)
    }
    const set=next=>{view=limit({...view,...next});changed?.(view);if(!wait)wait=requestAnimationFrame(draw)}
    // Un doigt ou la souris tourne le modèle, deux doigts ou la molette l’agrandissent.
    const fingers=new Map(),span=()=>{const [a,b]=[...fingers.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])}
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,[e.clientX,e.clientY])}
    canvas.onpointermove=e=>{
      const old=fingers.get(e.pointerId);if(!old)return
      const was=fingers.size===2?span():0;fingers.set(e.pointerId,[e.clientX,e.clientY])
      if(fingers.size===1)set({turn:view.turn-(e.clientX-old[0])*.5,tilt:view.tilt+(e.clientY-old[1])*.5});else if(was)set({zoom:view.zoom*span()/was})
    }
    canvas.onpointerup=canvas.onpointercancel=e=>fingers.delete(e.pointerId)
    canvas.addEventListener('wheel',e=>{if(!e.ctrlKey&&document.activeElement!==canvas)return;e.preventDefault();set({zoom:view.zoom*Math.exp(-e.deltaY*.0015)})},{passive:false})
    canvas.onkeydown=e=>{
      const k={ArrowLeft:{turn:view.turn+10},ArrowRight:{turn:view.turn-10},ArrowUp:{tilt:view.tilt-10},ArrowDown:{tilt:view.tilt+10},'+':{zoom:view.zoom*1.25},'=':{zoom:view.zoom*1.25},'-':{zoom:view.zoom/1.25},Home:START}[e.key];if(!k||e.altKey||e.ctrlKey||e.metaKey)return
      e.preventDefault();set(k)
    }
    const size=new ResizeObserver(()=>{if(!canvas.isConnected)return stop();if(!wait)wait=requestAnimationFrame(draw)});size.observe(canvas)
    // Un navigateur garde peu de contextes : chacun est rendu dès que sa vue disparaît.
    const stop=()=>{size.disconnect();cancelAnimationFrame(wait);gl.getExtension('WEBGL_lose_context')?.loseContext()}
    draw();return {set,stop,get view(){return view}}
  }
  globalThis.planModel=Object.freeze({parse,show,matrix,limit,VIEWS,MAX})
})()
