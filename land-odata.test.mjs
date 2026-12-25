// Interface de données : demandes telles que les écrit un client OData (Power Query), et CSV relu comme le fait un import strict.
// Ce ne sont pas des essais dans Power BI ni dans Metabase : seuls les échanges décrits par les normes sont contrôlés.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {open} from './fixtures/agence-essai.mjs'
import {OPEN} from './land-open.mjs'

const setup=async t=>{
  const o=await open(t),key=async(scope,more={})=>(await o.boss('open',{action:'key',label:'BI',scope,days:7,...more})).data.secret
  const get=(path,secret,headers={})=>fetch(o.base+'v1/odata'+path,{headers:{Accept:'application/json;odata.metadata=minimal;q=1.0,application/json;odata.streaming=true;q=0.9',...(secret?{Authorization:'Basic '+Buffer.from('bi:'+secret).toString('base64')}:{}),'OData-MaxVersion':'4.0','User-Agent':'Microsoft.Data.Mashup',...headers}})
  return {...o,key,get}
}
test('OData : découverte, types annoncés et rendus, pages, filtres et droits de la clé',async t=>{
  const {boss,key,get,base}=await setup(t)
  for(let i=0;i<1100;i+=100)assert.equal((await boss('land-rows',{ops:Array.from({length:100},(_,k)=>({op:'add',sheet:'parcelles',cells:{designation:'BI '+(i+k),commune:k%2?'Cocody':'L’Île d\'Or',surface:i+k+.5}}))})).status,200)
  const all=await key(OPEN),second=await key(OPEN);assert.ok(OPEN.length<110,'au-delà, répartir les appels sur plusieurs clés')
  // Premier appel sans identité : le client demande alors le nom et le mot de passe.
  const first=await get('/');assert.equal(first.status,401);assert.match(first.headers.get('www-authenticate'),/^Basic/);assert.equal((await first.json()).error.code,'401')
  const service=await get('/',all);assert.equal(service.headers.get('odata-version'),'4.0');assert.match(service.headers.get('content-type'),/odata\.metadata=minimal/);const root=await service.json();assert.equal(root.value.length,OPEN.length)
  const meta=await get('/$metadata',all,{Accept:'application/xml'}),xml=await meta.text();assert.match(meta.headers.get('content-type'),/^application\/xml/)
  // XML bien formé, chaque nom unique, chaque type connu.
  const sets={};for(const [,name,body] of xml.matchAll(/<EntityType Name="(\w+)">(.*?)<\/EntityType>/gs))sets[name]=Object.fromEntries([...body.matchAll(/<Property Name="(\w+)" Type="([\w.]+)"/g)].map(m=>{return [m[1],m[2]]}))
  assert.equal(Object.keys(sets).length,OPEN.length);for(const [,b] of xml.matchAll(/<EntityType Name="\w+">(.*?)<\/EntityType>/gs)){const n=[...b.matchAll(/<Property Name="(\w+)"/g)].map(m=>m[1]);assert.equal(new Set(n).size,n.length)}
  try{execFileSync('python3',['-I','-c','import sys,xml.dom.minidom as m;m.parseString(sys.stdin.buffer.read())'],{input:xml})}catch(e){if(e.code!=='ENOENT')throw e}
  const fits={'Edm.Int64':Number.isSafeInteger,'Edm.Double':Number.isFinite,'Edm.Boolean':v=>typeof v==='boolean','Edm.Date':v=>/^\d{4}-\d\d-\d\d$/.test(v),'Edm.DateTimeOffset':v=>/Z$/.test(v),'Edm.String':v=>typeof v==='string'}
  for(const name of OPEN){
    const r=await get('/'+name+'?$top=200',all);assert.equal(r.status,200,name)
    const page=await r.json(),raw=(await (await fetch(base+'v1/'+name+'?limit=200',{headers:{Authorization:'Bearer '+second}})).json()).donnees;assert.equal(page.value.length,raw.length,name)
    page.value.forEach((row,i)=>{assert.deepEqual(Object.keys(row),Object.keys(sets[name]));for(const [k,v] of Object.entries(row)){if(v!==null)assert.ok(fits[sets[name][k]](v),name+'.'+k);else assert.ok(raw[i][k]===null||raw[i][k]==='',name+'.'+k+' perd la valeur '+raw[i][k])}})
  }
})
test('OData : suite de pages sans trou, sélection, filtre, tri, compte et refus',async t=>{
  const {boss,key,get,base}=await setup(t);for(let i=0;i<1100;i+=100)await boss('land-rows',{ops:Array.from({length:100},(_,k)=>({op:'add',sheet:'parcelles',cells:{designation:'BI '+(i+k),commune:k%2?'Cocody':"L'Ile",surface:i+k+.5}}))})
  const k=await key(['parcelles']),read=async p=>{const r=await get(p,k);return {status:r.status,...await r.json()}}
  let url='/parcelles?%24select=id%2Cdesignation&%24count=true',ids=[],pages=0,total
  while(url){const p=await read(url);total=p['@odata.count'];assert.deepEqual(Object.keys(p.value[0]),['id','designation']);ids.push(...p.value.map(r=>r.id));pages++;const next=p['@odata.nextLink'];if(next)assert.ok(next.startsWith(base+'v1/odata/parcelles?'));url=next?.slice((base+'v1/odata').length)}
  assert.equal(pages,2);assert.equal(ids.length,total);assert.equal(new Set(ids).size,total);assert.ok(total>=1100)
  assert.equal(await (await get('/parcelles/$count',k)).text(),String(total))
  const cheap=await read("/parcelles?$filter=commune%20eq%20'L''Ile'%20and%20(surface%20lt%2010%20or%20surface%20ge%201098)&$orderby=id%20desc&$top=3");assert.deepEqual(cheap.value.map(r=>r.surface),[1098.5,8.5,6.5])
  assert.equal((await read('/parcelles?$top=1050&$select=id')).value.length,1000);const tail=await read((await read('/parcelles?$top=1050&$select=id'))['@odata.nextLink'].split('odata').slice(1).join('odata'));assert.equal(tail.value.length,50);assert.equal(tail['@odata.nextLink'],undefined)
  assert.equal((await read('/parcelles?$top=0')).value.length,0);assert.equal((await read('/parcelles('+ids[0]+')')).id,ids[0])
  assert.equal((await read('/parcelles?$filter=modifie%20ge%202020-01-01T00:00:00Z&$top=1')).value.length,1)
  // Une option non prise en charge est refusée : l’outil ne reçoit jamais un résultat faux sans le savoir.
  for(const [p,s] of [['/dossiers',403],['/personne',404],['/parcelles?$expand=x',501],["/parcelles?$filter=contains(commune,'x')",501],['/parcelles?$filter=surface%20eq%20%27x%27',400],['/parcelles?$filter=surface%20gt',400],['/parcelles?$orderby=commune',501],['/parcelles?$select=secret',400],['/parcelles?$top=-1',400],['/parcelles(999999999)',404],['/parcelles?$format=atom',406],['/constructor',404]]){const r=await read(p);assert.equal(r.status,s,p);assert.ok(r.error.message)}
  assert.equal((await fetch(base+'v1/odata/parcelles',{method:'POST',body:'{}',headers:{Authorization:'Bearer '+k}})).status,405)
  assert.equal((await get('/parcelles',k.slice(0,-1)+(k.endsWith('0')?'1':'0'))).status,401)
  const calls=(await boss('open',{action:'key-log',id:1})).data.calls;assert.ok(calls.some(c=>c.route==='OData'&&c.sheet==='parcelles'))
})
test('CSV et JSON : import strict, sans colonne décalée ni nombre abîmé',async t=>{
  const {boss,add,key,base}=await setup(t);await add(boss,'parcelles',{designation:'Lot "A", îlot 4',commune:'Cocody',surface:-0||12.5,note:'ligne 1\nligne 2'});const headers={Authorization:'Bearer '+await key(['parcelles'])}
  const res=await fetch(base+'v1/parcelles?format=csv&limit=1000',{headers}),text=await res.text(),json=await (await fetch(base+'v1/parcelles?limit=1000',{headers})).json();assert.match(res.headers.get('content-type'),/^text\/csv/)
  const rows=[[]];let cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=c}else if(c==='"')quoted=true;else if(c===','){rows.at(-1).push(cell);cell=''}else if(c==='\r'){assert.equal(text[++i],'\n');rows.at(-1).push(cell);cell='';rows.push([])}else cell+=c}rows.at(-1).push(cell)
  const [head,...data]=rows;assert.equal(data.length,json.donnees.length);assert.ok(rows.every(r=>r.length===head.length));const at=head.indexOf('designation'),hit=data.find(r=>r[at]==='Lot "A", îlot 4');assert.equal(hit[head.indexOf('surface')],'12.5');assert.equal(hit[head.indexOf('note')],'ligne 1\nligne 2')
})
