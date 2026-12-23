// Passage programmé des surveillances satellite · serveur permanent seulement : un hébergement à la demande n’a pas de minuterie.
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-geo.js'
import './public/land-earth.js'
import './public/land-watch.js'

const DAY=864e5
export function landWatches({list,batch,jobs,earth,agencyId,now=()=>new Date()}){
  const rows=sheet=>list('landRows').filter(r=>r.sheet===sheet).map(r=>({id:r.id,...r.cells}))
  const robot={id:'surveillance',login:'Surveillance satellite',name:'Surveillance satellite',role:'foncier'}
  const today=()=>now().toISOString().slice(0,10),every=w=>globalThis.landWatch.DAYS[w.frequence]||30
  const sync=()=>{for(const w of rows('surveillances'))if(w.active){const due=w.passage?Date.parse(w.passage)+every(w)*DAY-now().getTime():0;jobs.add('veille',w.id,Math.max(0,due))}}
  async function follow(ref){
    const w=rows('surveillances').find(x=>x.id===Number(ref));if(!w?.active)return
    // Une vérification lancée à la main repousse le passage suivant.
    const rest=w.passage?Date.parse(w.passage)+every(w)*DAY-now().getTime():0;if(rest>DAY/2)return {later:rest,note:'Déjà vérifiée le '+w.passage}
    const plot=rows('parcelles').find(p=>p.id===w.parcelle);if(!plot)return
    const date=today(),r=await globalThis.landWatch.check(q=>earth.read(new URLSearchParams(q),'veille-'+agencyId),plot,{today:date,since:w.depuis,last:w.image})
    // La surveillance a pu être arrêtée ou supprimée pendant la lecture des images.
    const live=rows('surveillances').find(x=>x.id===w.id);if(!live?.active)return
    batch(globalThis.landWatch.ops(live,r,date),'veille-'+w.id+'-'+date+'-'+now().getTime().toString(36),robot)
    return {later:(r.wait&&!r.same?Math.min(7,every(w)):every(w))*DAY,note:r.wait||''}
  }
  return {sync,follow}
}
