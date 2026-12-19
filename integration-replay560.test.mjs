// Reprise sur deux bases SQLite isolées, le transport HTTP tourne en boucle locale.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {application} from './server.mjs'

async function agency(t){
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>{
    res.statusCode=e.status||500
    res.end(JSON.stringify({error:e.message}))
  }))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();app.close()})
  let cookie=''
  async function req(path,data,status=200,method=data?'POST':'GET'){
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,
      {method,headers:{cookie,'content-type':'application/json'},body:JSON.stringify(data)})
    const body=await response.json()
    assert.equal(response.status,status,path+' '+(body.error||''))
    if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0]
    return body
  }
  await req('auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
  return req
}

test('EX485 · reprise après ligne rejetée et réponse perdue, concurrente puis après restauration',async t=>{
  const req=await agency(t)
  const batch={kind:'contacts',register:'fichier 2026-A',rows:[
    {_line:2,name:'Reprise 001',role:'Prospect',phone:'0101020304',identity:'000123'},
    {_line:9,name:'',role:'Prospect',phone:'0101020305'}
  ]}
  const send=()=>req('backup/import',batch)
  const first=await send()
  assert.equal(first.imported,1)
  assert.equal(first.errors[0].row,9)
  batch.rows[1].name='Reprise 002'
  const attempts=await Promise.all([send(),send()])
  assert.equal(attempts.reduce((n,r)=>n+r.imported,0),1)
  assert.equal(attempts.reduce((n,r)=>n+r.replayed,0),3)
  const snapshot=await req('backup/export')
  const keys=snapshot.data.idempotencyKeys.filter(r=>r.token.startsWith('migration:'))
  assert.equal(keys.length,2)
  assert.doesNotMatch(JSON.stringify(keys),/fichier 2026|Reprise 00|010102030/)
  await req('backup/restore',{mode:'replace',snapshot})
  batch.rows.reverse()
  assert.equal((await send()).replayed,2)
  batch.rows[1].name='Tentative de substitution'
  const conflict=await send()
  assert.equal(conflict.imported,0)
  assert.equal(conflict.errors[0].row,2)
  const contacts=(await req('contacts')).filter(r=>r.name.startsWith('Reprise '))
  assert.equal(contacts.length,2)
  assert.equal(contacts.find(c=>c.name==='Reprise 001').identity,'000123')
  await req('backup/import',{...batch,rows:[batch.rows[0],batch.rows[0]]},422)
})

test('EX487 · deux pages binaires liées, rejet en cas d’altération et réouverture sur un poste vierge',async t=>{
  const a=await agency(t)
  await a('scanner/config',{enabled:true,keepOriginalImage:true},200,'PUT')
  const pages=[],hashes=[],images=[]
  for(const size of [192,512]){
    const png=readFileSync(new URL('./public/icon'+size+'.png',import.meta.url))
    const imageDataUrl='data:image/png;base64,'+png.toString('base64')
    const {scanId}=await a('scanner/extract',{category:'document',imageDataUrl})
    images.push(imageDataUrl)
    pages.push(scanId+'R')
    hashes.push(createHash('sha256').update(png).digest('hex'))
  }
  const packet=await a('caseFiles',{linkedId:1,stage:'review',caseType:'documentPacket',evidence:'Essai',details:{
    reference:'Essai PJ',version:1,signed:'2024-01-01',pages:pages.join(' '),hashes:hashes.join(' '),order:'Validé',
    source:'Réception en ligne',inspection:'À contrôler'}},201)
  const snapshot=await a('backup/export')
  const b=await agency(t)
  const damaged=structuredClone(snapshot)
  damaged.data.documentFaces[pages[0]]=images[1]
  damaged.checksum=createHash('sha256').update(JSON.stringify(damaged.data)).digest('hex')
  const invalid=await b('backup/restore',{snapshot:damaged,mode:'replace'},422)
  assert.match(invalid.error,/Page manquante/)
  assert.equal((await b('backup/restore',{snapshot,mode:'dry-run'})).linkedPageCount,2)
  await b('scanner/scans/'+pages[0].slice(0,-1),undefined,404)
  assert.equal((await b('backup/restore',{snapshot,mode:'replace'})).linkedPageCount,2)
  const file=(await b('state')).caseFiles.find(c=>c.id===packet.id)
  assert.equal(file.linkedId,packet.linkedId)
  assert.deepEqual(file.details.pages.split(' '),pages)
  for(const [i,face] of pages.entries()){
    assert.equal((await b('scanner/scans/'+face.slice(0,-1))).image,images[i])
  }
  assert.deepEqual((await b('backup/export')).data.documentFaces,snapshot.data.documentFaces)
})
