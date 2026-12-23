// État réel des sources ouvertes utilisées par l’application · mesuré par le serveur, jamais saisi.
// Adresses fixes, réponse de quelques octets : aucune donnée de l’agence ne part.
export const SOURCES=[
  {key:'sentinel',nom:'Images satellite Sentinel-2',usage:'Imagerie et relief',url:'https://sentinel-cogs.s3.us-west-2.amazonaws.com/?list-type=2&max-keys=1&prefix=sentinel-s2-l2a-cogs/30/N/',ok:/<ListBucketResult/},
  {key:'relief',nom:'Relief Copernicus 30 m',usage:'Imagerie et relief',url:'https://copernicus-dem-30m.s3.amazonaws.com/?list-type=2&max-keys=1',ok:/<ListBucketResult/},
  {key:'overture',nom:'Bâtiments et voies Overture Maps',usage:'Environnement du terrain',url:'https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&max-keys=1&prefix=release/',ok:/<ListBucketResult/},
  {key:'horodatage',nom:'Horodatage OpenTimestamps',usage:'Preuves de date',url:'https://a.pool.opentimestamps.org/',ok:/./},
  {key:'chaine',nom:'Lecture de la chaîne Bitcoin',usage:'Preuves de date',url:'https://blockstream.info/api/blocks/tip/height',ok:/^\d+\s*$/}
]
const LIFE=60000
export function landHealth({call=fetch,clock=Date.now,timeout=8000}={}){
  let last=null,running=null
  async function one(s){
    const began=clock(),out={key:s.key,nom:s.nom,usage:s.usage,hote:new URL(s.url).host}
    try{
      const r=await call(s.url,{redirect:'error',signal:AbortSignal.timeout(timeout),headers:{'User-Agent':'controle-disponibilite'}})
      const reader=r.body?.getReader();let text='',size=0
      if(reader)for(;size<4096;){const {done,value}=await reader.read();if(done)break;size+=value.length;text+=Buffer.from(value).toString('latin1')}
      reader?.cancel().catch(()=>{})
      const good=r.status===200&&s.ok.test(text)
      return {...out,etat:good?'Répond':'Réponse inattendue',code:r.status,ms:clock()-began}
    }catch(e){return {...out,etat:'Ne répond pas',code:null,ms:clock()-began,cause:e?.name==='TimeoutError'?'Délai dépassé':'Connexion refusée ou interrompue'}}
  }
  // Une mesure récente est rendue avec son heure plutôt que refaite.
  return ()=>{
    if(last&&clock()-Date.parse(last.at)<LIFE)return Promise.resolve({...last,recent:true})
    return running||=Promise.all(SOURCES.map(one)).then(sources=>last={at:new Date(clock()).toISOString(),sources}).finally(()=>{running=null})
  }
}
