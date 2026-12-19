import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {application} from './server.mjs'
import {prepare} from './scripts/fixtures-sales.mjs'
import {apply} from './effects-sales.mjs'

async function reservation(t){
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  t.after(()=>{server.close();app.close()})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port+'/api/'
  async function session(login,password,code){
    const r=await fetch(base+'auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login,password,code})})
    assert.equal(r.status,200)
    const cookie=r.headers.get('set-cookie').split(';')[0]
    return async(path,data,method=data?'POST':'GET',expected)=>{
      const result=await fetch(base+path,{method,headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(data)})
      const body=await result.json()
      assert.ok(expected?result.status===expected:result.ok,path+' · '+result.status+' · '+body.error)
      return body
    }
  }
  const post=await session('admin','ImmoVia!2026','IMMO-DEMO-2026')
  const manager=await session('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
  const approve=async(caseType,linkedId,details,originEx)=>{
    const row=await post('caseFiles',{caseType,linkedId,details,originEx,stage:'review',evidence:'Pièce de démonstration'})
    return manager('caseFiles/'+row.id,{stage:'approved',expectedRevision:row.revision},'PATCH')
  }
  const today=new Date().toISOString().slice(0,10)
  const e=logisExCatalog.find(e=>e.id==='EX312')
  const {linkedId,details}=await prepare({post,approve,today,state:await post('state')},e)
  const file=await approve(e.caseType,linkedId,details,e.id)
  const route='case-applications/'+file.id
  const submit=(action,token,status=200)=>post(route,{action,token,expectedRevision:file.revision,confirmation:String(file.id)},'POST',status)
  const state=()=>post('state?photos=0')
  const secondary=Number(details.others)
  const members=async()=> (await state()).lots.filter(l=>l.id===linkedId||l.id===secondary)
  return {today,file,post,approve,state,members,submit,secondary}
}

test('Réservation groupée · aperçu sans écriture, jeton erroné, gel du second lot et annulation définitive',async t=>{
  const {today,file,post,approve,state,members,submit,secondary}=await reservation(t)
  const before=await members()
  const {preview}=await submit('preview')
  assert.equal(preview.changes.length,2)
  assert.deepEqual(await members(),before)
  await submit('apply','jeton périmé',409)
  assert.deepEqual(await members(),before)
  await post('lots/'+secondary,{freeze:'Technique'},'PATCH')
  await submit('apply',preview.token,409)
  assert.ok((await members()).every(l=>l.status==='Disponible'))
  await post('lots/'+secondary,{freeze:null},'PATCH')
  const cancellation=await approve('salesCancellation',file.linkedId,{option:file.details.reference,initiator:'Agence',reason:'Retrait demandé',date:today})
  await submit('preview',undefined,409)
  await post('caseFiles/'+cancellation.id,{stage:'archived',expectedRevision:cancellation.revision,closure:'Annulation classée'},'PATCH')
  await submit('apply',preview.token,409)
  assert.ok((await members()).every(l=>l.status==='Disponible'))
  assert.equal((await state()).caseFiles.find(r=>r.id===file.id).application,undefined)
})

test('Réservation · refus avant mutation pour mandat échu, prix modifié, acompte ou signature manquants',async t=>{
  const {file,state,today,secondary}=await reservation(t)
  const db=await state()
  for(const [edit,pattern] of [
    [(f,s)=>s.mandates=[],/Mandat/],
    [(f,s)=>s.lots.find(l=>l.id===secondary).price++,/prix/],
    [f=>f.details.received--,/acompte/],
    [f=>f.details.signature=' ',/Signature/],
    [f=>f.details.payment=' ',/justificatif/],
    [f=>f.details.expires='2020-01-01',/Échéance/],
    [(f,s)=>s.caseFiles.push({...f,details:{...f.details,buyer:36},id:999}),/engagé/],
    [(f,s)=>s.caseFiles.push({linkedId:f.linkedId,caseType:'salesCancellation',approvedBy:'Agence',stage:'archived',
      details:{option:f.details.reference.toLowerCase()}}),/annulation/]
  ]){
    const snapshot=structuredClone(db),copy=structuredClone(file)
    edit(copy,snapshot)
    let writes=0
    const ctx={today,state:snapshot,get:(kind,id)=>snapshot[kind].find(l=>l.id===id),geoGuard:ids=>assert.deepEqual(ids,[file.linkedId,secondary]),
      mutate:()=>{writes++},check:(ok,msg)=>{if(!ok)throw Error(msg)}}
    assert.throws(()=>apply(copy,ctx),pattern)
    assert.equal(writes,0)
  }
})

test('Réservation · une nouvelle référence cadastrale sur le lot secondaire invalide le visa du groupe',async t=>{
  const {submit,secondary,post,members}=await reservation(t)
  const {preview}=await submit('preview')
  await post('lots/'+secondary,{cadastralRef:'PLAN-CORRIGÉ'},'PATCH')
  const denied=await submit('apply',preview.token,409)
  assert.match(denied.error,/depuis le visa/)
  assert.ok((await members()).every(l=>l.status==='Disponible'))
})
