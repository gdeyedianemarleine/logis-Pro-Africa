// DXF · lecture en éléments modifiables et écriture au format AutoCAD 2000 (calques, couleurs, épaisseurs). Aucun accès à l’écran.
;(()=>{
  const fail=m=>{throw Error(m)},round=n=>Math.round(n*1e6)/1e6
  // Calques du logiciel : couleur de l’index AutoCAD et épaisseur en centièmes de millimètre.
  const STYLES={PARCELLES:[1,50],BORNES:[1,25],TEXTES:[7,18],FILIGRANE:[1,18],COURBES:[33,13],COURBES_MAITRESSES:[30,30],TRIANGLES:[8,9],CLOTURE:[3,25],MUR:[1,35],BATI:[2,35],VOIRIE:[6,35],CANIVEAU:[4,25],RESEAU:[1,35],HYDRO:[5,35],TALUS:[32,18],POINTS:[7,18],PROFIL:[3,35],PROJET:[1,35],
    PLANTATIONS:[92,25],EAU_POTABLE:[5,35],EAUX_USEES:[32,35],EAUX_PLUVIALES:[140,35],GAZ:[2,35],TELECOM:[3,35],ECLAIRAGE:[30,25],CLOISONS:[7,25],OUVERTURES:[4,18],COTES:[8,13]}
  const WEIGHTS=[0,5,9,13,15,18,20,25,30,35,40,50,53,60,70,80,90,100,106,120,140,158,200,211]
  const layerName=n=>String(n||'0').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[<>/\\":;?*|=`,\x00-\x1f]/g,'_').trim().slice(0,120)||'0'
  const encode=s=>String(s??'').replace(/[\r\n]+/g,' ').replace(/[^\x20-\x7e]/g,c=>'\\U+'+c.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0')).slice(0,240)
  const decode=s=>s.replace(/\\U\+([0-9a-f]{4})/gi,(_,h)=>String.fromCharCode(parseInt(h,16))).replace(/%%([dpc])/gi,(_,c)=>({d:'°',p:'±',c:'Ø'})[c.toLowerCase()]).replace(/%%[uo]/gi,'')
  const plainText=s=>decode(s.replace(/\\P/g,' ').replace(/\\[ACcFfHhQTWp][^;]*;/g,'').replace(/\\[LlOoKk]/g,'').replace(/\\S([^;^/#]*)[\^/#]([^;]*);/g,'$1/$2').replace(/[{}]/g,'')).trim()

  // --- Lecture ------------------------------------------------------------------------------------
  function pairs(text){
    const l=text.split(/\r\n|\n|\r/),out=[];if(/^AutoCAD Binary DXF/.test(text))fail('DXF binaire abîmé par une conversion en texte. Chargez le fichier d’origine.')
    for(let i=0;i+1<l.length;i+=2){const c=Number(l[i].trim());if(l[i].trim()===''&&i+2>=l.length)break;if(!Number.isInteger(c))fail('Fichier DXF illisible à la ligne '+(i+1)+'.');out.push([c,l[i+1]])}
    return out
  }
  const KEPT=new Set(['LINE','LWPOLYLINE','POLYLINE','POINT','CIRCLE','ARC','TEXT','MTEXT','INSERT','ATTRIB','SPLINE','ELLIPSE','HATCH','DIMENSION','SOLID','TRACE','3DFACE','LEADER'])
  // Entités d’une section, chacune sous forme de liste de couples code et valeur.
  function group(list){
    const out=[];for(const [c,v] of list){if(c===0)out.push({kind:v.trim(),d:[]});else out.at(-1)?.d.push([c,v])}
    const merged=[];let open=null
    for(const e of out){if(open&&e.kind==='VERTEX'){open.vertices.push(e);continue}if(open&&e.kind==='SEQEND'){open=null;continue}open=null;if(e.kind==='POLYLINE'){e.vertices=[];open=e}merged.push(e)}
    return merged
  }
  function parse(text){
    const all=pairs(text),sections={};let name='',start=0
    all.forEach(([c,v],i)=>{if(c===2&&all[i-1]?.[0]===0&&all[i-1][1].trim()==='SECTION'){name=v.trim();start=i+1}if(c===0&&v.trim()==='ENDSEC'&&name){sections[name]=all.slice(start,i);name=''}})
    if(!sections.ENTITIES)fail('Aucune section de dessin dans ce fichier DXF.')
    const header=sections.HEADER||[],variable=n=>{const i=header.findIndex(([c,v])=>c===9&&v.trim()===n);return i<0?null:header[i+1][1].trim()}
    const layers=new Map();let table=''
    for(const e of group(sections.TABLES||[])){
      if(e.kind==='TABLE')table=e.d.find(x=>x[0]===2)?.[1].trim()
      if(e.kind==='LAYER'&&table==='LAYER'){const g=c=>e.d.find(x=>x[0]===c)?.[1].trim(),n=decode(g(2)||'0');layers.set(n,{name:n,color:Math.abs(+g(62)||7),weight:+g(370)>0?+g(370):null,hidden:+g(62)<0||!!(+g(70)&1)})}
    }
    const blocks=new Map();let block=null
    for(const e of group(sections.BLOCKS||[])){if(e.kind==='BLOCK'){const g=c=>e.d.find(x=>x[0]===c)?.[1];block={base:[+g(10)||0,+g(20)||0],list:[]};blocks.set(g(2)?.trim(),block)}else if(e.kind==='ENDBLK')block=null;else block?.list.push(e)}
    const items=[],skipped={},simplified={};let warned=false
    const same=p=>p
    function add(e,move,spin,size,layerOf,depth){
      const g=c=>e.d.find(x=>x[0]===c)?.[1],n=c=>+g(c)||0
      if(['SEQEND','ATTDEF','VIEWPORT'].includes(e.kind)||n(67)===1)return
      if(!KEPT.has(e.kind)){skipped[e.kind]=(skipped[e.kind]||0)+1;return}
      if(items.length>=20000)fail('20 000 éléments au maximum. Séparez le dessin.')
      const own=decode((g(8)||'0').trim()),layer=own==='0'&&layerOf?layerOf:own,color=n(62)>0&&n(62)<256?n(62):null,weight=n(370)>0?n(370):null,base={layer,color,weight},z=c=>g(c)==null?0:+g(c)
      // Une extrusion inversée retourne l’axe des X : le cas courant des dessins « miroir ».
      const flip=n(230)<0?-1:1,at=(x,y)=>move([x*flip,y]),put=o=>{if(o.pts.some(p=>!Number.isFinite(p[0])||!Number.isFinite(p[1])))fail('Coordonnée illisible dans le dessin DXF.');items.push({id:items.length+1,...base,...o});if(!layers.has(layer))layers.set(layer,{name:layer,color:7,weight:null})}
      // Un bloc étiré ou retourné transforme un cercle en ellipse : il est alors dessiné point par point.
      const o=move([0,0]),ex=move([1,0]).map((v,i)=>v-o[i]),ey=move([0,1]).map((v,i)=>v-o[i]),lx=Math.hypot(...ex),ly=Math.hypot(...ey)
      const warped=Math.abs(lx-ly)>1e-6*Math.max(lx,ly)||ex[0]*ey[1]-ex[1]*ey[0]<=0||Math.abs(ex[0]*ey[0]+ex[1]*ey[1])>1e-6*lx*ly
      const curve=(pts,closed,h=0)=>{const l=pts.map(q=>[...q.slice(0,2),q[2]??h]);if(closed&&l.length>3&&Math.hypot(l[0][0]-l.at(-1)[0],l[0][1]-l.at(-1)[1])<1e-6*(1+Math.abs(l[0][0])+Math.abs(l[0][1])))l.pop();warned=true;if(l.length>1)put({type:'line',pts:l,closed:!!closed&&l.length>2})}
      const many=c=>e.d.filter(x=>x[0]===c).map(x=>+x[1]),simple=k=>{simplified[k]=(simplified[k]||0)+1}
      if(e.kind==='LINE')put({type:'line',pts:[[...move([n(10),n(20)]),z(30)],[...move([n(11),n(21)]),z(31)]],closed:false})
      else if(e.kind==='LWPOLYLINE'||e.kind==='POLYLINE'){
        let v=[]
        if(e.kind==='POLYLINE'){if(n(70)&(16|64)){skipped.MAILLAGE=(skipped.MAILLAGE||0)+1;return}v=e.vertices.map(q=>{const h=c=>+(q.d.find(x=>x[0]===c)?.[1])||0;return {p:[h(10),h(20),h(30)],b:h(42),f:h(70)}}).filter(q=>!(q.f&16))}
        else for(const [c,t] of e.d){if(c===10)v.push({p:[+t,0,z(38)],b:0});else if(c===20&&v.length)v.at(-1).p[1]=+t;else if(c===42&&v.length)v.at(-1).b=+t}
        const closed=!!(n(70)&1),pts=[]
        // Un segment courbe devient une suite de cordes, avec une flèche d’un centimètre au plus.
        v.forEach((q,i)=>{pts.push([...at(q.p[0],q.p[1]),q.p[2]]);const w=v[i+1]||(closed?v[0]:null);if(!q.b||!w)return;warned=true;for(const p of bulge(q.p,w.p,q.b))pts.push([...at(...p),q.p[2]])})
        if(pts.length>1)put({type:'line',pts,closed:closed&&pts.length>2})
      }
      else if(e.kind==='POINT')put({type:'point',pts:[[...move([n(10),n(20)]),z(30)]]})
      else if(e.kind==='CIRCLE'&&warped)curve(sweep([n(10),n(20)],[n(40),0],[0,n(40)],0,2*Math.PI).map(q=>at(...q)),true,z(30))
      else if(e.kind==='CIRCLE')put({type:'circle',pts:[[...at(n(10),n(20)),z(30)]],r:n(40)*size})
      else if(e.kind==='ARC'&&warped){const a=n(50)*Math.PI/180;let b=n(51)*Math.PI/180;while(b<=a)b+=2*Math.PI;curve(sweep([n(10),n(20)],[n(40),0],[0,n(40)],a,b).map(q=>at(...q)),false,z(30))}
      else if(e.kind==='ARC'){const [a,b]=flip<0?[180-n(51),180-n(50)]:[n(50),n(51)];put({type:'arc',pts:[[...at(n(10),n(20)),z(30)]],r:n(40)*size,from:a+spin,to:b+spin})}
      else if(['TEXT','MTEXT','ATTRIB'].includes(e.kind)){
        const tilt=a=>{if(!warped)return a+spin;const c=Math.cos(a*Math.PI/180),d=Math.sin(a*Math.PI/180);return Math.atan2(ex[1]*c+ey[1]*d,ex[0]*c+ey[0]*d)*180/Math.PI}
        const m=e.kind==='MTEXT',raw=m?e.d.filter(x=>x[0]===3||x[0]===1).map(x=>x[1]).join(''):g(1)||'',aligned=!m&&(n(72)||n(73))&&g(11)!=null,dir=m&&g(11)!=null?Math.atan2(n(21),n(11))*180/Math.PI:n(50),t=m?plainText(raw):decode(raw).trim()
        if(t&&!(e.kind==='ATTRIB'&&n(70)&1))put({type:'text',pts:[[...move(aligned?[n(11),n(21)]:[n(10),n(20)]),z(30)]],text:t,h:(n(40)||1)*size,rot:tilt(dir),...(aligned?{align:n(72)===1||n(72)===4?'middle':n(72)===2?'end':'start'}:{})})
      }
      else if(e.kind==='INSERT'){
        const b=blocks.get((g(2)||'').trim()),cols=Math.max(1,n(70)),rows=Math.max(1,n(71));if(!b||depth>6||cols*rows>2000){skipped.INSERT=(skipped.INSERT||0)+1;return}
        const sx=g(41)==null?1:n(41),sy=g(42)==null?1:n(42),a=n(50)*Math.PI/180;if(!sx||!sy){skipped.INSERT=(skipped.INSERT||0)+1;return}
        // Un bloc peut être répété en lignes et en colonnes.
        for(let i=0;i<cols;i++)for(let k=0;k<rows;k++){
          const inner=([x,y])=>{const u=(x-b.base[0])*sx+i*n(44),w=(y-b.base[1])*sy+k*n(45);return at(n(10)+u*Math.cos(a)-w*Math.sin(a),n(20)+u*Math.sin(a)+w*Math.cos(a))}
          for(const x of b.list)add(x,inner,spin+n(50),size*Math.abs(sy),layer,depth+1)
        }
      }
      else if(e.kind==='SPLINE'){
        const xs=many(10),ys=many(20),zs=many(30),fx=many(11),fy=many(21),fz=many(31),poles=xs.map((x,i)=>[x,ys[i],zs[i]||0]),pts=poles.length>1?spline(poles,many(40),n(71)||3,many(41)):fx.map((x,i)=>[x,fy[i],fz[i]||0])
        if(pts.length<2){skipped.SPLINE=(skipped.SPLINE||0)+1;return}
        curve(pts.map(q=>[...move(q),q[2]]),n(70)&1)
      }
      else if(e.kind==='ELLIPSE'){
        const u=[n(11),n(21)],w=[-u[1]*n(40)*flip,u[0]*n(40)*flip],a=n(41);let b=g(42)==null?2*Math.PI:n(42);while(b<=a)b+=2*Math.PI
        curve(sweep([n(10),n(20)],u,w,a,b).map(q=>move(q)),b-a>2*Math.PI-1e-6,z(30))
      }
      else if(e.kind==='HATCH'){
        let rings;try{rings=borders(e.d)}catch{rings=[]}
        if(!rings.length){skipped.HATCH=(skipped.HATCH||0)+1;return}
        simple('HATCH');for(const q of rings)curve(q.map(v=>at(...v)),true,z(30))
      }
      else if(e.kind==='DIMENSION'){
        // Le dessin d’une cote est rangé dans un bloc anonyme, déjà en coordonnées du plan.
        const b=blocks.get((g(2)||'').trim());if(!b||depth>6){skipped.DIMENSION=(skipped.DIMENSION||0)+1;return}
        simple('DIMENSION');for(const x of b.list)add(x,move,spin,size,layer,depth+1)
      }
      else if(e.kind==='LEADER'){const y=many(20);curve(many(10).map((x,i)=>move([x,y[i]])),false,z(30))}
      else if(['SOLID','TRACE','3DFACE'].includes(e.kind)){
        const order=e.kind==='3DFACE'?[10,11,12,13]:[10,11,13,12],turn=e.kind==='3DFACE'?(x,y)=>move([x,y]):at,q=order.filter(c=>g(c)!=null).map(c=>[...turn(n(c),n(c+10)),z(c+20)])
        put({type:'line',pts:q.filter((v,i)=>!i||v.some((k,j)=>k!==q[i-1][j])),closed:q.length>2})
      }
    }
    for(const e of group(sections.ENTITIES))add(e,same,0,1,null,0)
    if(!items.length)fail('Aucun élément lisible dans ce fichier DXF.')
    return {version:variable('$ACADVER')||'',units:+variable('$INSUNITS')||0,layers:[...layers.values()],items,skipped,simplified,curved:warned}
  }
  // Arc d’ellipse porté par deux demi-axes, en cordes de trois degrés au plus.
  function sweep(c,u,w,a,b){const n=Math.max(2,Math.ceil((b-a)/(Math.PI/60)));return Array.from({length:n+1},(_,i)=>{const t=a+(b-a)*i/n,x=Math.cos(t),y=Math.sin(t);return [c[0]+u[0]*x+w[0]*y,c[1]+u[1]*x+w[1]*y]})}
  // Courbe B-spline, pondérée ou non · algorithme de De Boor, vingt-quatre cordes par intervalle de nœuds.
  function spline(poles,knots,degree,weights){
    const n=poles.length,p=Math.min(degree,n-1);if(knots.length!==n+degree+1||p!==degree)fail('Courbe incomplète dans le dessin DXF.')
    const h=poles.map((q,i)=>{const w=weights.length===n?weights[i]:1;return [q[0]*w,q[1]*w,(q[2]||0)*w,w]}),out=[]
    const point=(t,k)=>{const d=[];for(let j=0;j<=p;j++)d.push([...h[j+k-p]]);for(let r=1;r<=p;r++)for(let j=p;j>=r;j--){const lo=knots[j+k-p],hi=knots[j+1+k-r],a=hi>lo?(t-lo)/(hi-lo):0;for(let i=0;i<4;i++)d[j][i]=(1-a)*d[j-1][i]+a*d[j][i]}return d[p].slice(0,3).map(v=>v/d[p][3])}
    for(let k=p;k<n;k++)if(knots[k+1]>knots[k]){const m=p===1?1:24;for(let i=out.length?1:0;i<=m;i++)out.push(point(knots[k]+(knots[k+1]-knots[k])*i/m,k))}
    return out
  }
  // Contours d’une hachure, lus dans l’ordre du fichier. Le motif de remplissage n’est pas repris.
  function borders(d){
    let i=d.findIndex(x=>x[0]===91);if(i<0)return []
    const take=c=>{if(d[i]?.[0]!==c)fail('Hachure illisible.');return +d[i++][1]},maybe=c=>d[i]?.[0]===c?+d[i++][1]:null,rad=Math.PI/180,rings=[]
    for(let left=take(91);left>0;left--){
      const flag=take(92),ring=[]
      if(flag&2){
        maybe(72);maybe(73);const v=[];for(let n=take(93);n>0;n--){const q=[take(10),take(20)];v.push([q,maybe(42)||0])}
        v.forEach(([q,b],k)=>{ring.push(q);if(b)ring.push(...bulge(q,v[(k+1)%v.length][0],b))})
      }else for(let n=take(93);n>0;n--){
        const kind=take(72);let part
        if(kind===1)part=[[take(10),take(20)],[take(11),take(21)]]
        else if(kind===2||kind===3){
          const c=[take(10),take(20)],u=kind===3?[take(11),take(21)]:null,k=take(40),a=take(50)*rad;let b=take(51)*rad;const turn=maybe(73)!==0?1:-1;while(b<=a)b+=2*Math.PI
          part=sweep(c,u||[k,0],(u?[-u[1]*k,u[0]*k]:[0,k]).map(v=>v*turn),a,b)
        }else if(kind===4){
          const degree=take(94),rational=take(73);take(74);const nk=take(95),np=take(96),knots=[],poles=[],weights=[]
          for(let k=0;k<nk;k++)knots.push(take(40));for(let k=0;k<np;k++){poles.push([take(10),take(20)]);const w=maybe(42);if(rational&&w!==null)weights.push(w)}
          const fits=d[i]?.[0]===97&&d[i+1]?.[0]===11?take(97):0;for(let k=0;k<fits;k++){take(11);take(21)}
          maybe(12);maybe(22);maybe(13);maybe(23);part=spline(poles,knots,degree,weights).map(q=>q.slice(0,2))
        }else fail('Hachure illisible.')
        const far=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);if(ring.length&&far(ring.at(-1),part[0])>far(ring.at(-1),part.at(-1)))part.reverse();ring.push(...(ring.length?part.slice(1):part))
      }
      if(ring.length>2)rings.push(ring)
      for(let n=maybe(97)||0;n>0;n--)maybe(330)
    }
    return rings
  }
  function bulge(a,b,k){
    const dx=b[0]-a[0],dy=b[1]-a[1],c=Math.hypot(dx,dy);if(!c)return []
    const angle=4*Math.atan(k),r=c/2/Math.sin(Math.abs(angle)/2),h=(1/k-k)/2,cx=(a[0]+b[0])/2-dy/2*h,cy=(a[1]+b[1])/2+dx/2*h,s=Math.atan2(a[1]-cy,a[0]-cx),n=Math.min(180,Math.max(2,Math.ceil(Math.abs(angle)/(2*Math.acos(Math.max(0,1-Math.min(.01,r/10)/r))))))
    return Array.from({length:n-1},(_,i)=>{const t=s+angle*(i+1)/n;return [cx+r*Math.cos(t),cy+r*Math.sin(t)]})
  }

  // --- Écriture -----------------------------------------------------------------------------------
  const nearest=w=>WEIGHTS.reduce((a,b)=>Math.abs(b-w)<Math.abs(a-w)?b:a)
  function write({items,layers=[],units=6}){
    let handle=0x100;const next=()=>(handle++).toString(16).toUpperCase(),out=[],p=(...a)=>{for(let i=0;i<a.length;i+=2)out.push(String(a[i]),String(a[i+1]))},f=n=>String(round(+n||0))
    const known=new Map(layers.map(l=>[layerName(l.name),l])),used=new Map([['0',{color:7,weight:null}]])
    for(const n of [...known.keys(),...items.map(e=>layerName(e.layer))])if(!used.has(n)){const l=known.get(n),s=STYLES[n.toUpperCase()];used.set(n,{color:l?.color||s?.[0]||7,weight:l?.weight??s?.[1]??null,hidden:l?.hidden})}
    const all=items.flatMap(e=>e.pts),lo=i=>all.reduce((m,q)=>Math.min(m,q[i]),Infinity),hi=i=>all.reduce((m,q)=>Math.max(m,q[i]),-Infinity),ext=all.length?[lo(0),lo(1),hi(0),hi(1)]:[0,0,1,1]
    const T={VPORT:'8',LTYPE:'5',LAYER:'2',STYLE:'3',VIEW:'6',UCS:'7',APPID:'9',DIMSTYLE:'A',BLOCK_RECORD:'1'},MS='1F',PS='1B',std='11'
    const table=(name,rows)=>{p(0,'TABLE',2,name,5,T[name],330,'0',100,'AcDbSymbolTable',70,rows.length);if(name==='DIMSTYLE')p(100,'AcDbDimStyleTable',71,rows.length);for(const r of rows)p(...r);p(0,'ENDTAB')}
    const row=(name,h,sub,...more)=>[0,name,name==='DIMSTYLE'?105:5,h,330,T[name],100,'AcDbSymbolTableRecord',100,sub,...more]
    p(0,'SECTION',2,'TABLES')
    table('VPORT',[row('VPORT',next(),'AcDbViewportTableRecord',2,'*ACTIVE',70,0,10,'0.0',20,'0.0',11,'1.0',21,'1.0',12,f((ext[0]+ext[2])/2),22,f((ext[1]+ext[3])/2),13,'0.0',23,'0.0',14,'10.0',24,'10.0',15,'10.0',25,'10.0',16,'0.0',26,'0.0',36,'1.0',17,'0.0',27,'0.0',37,'0.0',40,f(Math.max(ext[3]-ext[1],(ext[2]-ext[0])/1.6,1)*1.1),41,'1.6',42,'50.0',43,'0.0',44,'0.0',50,'0.0',51,'0.0',71,0,72,100,73,1,74,3,75,0,76,0,77,0,78,0)])
    table('LTYPE',[['ByBlock','14',''],['ByLayer','15',''],['Continuous','16','Solid line']].map(([n,h,d])=>row('LTYPE',h,'AcDbLinetypeTableRecord',2,n,70,0,3,d,72,65,73,0,40,'0.0')))
    table('LAYER',[...used].map(([n,l])=>row('LAYER',n==='0'?'10':next(),'AcDbLayerTableRecord',2,encode(n),70,0,62,l.hidden?-l.color:l.color,6,'Continuous',370,l.weight?nearest(l.weight):-3,390,'F')))
    table('STYLE',[row('STYLE',std,'AcDbTextStyleTableRecord',2,'Standard',70,0,40,'0.0',41,'1.0',50,'0.0',71,0,42,'2.5',3,'arial.ttf',4,'')])
    table('VIEW',[]);table('UCS',[]);table('APPID',[row('APPID','12','AcDbRegAppTableRecord',2,'ACAD',70,0)])
    table('DIMSTYLE',[row('DIMSTYLE','27','AcDbDimStyleTableRecord',2,'Standard',70,0,340,std)])
    table('BLOCK_RECORD',[row('BLOCK_RECORD',MS,'AcDbBlockTableRecord',2,'*Model_Space',340,'22'),row('BLOCK_RECORD',PS,'AcDbBlockTableRecord',2,'*Paper_Space',340,'1E')])
    p(0,'ENDSEC',0,'SECTION',2,'BLOCKS')
    for(const [h,a,b,n] of [[MS,'20','21','*Model_Space'],[PS,'1C','1D','*Paper_Space']])p(0,'BLOCK',5,a,330,h,100,'AcDbEntity',...(h===PS?[67,1]:[]),8,'0',100,'AcDbBlockBegin',2,n,70,0,10,'0.0',20,'0.0',30,'0.0',3,n,1,'',0,'ENDBLK',5,b,330,h,100,'AcDbEntity',...(h===PS?[67,1]:[]),8,'0',100,'AcDbBlockEnd')
    p(0,'ENDSEC',0,'SECTION',2,'ENTITIES')
    for(const e of items){
      const l=encode(layerName(e.layer)),look=[...(e.color?[62,e.color]:[]),...(e.weight?[370,nearest(e.weight)]:[])],start=(kind,sub)=>p(0,kind,5,next(),330,MS,100,'AcDbEntity',8,l,...look,...(sub?[100,sub]:[])),q=e.pts[0],xyz=(k,v)=>p(k,f(v[0]),k+10,f(v[1]),k+20,f(v[2]))
      if(e.type==='line'){
        const flat=e.pts.every(v=>round(v[2]||0)===round(q[2]||0))
        if(e.pts.length===2&&!e.closed){start('LINE','AcDbLine');xyz(10,q);xyz(11,e.pts[1])}
        else if(flat){start('LWPOLYLINE','AcDbPolyline');p(90,e.pts.length,70,e.closed?1:0,...(q[2]?[38,f(q[2])]:[]));for(const v of e.pts)p(10,f(v[0]),20,f(v[1]))}
        else{const owner=handle.toString(16).toUpperCase();start('POLYLINE','AcDb3dPolyline');p(66,1,10,'0.0',20,'0.0',30,'0.0',70,(e.closed?1:0)+8);for(const v of e.pts){p(0,'VERTEX',5,next(),330,owner,100,'AcDbEntity',8,l,100,'AcDbVertex',100,'AcDb3dPolylineVertex');xyz(10,v);p(70,32)}p(0,'SEQEND',5,next(),330,owner,100,'AcDbEntity',8,l)}
      }
      else if(e.type==='point'){start('POINT','AcDbPoint');xyz(10,q)}
      else if(e.type==='circle'){start('CIRCLE','AcDbCircle');xyz(10,q);p(40,f(e.r))}
      else if(e.type==='arc'){start('ARC','AcDbCircle');xyz(10,q);p(40,f(e.r),100,'AcDbArc',50,f(((e.from%360)+360)%360),51,f(((e.to%360)+360)%360))}
      else if(e.type==='text'){const a={middle:1,end:2}[e.align]||0;start('TEXT','AcDbText');xyz(10,q);p(40,f(e.h||1),1,encode(e.text),50,f(e.rot||0),7,'Standard',72,a);if(a)xyz(11,q);p(100,'AcDbText',73,0)}
    }
    p(0,'ENDSEC',0,'SECTION',2,'OBJECTS')
    p(0,'DICTIONARY',5,'C',330,'0',100,'AcDbDictionary',281,1,3,'ACAD_GROUP',350,'D',3,'ACAD_LAYOUT',350,'1A',3,'ACAD_PLOTSTYLENAME',350,'E',0,'DICTIONARY',5,'D',330,'C',100,'AcDbDictionary',281,1)
    p(0,'ACDBDICTIONARYWDFLT',5,'E',330,'C',100,'AcDbDictionary',281,1,3,'Normal',350,'F',100,'AcDbDictionaryWithDefault',340,'F',0,'ACDBPLACEHOLDER',5,'F',330,'E')
    p(0,'DICTIONARY',5,'1A',330,'C',100,'AcDbDictionary',281,1,3,'Layout1',350,'1E',3,'Model',350,'22')
    for(const [h,n,o,br] of [['1E','Layout1',1,PS],['22','Model',0,MS]])p(0,'LAYOUT',5,h,330,'1A',100,'AcDbPlotSettings',1,'',2,'none_device',4,'',6,'',40,'0.0',41,'0.0',42,'0.0',43,'0.0',44,'0.0',45,'0.0',46,'0.0',47,'0.0',48,'0.0',49,'0.0',140,'0.0',141,'0.0',142,'1.0',143,'1.0',70,o?688:1712,72,0,73,0,74,5,7,'',75,16,147,'1.0',148,'0.0',149,'0.0',100,'AcDbLayout',1,n,70,1,71,o,10,'0.0',20,'0.0',11,'420.0',21,'297.0',12,'0.0',22,'0.0',32,'0.0',14,'0.0',24,'0.0',34,'0.0',15,'0.0',25,'0.0',35,'0.0',146,'0.0',13,'0.0',23,'0.0',33,'0.0',16,'1.0',26,'0.0',36,'0.0',17,'0.0',27,'1.0',37,'0.0',76,0,330,br)
    p(0,'ENDSEC',0,'EOF')
    const head=[];const h=(...a)=>{for(let i=0;i<a.length;i+=2)head.push(String(a[i]),String(a[i+1]))}
    h(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$DWGCODEPAGE',3,'ANSI_1252',9,'$INSUNITS',70,units,9,'$MEASUREMENT',70,1,9,'$LWDISPLAY',290,1,9,'$EXTMIN',10,f(ext[0]),20,f(ext[1]),30,'0.0',9,'$EXTMAX',10,f(ext[2]),20,f(ext[3]),30,'0.0',9,'$HANDSEED',5,handle.toString(16).toUpperCase(),0,'ENDSEC')
    return head.concat(out).join('\r\n')+'\r\n'
  }
  // Même entrée que surveyCore.dxf : lignes, points nommés et textes par calque.
  const export_=({lines=[],spots=[],texts=[]})=>write({items:[...lines.map(l=>({type:'line',layer:l.layer||'0',pts:l.points.map(p=>[p[0],p[1],p[2]||0]),closed:!!l.closed})),
    ...spots.flatMap(s=>[{type:'point',layer:s.layer||'0',pts:[[s.x,s.y,s.z||0]]},...(s.name?[{type:'text',layer:'TEXTES',pts:[[s.x+.3,s.y+.3,0]],text:s.name,h:.5}]:[])]),...texts.map(t=>({type:'text',layer:t.layer||'TEXTES',pts:[[t.x,t.y,0]],text:t.text,h:t.h||1,align:t.align,rot:t.rot}))]})
  const plots=list=>export_({lines:list.map(p=>({layer:'PARCELLES',closed:p.ring.length>2,points:p.ring})),spots:list.flatMap(p=>p.ring.map(([x,y],i)=>({layer:'BORNES',name:p.names?.[i]||'B'+(i+1),x,y}))),texts:list.filter(p=>p.ring.length>2).map(p=>{const [x,y]=landCore.centroid(p.ring);return {x,y,h:1.5,align:'middle',text:p.name+' · '+landCore.area(p.ring).toFixed(0)+' m²'}})})
  // Couleurs de l’index AutoCAD : les neuf fixes, les gris, puis la roue de teintes.
  function color(n){
    const base=['#000','#e00000','#a08000','#008a00','#007c8a','#0000e0','#b000b0','#111','#777','#999'];if(n<10)return base[n]||'#111';if(n>=250)return '#'+['33','5b','84','ad','c0','c8'][n-250].repeat(3)
    const hue=(Math.floor(n/10)-1)*15,light=[50,50,40,40,32,32,25,25,18,18][n%10];return `hsl(${hue} ${n%2?50:90}% ${Math.min(light,42)}%)`
  }
  globalThis.planDxf=Object.freeze({parse,write,export:export_,plots,color,STYLES,WEIGHTS,layerName})
})()
