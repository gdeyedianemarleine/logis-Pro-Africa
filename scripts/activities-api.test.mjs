// Exécuter séparément via node --test scripts/activities-api.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {application} from '../server.mjs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

test('Activités · rattachement et relecture des brouillons par code EX',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'geo560-test-')),path=join(dir,'isolated.sqlite')
  let app=await application(path)
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  t.after(()=>{server.close();app.close();rmSync(dir,{recursive:true,force:true})})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  const session=async(login,code,password)=>{
    const res=await fetch(url+'auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({login,code,password})})
    assert.equal(res.status,200)
    const cookie=res.headers.get('set-cookie').split(';')[0]
    return async(route='state',method='GET',data,status=200)=>{
      const r=await fetch(url+route,{method,headers:{cookie,'content-type':'application/json'},body:JSON.stringify(data)})
      const result=await r.json()
      assert.equal(r.status,status,route+' '+(result.error||r.status))
      return result
    }
  }
  assert.equal((await fetch(url+'state')).status,401)
  const admin=await session('admin','IMMO-DEMO-2026','ImmoVia!2026')
  const initial=await admin('state?photos=0')
  const drafts=logisExCatalog.filter(e=>e.caseType).map(e=>{
    const link=caseTools.find(e.caseType).link
    return {caseType:e.caseType,linkedId:initial[link]?.[0]?.id,originEx:e.id,stage:'draft',details:{}}
  })
  assert.equal(drafts.length,429)
  assert.deepEqual([...new Set(drafts.filter(d=>!d.linkedId).map(d=>caseTools.find(d.caseType).link))],[])
  await admin('caseFiles','POST',{...drafts[0],originEx:'EX500'},422)
  const stored=new Map()
  for(const d of drafts){
    const row=await admin('caseFiles','POST',d,201)
    assert.equal(row.originEx,d.originEx)
    const refused=await admin('caseFiles/'+row.id,'PATCH',{stage:'review',expectedRevision:1},422)
    assert.match(refused.error,/justificative/,d.originEx)
    const incomplete=await admin('caseFiles/'+row.id,'PATCH',{stage:'review',evidence:'Test de saisie vide',expectedRevision:1},422)
    assert.ok(incomplete.error,d.originEx)
    stored.set(row.id,row.originEx)
  }
  assert.equal(stored.size,429)
  const cases=(await admin('state?photos=0')).caseFiles.filter(r=>stored.has(r.id))
  assert.equal(cases.length,429)
  assert.ok(cases.every(r=>r.stage==='draft'&&r.revision===1&&!r.evidence))
  const first=stored.keys().next().value
  await admin('caseFiles/'+first,'PATCH',{originEx:'EX002',expectedRevision:1},409)
  await admin('caseFiles/'+first,'PATCH',{note:'Complément',expectedRevision:1})
  app.close()
  app=await application(path)
  const again=await session('admin','IMMO-DEMO-2026','ImmoVia!2026')
  const saved=await again('state?photos=0')
  assert.deepEqual(new Map(saved.caseFiles.filter(r=>stored.has(r.id)).map(r=>[r.id,r.originEx])),stored)
})
