// Reculs par rapport aux voies ouvertes (OpenStreetMap, par Overture Maps) déjà lues autour d’un terrain · calcul sans écran.
// Le tracé communautaire suit à peu près l’axe : il signale un recul à mesurer, il ne prouve ni l’alignement ni l’emprise.
;(()=>{
  const nf=(v,d=1)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d})
  // Correspondance avec les éléments du registre des reculs. Une classe absente n’a pas de règle à appliquer.
  const KINDS={motorway:'Autoroute',trunk:'Route nationale ou voie express',primary:'Route principale',secondary:'Route secondaire',tertiary:'Route de desserte',residential:'Rue',living_street:'Rue',track:'Piste rurale'},MARGIN=15
  // roads : [{classe,nom,d,source}] où d est la distance du contour au tracé. span : rayon réellement couvert autour du contour.
  function roads(ctx,row,list,{version='',span=Infinity}={}){
    const best=new Map(),src='OpenStreetMap par Overture Maps '+version
    for(const x of list){const k=KINDS[x.classe];if(k&&!(best.get(k)?.d<=x.d))best.set(k,x)}
    const out=[]
    for(const kind of new Set(Object.values(KINDS))){
      const r=landChecks.rule(ctx,kind,row.commune),x=best.get(kind);if(!r&&!x)continue
      const link=r?{sheet:'reculs',id:r.id}:{},name=x&&kind+(x.nom?' · '+x.nom:'')+' à '+nf(x.d)+' m'
      if(!r)out.push({tone:'off',kind,title:'Recul non saisi',detail:name+'. Saisissez la distance et son texte dans « Reculs ».',d:x.d})
      else if(span<r.distance&&!(x&&x.d<r.distance))out.push({tone:'warn',kind,title:'Recul non contrôlé en entier',detail:'La recherche couvre '+nf(Math.max(0,span),0)+' m autour du contour, pour '+landChecks.cited(r)+'. Augmentez le rayon.',d:x?.d??null,...link})
      else if(!x)out.push({tone:'off',kind,title:'Aucune voie dans la source',detail:kind+' · rien dans la zone lue. Cela ne prouve pas l’absence.',d:null,...link})
      else{
        const short=x.d<r.distance,doubt=Math.abs(x.d-r.distance)<=MARGIN,edge=r.depuis==='Bord'
        const why=edge?' Le recul se compte depuis le bord de la voie, absent de la source : la distance réelle est plus courte.':doubt?' Écart dans la marge du tracé.':''
        out.push({tone:short&&!doubt?'danger':short||doubt||edge?'warn':'ok',kind,title:short&&!doubt?'Recul insuffisant selon le tracé ouvert':short||doubt||edge?'Recul à mesurer sur place':'Recul respecté selon le tracé ouvert',detail:name+' pour '+landChecks.cited(r)+'.'+why,d:x.d,...link})
      }
    }
    const rank={danger:0,warn:1,ok:2,off:3}
    return {list:out.sort((a,b)=>rank[a.tone]-rank[b.tone]||(a.d??1e9)-(b.d??1e9)),source:src+', ODbL 1.0',limits:'Tracé communautaire, proche de l’axe, sans largeur d’emprise. Écart possible de plus de '+MARGIN+' m. Mesurez sur place et consultez le service de la voirie.'}
  }
  // Dernière lecture de chaque terrain, pour la fiche de contrôle. Elle s’efface à la fermeture et si le contour change.
  let owner='',seen=new Map()
  const mark=s=>s.pts.map(p=>p.map(n=>n.toFixed(2)).join()).join(' ')
  const mine=()=>{const id=typeof sessionUser==='undefined'?'':String(sessionUser?.id??'');if(id!==owner){owner=id;seen=new Map()}return seen}
  const keep=(id,s,list,about)=>{const m=mine();if(m.size>200)m.clear();m.set(id,{mark:mark(s),list,about})}
  const read=(ctx,row,s)=>{const x=mine().get(row.id);return x&&x.mark===mark(s)?roads(ctx,row,x.list,x.about):null}
  globalThis.landSetback=Object.freeze({roads,keep,read,KINDS,MARGIN})
})()
