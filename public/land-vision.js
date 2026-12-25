// Analyse d’images · calculs purs sur l’appareil, aucune image envoyée. Les résultats sont des indices à relire.
;(()=>{
  const plain=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[’']/g,' ')
  const fail=m=>{throw Error(m)}

  // --- Lecture d’un document reconnu ------------------------------------------------------------
  const MODELS=[
    ['ACD',[[/ARRETE DE CONCESSION DEFINITIVE/,9],[/CONCESSION DEFINITIVE/,5],[/\bACD\b/,3],[/MINISTERE DE LA CONSTRUCTION/,2]]],
    ['Titre foncier',[[/TITRE FONCIER/,6],[/LIVRE FONCIER/,4],[/CONSERVATION FONCIERE/,3],[/CERTIFICAT DE PROPRIETE/,-4]]],
    ['CPF',[[/CERTIFICAT DE PROPRIETE FONCIERE/,9],[/\bCPF\b/,4]]],
    ['Lettre d’attribution',[[/LETTRE D ATTRIBUTION/,9],[/ATTRIBUTION DU LOT/,5],[/ATTRIBUTAIRE/,2]]],
    ['Attestation villageoise',[[/ATTESTATION VILLAGEOISE/,9],[/CHEFFERIE|CHEF DU VILLAGE/,4],[/CESSION COUTUMIERE/,5]]],
    ['Certificat de localisation',[[/CERTIFICAT DE LOCALISATION/,9],[/EXTRAIT TOPOGRAPHIQUE/,6]]],
    ['CNI',[[/CARTE NATIONALE D IDENTITE/,9],[/CARTE D IDENTITE/,5],[/IDCIV/,5]]],
    ['Passeport',[[/PASSEPORT/,6],[/\bP<[A-Z]{3}/,8]]],
    ['Quitus fiscal',[[/QUITUS/,8],[/REGULARITE FISCALE/,6]]],
    ['Procuration',[[/PROCURATION/,7],[/DONNE POUVOIR|MANDATAIRE/,3]]],
    ['Facture',[[/\bFACTURE\b/,6],[/TOTAL\s+T\.?T\.?C/,4],[/NET A PAYER/,4],[/\bT\.?V\.?A\b/,1]]],
    ['Reçu',[[/\bRECU\b/,5],[/QUITTANCE/,5],[/LA SOMME DE/,3]]]
  ]
  function classify(text){
    const t=plain(text).replace(/\s+/g,' ')
    const list=MODELS.map(([type,rules])=>({type,score:rules.reduce((n,[re,p])=>n+(re.test(t)?p:0),0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score)
    const [first,second]=list
    return {type:first&&first.score>=4&&first.score-(second?.score||0)>=2?first.type:null,list:list.slice(0,3)}
  }
  const amount=s=>{const n=Number(String(s).replace(/[^\d,.]/g,'').replace(/[.,](?=\d{3}(\D|$))/g,'').replace(/[.,]\d{1,2}$/,''));return Number.isSafeInteger(n)&&n>0?n:null}
  const day=(d,m,y)=>{const s=(y.length===2?'20'+y:y)+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'),t=new Date(s+'T00:00:00Z');return Number.isNaN(+t)||t.toISOString().slice(0,10)!==s?null:s}
  const MONEY=/(\d{1,3}(?:[ .,\u00a0\u202f]\d{3})+|\d{3,9})(?:[.,]\d{2})?(?!\d)/g
  // Hors taxe et TVA : leur somme contrôle le total lu.
  function taxes(text,total){
    const flat=String(text).split(/\r?\n/).map(plain),last=l=>{const all=[...(l||'').replace(/\d+\s*%/g,'').matchAll(MONEY)];return all.length?amount(all.at(-1)[0]):null}
    const line=re=>{const i=flat.findIndex(l=>re.test(l));return i<0?null:last(flat[i])??last(flat[i+1])}
    const ht=line(/(TOTAL|MONTANT)\s+H\.?T\b|TOTAL HORS TAXE/),tva=line(/^(?!.*(T\.?T\.?C|H\.?T\b)).*\bT\.?V\.?A\b/)
    return {ht,tva,coherent:total&&ht&&tva?Math.abs(ht+tva-total)<=1:null}
  }
  function invoice(text){
    const lines=String(text).split(/\r?\n/).map(l=>l.trim()).filter(Boolean),flat=lines.map(plain),money=/(\d{1,3}(?:[ .,\u00a0\u202f]\d{3})+|\d{3,9})(?:[.,]\d{2})?(?!\d)/g
    const last=l=>{const all=[...l.replace(/\d+\s*%/g,'').matchAll(money)];return all.length?amount(all.at(-1)[0]):null}
    // Le montant exigible d’abord, puis le TTC, puis un total qui n’est ni hors taxe ni de TVA.
    let total=null
    for(const re of [/NET A PAYER/,/T\.?T\.?C/,/^(?!.*(H\.?T\b|TVA|SOUS)).*\bTOTAL\b/]){
      const i=flat.findIndex(l=>re.test(l))
      if(i>=0){total=last(flat[i])??(flat[i+1]?last(flat[i+1]):null);if(total)break}
    }
    const d=/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(text),num=/\b(?:FACTURE|RECU|TICKET)\s*(?:N[°O.º]*|NUMERO)?\s*[:#]?\s*([A-Z0-9][A-Z0-9/_-]*\d[A-Z0-9/_-]*)/.exec(plain(text)),ncc=/\bN\.?C\.?C\.?\s*[:°N]*\s*(\d{6,8}\s?[A-Z])/.exec(plain(text)),all=flat.join(' ')
    const nature=[[/CARBURANT|GASOIL|GAZOLE|SUPER SANS PLOMB|STATION SERVICE|LITRES?\b/,'Carburant'],[/PEAGE/,'Péage'],[/HOTEL|HEBERGEMENT|NUITEE/,'Hébergement'],[/LOCATION/,'Location'],[/BORNES?\b|CIMENT|PIQUETS?|PEINTURE|QUINCAILLERIE|PAPIER|ENCRE/,'Fournitures']].find(([re])=>re.test(all))?.[1]||null
    return {fournisseur:lines.find(l=>/[A-Za-zÀ-ÿ]{3}/.test(l)&&!/^(facture|re[çc]u|date|ticket)\b/i.test(l))?.slice(0,80)||null,numero:num?.[1]||null,ncc:ncc?.[1]||null,date:d?day(d[1],d[2],d[3]):null,total,nature}
  }

  // Lignes d’articles : le découpage n’est retenu que si quantité × prix donne le montant. Sinon seul le montant est repris.
  const ENDS=/TOTAL|NET A PAYER|\bT\.?V\.?A\b|T\.?T\.?C\b|H\.?T\b|REMISE|ACOMPTE|RESTE|ARRETE|SOMME|MONNAIE|ESPECES|RENDU/
  const HEAD=/\bDATE\b|FACTURE|\bRECU\b|TICKET|\bN\.?C\.?C\b|RCCM|\bTEL\b|CONTACT|\bBP\b|CLIENT|DESIGNATION|CAISSE|ADRESSE|EMAIL|\bIFU\b/
  function items(text){
    const out=[]
    for(const raw of String(text).split(/\r?\n/).map(l=>l.trim()).filter(Boolean)){
      const flat=plain(raw)
      if(ENDS.test(flat)){if(out.length)break;continue}
      if(HEAD.test(flat)||/\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(raw))continue
      const words=raw.replace(/[|_\[\]]/g,' ').replace(/[\u00a0\u202f]/g,' ').replace(/\b(?:F\s?CFA|FCFA|XOF|CFA|F)\b/gi,' ').trim().split(/\s+/)
      let at=words.length;while(at>0&&/^(?:\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d{1,2})?|[xX×*])$/.test(words[at-1]))at--
      const label=words.slice(0,at).join(' ').replace(/^[-•*.\s]+/,'').slice(0,120),tail=words.slice(at).filter(w=>!/^[xX×*]$/.test(w))
      if(!/[A-Za-zÀ-ÿ]{3}/.test(label)||!tail.length||tail.length>9)continue
      const value=part=>part.length>1?part[0].length<=3&&/^\d+$/.test(part[0])&&part.slice(1).every(p=>/^\d{3}$/.test(p))?Number(part.join('')):null:/^\d{1,3}(?:[.,]\d{3})+$/.test(part[0])?Number(part[0].replace(/[.,]/g,'')):Number(part[0].replace(',','.'))
      let best=null
      // Une taille ou une référence peut précéder la quantité : elle reste alors dans la désignation.
      for(let s=0;s<3&&!best;s++)for(let i=s+1;i<tail.length-1&&!best;i++)for(let j=i+1;j<tail.length;j++){
        const name=[label,...tail.slice(0,s)].join(' '),a=value(tail.slice(s,i)),b=value(tail.slice(i,j)),t=value(tail.slice(j))
        if(a>0&&b>0&&t>0&&Math.abs(a*b-t)<=1){best=a<=b?{designation:name,quantite:a,prix:b,montant:t,controle:true}:{designation:name,quantite:b,prix:a,montant:t,controle:true};break}
      }
      // Un nombre isolé, comme une taille ou une référence, n’est pas un montant.
      const alone=tail.length<=3?value(tail):null
      if(!best&&alone>=100&&Number.isSafeInteger(alone))best={designation:label,quantite:null,prix:null,montant:alone,controle:false}
      if(best)out.push(best)
      if(out.length===60)break
    }
    return out
  }
  // --- Images ---------------------------------------------------------------------------------------
  function gray({data,width,height}){
    const out=new Uint8Array(width*height)
    for(let i=0,j=0;i<out.length;i++,j+=4)out[i]=(data[j]*77+data[j+1]*150+data[j+2]*29)>>8
    return out
  }
  // Zone recopiée ailleurs dans la page · blocs identiques déplacés tous du même écart.
  function duplicates(g,w,h,size=12){
    const blocks=[],step=2
    for(let y=0;y+size<=h;y+=step)for(let x=0;x+size<=w;x+=step){
      let sum=0,sq=0,dx=0,dy=0
      for(let j=0;j<size;j++)for(let i=0;i<size;i++){const v=g[(y+j)*w+x+i];sum+=v;sq+=v*v;if(i)dx+=Math.abs(v-g[(y+j)*w+x+i-1]);if(j)dy+=Math.abs(v-g[(y+j-1)*w+x+i])}
      const n=size*size,varr=sq/n-(sum/n)**2
      // Un fond uni ou un simple trait se répète sans rien prouver.
      if(varr<150||dx/n<4||dy/n<4)continue
      let key=''
      for(let j=0;j<4;j++)for(let i=0;i<4;i++){let s=0;for(let b=0;b<3;b++)for(let a=0;a<3;a++)s+=g[(y+j*3+b)*w+x+i*3+a];key+=String.fromCharCode(65+Math.round(s/9/12))}
      blocks.push({key,x,y})
    }
    blocks.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:a.y-b.y||a.x-b.x)
    const votes=new Map()
    for(let i=0;i<blocks.length;i++)for(let j=i+1;j<Math.min(blocks.length,i+9)&&blocks[j].key===blocks[i].key;j++){
      const a=blocks[i],b=blocks[j],dx=b.x-a.x,dy=b.y-a.y
      if(Math.hypot(dx,dy)<size*2)continue
      let diff=0
      for(let k=0;k<size;k++)for(let l=0;l<size;l++)diff+=Math.abs(g[(a.y+k)*w+a.x+l]-g[(b.y+k)*w+b.x+l])
      if(diff/size/size>5)continue
      const flip=dy<0||!dy&&dx<0,key=(flip?-dx:dx)+','+(flip?-dy:dy)
      if(!votes.has(key))votes.set(key,[])
      votes.get(key).push(flip?[b,a]:[a,b])
    }
    const box=list=>{const x=Math.min(...list.map(p=>p.x)),y=Math.min(...list.map(p=>p.y));return {x,y,w:Math.max(...list.map(p=>p.x))+size-x,h:Math.max(...list.map(p=>p.y))+size-y}}
    return [...votes.values()].filter(v=>v.length>=60).sort((a,b)=>b.length-a.length).slice(0,3).map(v=>({count:v.length,from:box(v.map(p=>p[0])),to:box(v.map(p=>p[1]))}))
  }
  // Compression inégale · un bloc retouché après coup réagit autrement à un nouvel enregistrement JPEG.
  function uneven(a,b,w,h,size=16){
    const cells=[]
    for(let y=0;y+size<=h;y+=size)for(let x=0;x+size<=w;x+=size){
      let diff=0,edge=0
      for(let j=0;j<size;j++)for(let i=0;i<size;i++){const k=(y+j)*w+x+i;diff+=Math.abs(a[k]-b[k]);if(i)edge+=Math.abs(a[k]-a[k-1])}
      // Rapporté au contraste, sinon le texte normal ressortirait toujours.
      if(edge/size/size>=3)cells.push({x,y,w:size,h:size,v:diff/(edge+size*size)})
    }
    if(cells.length<12)return []
    const sorted=cells.map(c=>c.v).sort((p,q)=>p-q),mid=sorted[sorted.length>>1],dev=cells.map(c=>Math.abs(c.v-mid)).sort((p,q)=>p-q)[cells.length>>1]||mid*.1||.001
    return cells.filter(c=>c.v>mid+8*dev&&c.v>mid*2.5)
  }
  // Logiciel de retouche inscrit dans le fichier.
  function software(bytes){
    const s=Array.from(bytes.subarray(0,65536),c=>c>31&&c<127?String.fromCharCode(c):' ').join('')
    return ['Adobe Photoshop','GIMP','Paint.NET','Canva','PicsArt','Pixlr','Snapseed','Affinity Photo','CorelDRAW','Illustrator'].filter(n=>s.toLowerCase().includes(n.toLowerCase()))
  }
  // Encre et papier séparés par la moyenne locale · supporte ombres et papier jauni.
  function ink(g,w,h){
    const r=Math.max(8,Math.round(Math.min(w,h)/40)),I=new Float64Array((w+1)*(h+1)),out=new Uint8Array(w*h)
    for(let y=0;y<h;y++){let s=0;for(let x=0;x<w;x++){s+=g[y*w+x];I[(y+1)*(w+1)+x+1]=I[y*(w+1)+x+1]+s}}
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const a=Math.max(0,x-r),b=Math.min(w,x+r+1),c=Math.max(0,y-r),d=Math.min(h,y+r+1),m=(I[d*(w+1)+b]-I[c*(w+1)+b]-I[d*(w+1)+a]+I[c*(w+1)+a])/((b-a)*(d-c))
      if(g[y*w+x]<m-Math.max(12,m*.12))out[y*w+x]=1
    }
    return out
  }
  // Amincissement de Zhang et Suen · un trait devient une ligne d’un pixel.
  function thin(src,w,h){
    const p=src.slice(),at=[-w,-w+1,1,w+1,w,w-1,-1,-w-1]
    for(let x=0;x<w;x++)p[x]=p[(h-1)*w+x]=0
    for(let y=0;y<h;y++)p[y*w]=p[y*w+w-1]=0
    let todo=[];for(let i=0;i<p.length;i++)if(p[i])todo.push(i)
    for(let turn=0,changed=true;changed&&turn<200;turn++){
      changed=false
      for(const phase of [0,1]){
        const drop=[]
        for(const i of todo){
          if(!p[i])continue
          let n=0,flips=0
          for(let k=0;k<8;k++){const v=p[i+at[k]];n+=v;if(!v&&p[i+at[(k+1)%8]])flips++}
          if(n<2||n>6||flips!==1)continue
          const N=p[i+at[0]],E=p[i+at[2]],S=p[i+at[4]],W=p[i+at[6]]
          if(phase?N&&E&&W||N&&S&&W:N&&E&&S||E&&S&&W)continue
          drop.push(i)
        }
        for(const i of drop)p[i]=0
        if(drop.length)changed=true
      }
      todo=todo.filter(i=>p[i])
    }
    return p
  }
  function simplify(pts,tol){
    if(pts.length<3)return pts.slice()
    const keep=new Uint8Array(pts.length),stack=[[0,pts.length-1]];keep[0]=keep[pts.length-1]=1
    while(stack.length){
      const [a,b]=stack.pop(),[ax,ay]=pts[a],dx=pts[b][0]-ax,dy=pts[b][1]-ay,L=Math.hypot(dx,dy)
      let far=0,at=0
      for(let i=a+1;i<b;i++){const d=L?Math.abs((pts[i][0]-ax)*dy-(pts[i][1]-ay)*dx)/L:Math.hypot(pts[i][0]-ax,pts[i][1]-ay);if(d>far){far=d;at=i}}
      if(far>tol){keep[at]=1;stack.push([a,at],[at,b])}
    }
    return pts.filter((_,i)=>keep[i])
  }
  function simplifyRing(pts,tol){
    if(pts.length<4)return pts.slice()
    // Départ sur le sommet le plus éloigné du centre : c’est toujours un vrai angle.
    const cx=pts.reduce((n,p)=>n+p[0],0)/pts.length,cy=pts.reduce((n,p)=>n+p[1],0)/pts.length,far=pts.reduce((m,p,i)=>Math.hypot(p[0]-cx,p[1]-cy)>Math.hypot(pts[m][0]-cx,pts[m][1]-cy)?i:m,0)
    const turn=[...pts.slice(far),...pts.slice(0,far)];turn.push(turn[0])
    return simplify(turn,tol).slice(0,-1)
  }
  const length=pts=>pts.reduce((n,p,i)=>i?n+Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1]):0,0)
  // Plan papier → lignes brisées. Les tracés courts, surtout du texte, sont écartés.
  function vectorize(g,w,h,{min=30,tol=1.8}={}){
    // Une diagonale est ignorée quand un pixel droit relie déjà les deux points : sinon chaque marche d’un trait incliné devient un croisement.
    const p=thin(ink(g,w,h),w,h),straight=[-w,1,w,-1],slant=[[-w,1],[w,1],[w,-1],[-w,-1]],around=i=>[...straight.filter(d=>p[i+d]).map(d=>i+d),...slant.filter(([a,b])=>p[i+a+b]&&!p[i+a]&&!p[i+b]).map(([a,b])=>i+a+b)],xy=i=>[i%w,Math.floor(i/w)],used=new Set(),lines=[]
    const edge=(a,b)=>a<b?a*1e8+b:b*1e8+a
    const walk=(from,to)=>{
      const path=[from,to];used.add(edge(from,to))
      for(let prev=from,cur=to;;){
        const next=around(cur).filter(j=>j!==prev&&!used.has(edge(cur,j)))
        // À un croisement, le tracé s’arrête ; ailleurs il avance vers le voisin direct.
        if(!next.length||around(cur).length>2&&next.length>1)break
        const n=next[0];used.add(edge(cur,n));path.push(n);prev=cur;cur=n
        if(cur===from)break
      }
      return path
    }
    const live=[];for(let i=0;i<p.length;i++)if(p[i])live.push(i)
    for(const only of [true,false])for(const i of live){const n=around(i);if(only&&n.length===2)continue;for(const j of n)if(!used.has(edge(i,j)))lines.push(walk(i,j).map(xy))}
    return join(lines).filter(l=>length(l)>=min).map(l=>simplify(l,tol))
  }
  // Recolle les tronçons coupés aux croisements lorsqu’un seul prolongement est possible.
  function join(lines){
    const ends=new Map(),key=q=>q.join(),add=(l,e)=>{const k=key(l.at(e));if(!ends.has(k))ends.set(k,new Set());ends.get(k).add(l)},drop=(l,e)=>ends.get(key(l.at(e)))?.delete(l)
    const live=new Set(lines);for(const l of live){add(l,0);add(l,-1)}
    for(const l of [...live])for(let again=true;again&&live.has(l);){
      again=false
      for(const e of [0,-1]){
        const mates=[...ends.get(key(l.at(e)))||[]].filter(x=>x!==l)
        if(mates.length!==1||key(l[0])===key(l.at(-1)))continue
        const m=mates[0];if(m.length+l.length>50000)continue
        for(const x of [l,m]){drop(x,0);drop(x,-1)}
        live.delete(m)
        const tail=key(m[0])===key(l.at(e))?m.slice(1):m.slice(0,-1).reverse()
        if(e)l.push(...tail);else l.unshift(...tail.reverse())
        add(l,0);add(l,-1);again=true;break
      }
    }
    return [...live]
  }
  // Orthophoto → limite d’une zone de teinte homogène autour du point touché.
  function region({data,width:w,height:h},x,y,tol=28){
    x=Math.round(x);y=Math.round(y)
    if(!(x>=0&&y>=0&&x<w&&y<h))fail('Touchez un point de l’image.')
    const mean=(px,py)=>{const s=[0,0,0];let n=0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const a=px+i,b=py+j;if(a<0||b<0||a>=w||b>=h)continue;const k=(b*w+a)*4;for(let c=0;c<3;c++)s[c]+=data[k+c];n++}return s.map(v=>v/n)}
    const seed=mean(x,y),inside=new Uint8Array(w*h),stack=[y*w+x];inside[y*w+x]=1
    let count=0,edge=false
    while(stack.length){
      const i=stack.pop(),px=i%w,py=(i-px)/w;count++
      if(!px||!py||px===w-1||py===h-1)edge=true
      for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nx=px+a,ny=py+b,j=ny*w+nx
        if(nx<0||ny<0||nx>=w||ny>=h||inside[j])continue
        const c=mean(nx,ny)
        if(Math.hypot(c[0]-seed[0],c[1]-seed[1],c[2]-seed[2])<=tol){inside[j]=1;stack.push(j)}
      }
    }
    if(count<60)fail('Zone trop petite. Touchez une partie uniforme ou augmentez la tolérance.')
    if(count>w*h*.9)fail('Toute l’image est retenue. Réduisez la tolérance.')
    // La moyenne 3 × 3 rogne un pixel au bord : il est rendu, sinon la surface serait toujours sous-estimée.
    const core=inside.slice()
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(core[y*w+x])for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]])if(x+a>=0&&y+b>=0&&x+a<w&&y+b<h)inside[(y+b)*w+x+a]=1
    // Contour extérieur par suivi de bord : les trous (arbre, bâtiment) sont ignorés.
    const dirs=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]],is=(a,b)=>a>=0&&b>=0&&a<w&&b<h&&inside[b*w+a]
    let start=-1;for(let i=0;i<inside.length;i++)if(inside[i]){start=i;break}
    const ring=[];let cx=start%w,cy=Math.floor(start/w),dir=0
    const sx=cx,sy=cy
    for(let n=0;n<w*h*4;n++){
      ring.push([cx,cy])
      let k=0;for(;k<8;k++){const d=(dir+6+k)%8;if(is(cx+dirs[d][0],cy+dirs[d][1])){dir=d;break}}
      if(k===8)break
      cx+=dirs[dir][0];cy+=dirs[dir][1]
      if(cx===sx&&cy===sy)break
    }
    const pts=simplifyRing(ring,Math.max(2,Math.sqrt(count)*.02))
    if(pts.length<3)fail('Contour introuvable. Déplacez le point ou la tolérance.')
    return {ring:pts,count,edge}
  }
  // Pixels → terrain. Deux points au moins ; à partir de trois, l’écart moyen est contrôlable.
  function calibrate(points){
    if(points.length<2)fail('Deux points de calage au moins sont nécessaires.')
    const n=points.length,m=[0,0,0,0];for(const p of points){m[0]+=p.px/n;m[1]-=p.py/n;m[2]+=p.x/n;m[3]+=p.y/n}
    let a=0,b=0,d=0
    for(const p of points){const u=p.px-m[0],v=-p.py-m[1],X=p.x-m[2],Y=p.y-m[3];a+=u*X+v*Y;b+=u*Y-v*X;d+=u*u+v*v}
    if(d<100)fail('Points de calage trop proches sur l’image.')
    a/=d;b/=d
    const scale=Math.hypot(a,b)
    if(!(scale>0))fail('Points de calage confondus sur le terrain.')
    const apply=([px,py])=>{const u=px-m[0],v=-py-m[1];return [m[2]+a*u-b*v,m[3]+b*u+a*v]}
    const gaps=points.map(p=>{const q=apply([p.px,p.py]);return Math.hypot(q[0]-p.x,q[1]-p.y)})
    return {apply,scale,gaps,rms:n>2?Math.sqrt(gaps.reduce((s,g)=>s+g*g,0)/n):null}
  }
  // Tracés d’un PDF vectoriel, en points PDF, axe Y vers le haut. Les masques et surfaces blanches sans contour sont ignorés.
  const times=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]]
  function pdfLines({fnArray:fn,argsArray:args},O,max=60000){
    let at=[1,0,0,1,0,0],count=0;const stack=[],out=[],paint=new Set([O.stroke,O.closeStroke,O.fillStroke,O.eoFillStroke,O.closeFillStroke,O.closeEOFillStroke]),surface=new Set([O.fill,O.eoFill])
    fn.forEach((f,i)=>{
      const v=args[i]
      if(f===O.save||f===O.paintFormXObjectBegin){stack.push(at);if(f!==O.save&&v?.[0])at=times(at,Array.from(v[0]))}
      else if(f===O.restore||f===O.paintFormXObjectEnd)at=stack.pop()||at
      else if(f===O.transform)at=times(at,Array.from(v))
      else if(f===O.constructPath&&(paint.has(v[0])||surface.has(v[0]))){
        const d=v[1]?.[0];if(!d)return
        const put=(x,y)=>[at[0]*x+at[2]*y+at[4],at[1]*x+at[3]*y+at[5]];let line=null,pen=null
        const end=()=>{if(line?.length>1&&length(line)>.05){count+=line.length;if(count>max)fail('PDF trop chargé : '+max.toLocaleString('fr-FR')+' points au maximum. Exportez une partie du plan.');out.push({points:line,fill:surface.has(v[0])})}line=null}
        const curve=(...c)=>{const p=pen,n=12;for(let k=1;k<=n;k++){const t=k/n,u=1-t;line.push(c.length===3?put(u*u*u*p[0]+3*u*u*t*c[0][0]+3*u*t*t*c[1][0]+t*t*t*c[2][0],u*u*u*p[1]+3*u*u*t*c[0][1]+3*u*t*t*c[1][1]+t*t*t*c[2][1]):put(u*u*p[0]+2*u*t*c[0][0]+t*t*c[1][0],u*u*p[1]+2*u*t*c[0][1]+t*t*c[1][1]))}pen=c.at(-1)}
        for(let k=0;k<d.length;){
          const op=d[k++]
          if(op===0){end();pen=[d[k++],d[k++]];line=[put(...pen)]}
          else if(op===1){pen=[d[k++],d[k++]];line?.push(put(...pen))}
          else if(op===2){curve([d[k++],d[k++]],[d[k++],d[k++]],[d[k++],d[k++]])}
          else if(op===3){curve([d[k++],d[k++]],[d[k++],d[k++]])}
          else if(op===4){if(line?.length>1){const [a,b]=[line[0],line.at(-1)];if(Math.hypot(a[0]-b[0],a[1]-b[1])>1e-6)line.push([...a])}}
          else break
        }
        end()
      }
    })
    return out
  }
  function dxf(lines,texts=[]){
    const out=['0','SECTION','2','HEADER','9','$ACADVER','1','AC1009','0','ENDSEC','0','SECTION','2','ENTITIES'],f=v=>v.toFixed(3)
    for(const l of lines){
      const closed=l.length>3&&Math.hypot(l[0][0]-l.at(-1)[0],l[0][1]-l.at(-1)[1])<1e-6,pts=closed?l.slice(0,-1):l
      out.push('0','POLYLINE','8','VECTORISATION','66','1','70',closed?'1':'0','10','0','20','0','30','0')
      for(const p of pts)out.push('0','VERTEX','8','VECTORISATION','10',f(p[0]),'20',f(p[1]),'30','0')
      out.push('0','SEQEND','8','VECTORISATION')
    }
    // Le format R12 n’accepte que l’ASCII : les autres lettres passent par leur code Unicode.
    const ascii=t=>String(t).replace(/[\r\n]+/g,' ').slice(0,200).replace(/[^\x20-\x7e]/g,c=>'\\U+'+c.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0'))
    for(const t of texts)out.push('0','TEXT','8','TEXTES','10',f(t.at[0]),'20',f(t.at[1]),'30','0','40',f(Math.max(.01,t.size)),'1',ascii(t.text),'50',f(t.angle||0))
    return [...out,'0','ENDSEC','0','EOF',''].join('\r\n')
  }
  globalThis.landVision=Object.freeze({classify,invoice,items,taxes,gray,duplicates,uneven,software,ink,thin,simplify,simplifyRing,vectorize,region,calibrate,pdfLines,dxf,length})
})()
