// GraphQL en lecture : droits de la clé, profondeur, coût, formes refusées. Compression Brotli des fichiers de l’application.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {brotliDecompressSync} from 'node:zlib'
import {get} from 'node:http'
import {open} from './fixtures/agence-essai.mjs'

test('GraphQL : mêmes droits que l’API, limites calculées avant la lecture',async t=>{
  const {boss,add,base}=await open(t),plot=await add(boss,'parcelles',{designation:'Lot "A"',commune:'Cocody'}),file=await add(boss,'dossiers',{objet:'D1',parcelle:plot})
  const key=async scope=>(await boss('open',{action:'key',label:'G',scope,days:7})).data,k=await key(['parcelles','dossiers']),small=await key(['dossiers'])
  const ask=(query,more={},secret=k.secret)=>fetch(base+'v1/graphql',{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({query,...more})}).then(async r=>({status:r.status,...await r.json()}))
  const r=await ask('query Un($n: Int!){ d: dossiers(id: $n){ id objet parcelle { ...P } } __typename } fragment P on parcelles { designation commune __typename }',{variables:{n:file}})
  assert.equal(r.status,200,JSON.stringify(r.errors));assert.deepEqual(r.data,{d:[{id:file,objet:'D1',parcelle:{designation:'Lot "A"',commune:'Cocody',__typename:'parcelles'}}],__typename:'Query'})
  assert.equal((await ask('{ dossiers(limite: 1){ parcelle } }')).data.dossiers.length,1)
  // Un lien ne donne pas accès à un registre hors de la clé.
  let no=await ask('{ dossiers { parcelle { designation } } }',{},small.secret);assert.equal(no.status,403);assert.equal(no.data,undefined);assert.equal((await ask('{ parcelles { id } }',{},small.secret)).status,403)
  for(const [q,re] of [['mutation { x }',/Lecture seule/],['{ __schema { types { name } } }',/Introspection/],['{ inconnu { id } }',/inconnu/],['{ personnel { nom } }',/inconnu|autoris/],['{ dossiers { secret } }',/inconnu/],['{ dossiers }',/Choisissez/],['{ dossiers { objet { id } } }',/sous-champ/],['{ dossiers { id ',/incomplète/],['{ dossiers(limite: 501){ id } }',/limite/],
    ['{ parcelles { ...A } } fragment A on parcelles { ...B } fragment B on parcelles { ...A }',/boucle/],['{ dossiers(limite:500){ '+Array.from({length:60},(_,i)=>'a'+i+': objet').join(' ')+' } }',/coûteuse/],['{ constructor { id } }',/inconnu/],['{ dossiers { __proto__ } }',/inconnu/],['{ a: dossiers{id} a: parcelles{id} }',/alias/],['{'.repeat(3000),/imbriquée|inattendu|Sélection/],['x'.repeat(10001),/caractères/]]){
    const e=await ask(q);assert.ok([400,403].includes(e.status),q.slice(0,60)+' '+e.status);assert.match(e.errors[0].message,re)
  }
  const calls=(await boss('open',{action:'key-log',id:k.id})).data.calls;assert.ok(calls.some(c=>c.route==='graphql'&&c.sheet==='parcelles'));assert.ok(calls.some(c=>c.route==='graphql refusé'))
  const text=await fetch(base+'v1/graphql-schema',{headers:{Authorization:'Bearer '+small.secret}}).then(r=>r.text());assert.match(text,/type dossiers \{/);assert.doesNotMatch(text,/type parcelles/)
})
test('Brotli pour les navigateurs qui l’acceptent, gzip pour les autres',async t=>{
  const {base}=await open(t),load=enc=>new Promise((ok,no)=>get(base.replace('/api/','/app.js'),{headers:{'Accept-Encoding':enc}},r=>{const c=[];r.on('data',x=>c.push(x)).on('end',()=>ok({enc:r.headers['content-encoding'],body:Buffer.concat(c)}))}).on('error',no))
  const br=await load('gzip, deflate, br'),gz=await load('gzip'),raw=await load('identity');assert.deepEqual([br.enc,gz.enc,raw.enc],['br','gzip',undefined]);assert.ok(brotliDecompressSync(br.body).equals(raw.body));assert.ok(br.body.length<gz.body.length)
})
