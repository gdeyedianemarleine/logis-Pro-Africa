// Nuages de points LAS, LAZ et OBJ · lecture en continu, classes, maille, bruit et sol. Sert dans la page, le worker et les essais.
;(()=>{
  const fail=m=>{throw Error(m)}
  const CLASSES={0:'Jamais classé',1:'Non classé',2:'Sol',3:'Végétation basse',4:'Végétation moyenne',5:'Végétation haute',6:'Bâtiment',7:'Bruit bas',9:'Eau',10:'Rail',11:'Route',13:'Câble de garde',14:'Conducteur',15:'Pylône',16:'Isolateur',17:'Tablier de pont',18:'Bruit haut'}
  function header(v){
    if(v.byteLength<227||String.fromCharCode(...new Uint8Array(v.buffer,v.byteOffset,4))!=='LASF')fail('Fichier LAS ou LAZ illisible.')
    const f=o=>v.getFloat64(o,true),minor=v.getUint8(25),raw=v.getUint8(104),old=v.getUint32(107,true),total=minor>=4&&v.byteLength>=255&&!old?Number(v.getBigUint64(247,true)):old,size=v.getUint16(105,true),h={minor,format:raw&63,packed:!!(raw&192),size,total,from:v.getUint32(96,true),k:[f(131),f(139),f(147)],o:[f(155),f(163),f(171)],box:[f(187),f(203),f(179),f(195)]}
    if(size<20||!total||h.format>10)fail('Fichier LAS sans point lisible.')
    if(![...h.k,...h.o,...h.box].every(Number.isFinite))fail('En-tête LAS illisible.')
    return h
  }
  // Lit un enregistrement : position, classe, retours et point écarté par le producteur.
  function record(h){
    const late=h.format>=6
    return (v,at)=>{const r=v.getUint8(at+14),c=v.getUint8(at+(late?16:15));return {x:v.getInt32(at,true)*h.k[0]+h.o[0],y:v.getInt32(at+4,true)*h.k[1]+h.o[1],z:v.getInt32(at+8,true)*h.k[2]+h.o[2],c:late?c:c&31,last:late?(r&15)>=(r>>4):(r&7)>=(r>>3&7),out:late?!!(v.getUint8(at+15)&4):!!(c&128)}}
  }
  const PASS={auto:()=>true,sol:p=>p.c===2,vegetation:p=>![3,4,5].includes(p.c),batiment:p=>p.c===6}
  // Une case garde un point : le plus bas pour un terrain, le plus haut pour une surface vue du ciel.
  function collector(box,{keep=4500,classes='auto',last=false,cell=0,pick='bas'}={}){
    if(!Object.hasOwn(PASS,classes))fail('Choix de classes inconnu.')
    const area=Math.max((box[2]-box[0])*(box[3]-box[1]),1e-6),fine=Math.sqrt(area/60000),size=cell>0?Math.max(cell,Math.sqrt(area/250000)):fine,cells=new Map(),count={},better=pick==='haut'?(a,b)=>a>b:(a,b)=>a<b
    let seen=0,used=0
    return {size,add(p){
      seen++;count[p.c]=(count[p.c]||0)+1
      if(p.out||p.c===7||p.c===18||last&&!p.last||!PASS[classes](p)||!Number.isFinite(p.x+p.y+p.z))return
      used++;const k=Math.floor((p.x-box[0])/size)+' '+Math.floor((p.y-box[1])/size),q=cells.get(k);if(!q||better(p.z,q.z)){if(!q&&cells.size>=400000)fail('Étendue trop grande pour cette maille.');cells.set(k,{x:p.x,y:p.y,z:p.z,c:p.c})}
    },end({noise=false,ground=false,height=0}={}){
      let list=[...cells.values()],gone=0;const before=list.length
      if(!list.length)fail(seen?'Aucun point ne correspond à ces filtres.':'Aucun point dans ce fichier.')
      if(noise){const r=denoise(list);gone=list.length-r.length;list=r}
      let low=0
      if(ground){
        const flat=terrain(list,area);low=list.length-flat.length
        // Hauteur demandée au-dessus du sol : garde ce qui dépasse le terrain.
        if(height>0){const near=nearest(flat);list=list.filter(p=>{const g=near(p);return g&&p.z-g.z>=height});if(!list.length)fail('Aucun point au-dessus de cette hauteur.')}
        else list=flat
      }
      list.sort((a,b)=>a.x-b.x||a.y-b.y);const step=Math.max(1,list.length/keep),out=[]
      for(let i=0;i<list.length&&out.length<keep;i+=step)out.push(list[Math.floor(i)])
      return {points:out.map((p,i)=>({name:'N'+(i+1),x:p.x,y:p.y,z:p.z,code:p.c===2?'SOL':p.c?'C'+p.c:''})),total:seen,used,cells:before,noise:gone,above:low,left:list.length,size,classes:Object.entries(count).map(([c,n])=>({code:+c,name:CLASSES[c]||'Classe '+c,count:n})).sort((a,b)=>b.count-a.count)}
    }}
  }
  const bins=(list,size)=>{const m=new Map();for(const p of list){const k=Math.floor(p.x/size)+' '+Math.floor(p.y/size),q=m.get(k);q?q.push(p):m.set(k,[p])}return m}
  const spread=list=>{let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;for(const p of list){a=Math.min(a,p.x);b=Math.min(b,p.y);c=Math.max(c,p.x);d=Math.max(d,p.y)}return Math.sqrt(Math.max((c-a)*(d-b),1e-6)/list.length)}
  const around=(m,p,size,r=1)=>{const i=Math.floor(p.x/size),j=Math.floor(p.y/size),out=[];for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){const q=m.get((i+a)+' '+(j+b));if(q)out.push(...q)}return out}
  const median=v=>{const s=[...v].sort((a,b)=>a-b);return s[s.length>>1]}
  // Point isolé en hauteur : loin de la médiane de ses voisins, au regard de leur dispersion et de leur espacement.
  function denoise(list){
    const gap=spread(list),size=gap*2.5,m=bins(list,size)
    return list.filter(p=>{const z=around(m,p,size).filter(q=>q!==p).map(q=>q.z);if(z.length<4)return z.length>0||list.length<20;const c=median(z),d=median(z.map(x=>Math.abs(x-c)));return Math.abs(p.z-c)<=Math.max(6*1.4826*d,gap,.5)})
  }
  // Sol : filtre à pente progressive, du plus bas de grandes mailles vers les mailles fines.
  function terrain(list){
    const base=spread(list);let keep=list
    for(const w of [16,8,4,2].map(n=>n*base)){
      const low=new Map();for(const p of keep){const k=Math.floor(p.x/w)+' '+Math.floor(p.y/w),q=low.get(k);if(!q||p.z<q.z)low.set(k,p)}
      const m=new Map([...low].map(([k,p])=>[k,[p]]))
      keep=keep.filter(p=>around(m,p,w).every(q=>p.z-q.z<=.3+.35*Math.hypot(p.x-q.x,p.y-q.y)))
    }
    return keep
  }
  function nearest(list){const size=Math.max(spread(list)*2,1e-6),m=bins(list,size);return p=>{for(const r of [1,3,8]){let best=null,d=Infinity;for(const q of around(m,p,size,r)){const x=Math.hypot(p.x-q.x,p.y-q.y);if(x<d){d=x;best=q}}if(best)return best}return null}}

  const yieldTo=(n,total,tell)=>tell?.(Math.round(n/total*100))
  // read(début, fin) rend un ArrayBuffer : le fichier entier n’est jamais chargé pour un LAS.
  async function las(read,bytes,options,tell){
    const h=header(new DataView(await read(0,Math.min(bytes,375))))
    if(h.packed)fail('Fichier LAZ compressé.')
    const n=Math.min(h.total,Math.floor((bytes-h.from)/h.size));if(n<1)fail('Fichier LAS tronqué.')
    const at=record(h),c=collector(h.box,options),block=Math.floor(4*1024*1024/h.size)
    for(let i=0;i<n;i+=block){const m=Math.min(block,n-i),v=new DataView(await read(h.from+i*h.size,h.from+(i+m)*h.size));for(let j=0;j<m;j++)c.add(at(v,j*h.size));yieldTo(i+m,n,tell)}
    return {format:'LAS 1.'+h.minor,cut:n<h.total,...c.end(options)}
  }
  async function laz(buffer,options,tell,engine){
    const h=header(new DataView(buffer,0,Math.min(buffer.byteLength,375))),m=await engine(),file=m._malloc(buffer.byteLength),point=m._malloc(h.size)
    m.HEAPU8.set(new Uint8Array(buffer),file)
    const zip=new m.LASZip()
    try{
      zip.open(file,buffer.byteLength);const n=zip.getCount(),size=zip.getPointLength();if(size>h.size)fail('Fichier LAZ incohérent.')
      const at=record({...h,format:zip.getPointFormat()&63}),c=collector(h.box,options)
      let v=new DataView(m.HEAPU8.buffer)
      for(let i=0;i<n;i++){zip.getPoint(point);if(v.buffer!==m.HEAPU8.buffer)v=new DataView(m.HEAPU8.buffer);c.add(at(v,point));if(i%200000===0)yieldTo(i,n,tell)}
      return {format:'LAZ 1.'+h.minor,cut:false,...c.end(options)}
    }finally{zip.delete();m._free(file);m._free(point)}
  }
  // OBJ : seuls les sommets servent. Un modèle « Y vers le haut » est redressé.
  async function obj(text,options){
    const pts=[],up=options?.up==='y',find=/^[ \t]*v[ \t]+(\S+)[ \t]+(\S+)[ \t]+(\S+)/gm;let box=[Infinity,Infinity,-Infinity,-Infinity]
    for(let m;m=find.exec(text);){const a=+m[1],b=+m[2],c=+m[3];if(!Number.isFinite(a+b+c))fail('Sommet illisible dans le modèle OBJ.');const p=up?{x:a,y:-c,z:b}:{x:a,y:b,z:c};if(pts.length>=5e6)fail('5 millions de sommets au maximum.');pts.push(p);box=[Math.min(box[0],p.x),Math.min(box[1],p.y),Math.max(box[2],p.x),Math.max(box[3],p.y)]}
    if(!pts.length)fail('Aucun sommet dans ce modèle OBJ.')
    const c=collector(box,{...options,classes:'auto',last:false});for(const p of pts)c.add({...p,c:0,last:true,out:false})
    const faces=(text.match(/^[ \t]*f[ \t]/gm)||[]).length
    return {format:'OBJ',cut:false,faces,...c.end(options)}
  }
  // Page : le travail se fait dans un worker, l’écran reste utilisable.
  function open(file,options={},tell){
    const ext=/\.(la[sz]|obj)$/i.exec(file.name)?.[1].toLowerCase(),max={las:1024,laz:200,obj:150}[ext]
    if(!ext)return Promise.reject(Error('Choisissez un fichier LAS, LAZ ou OBJ.'))
    if(file.size>max*1024*1024)return Promise.reject(Error('Fichier '+ext.toUpperCase()+' de '+max+' Mo au maximum.'))
    return new Promise((ok,no)=>{const w=new Worker('/plan-cloud-worker.js'),end=f=>x=>{w.terminate();f(x)};w.onerror=e=>end(no)(Error(e.message||'Lecture du nuage impossible.'));w.onmessage=({data})=>data.progress!=null?tell?.(data.progress):data.error?end(no)(Error(data.error)):end(ok)(data.result);w.postMessage({file,ext,options})})
  }
  globalThis.planCloud=Object.freeze({las,laz,obj,open,header,CLASSES})
})()
