import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const src=readFileSync(new URL('./public/people-deliverable.js',import.meta.url),'utf8')
function setup(){
  const browser={window:{},today:()=> '2026-05-10',canExport:()=>true,sessionUser:{role:'manager',restrictions:[]}}
  runInNewContext(src,browser)
  const contact={id:7,role:'Prospect',name:'Kouamé, Awa',phone:'07 00 01 02 03',email:'contact@example.ci',address:'DOMICILE',idNumber:'CNI-SECRETE'}
  const owner={id:9,role:'Propriétaire',name:'Bailleur',phone:'+2250102030405',email:'bailleur@example.ci'}
  const visit={id:7,type:'Visite commerciale',status:'Planifiée',clientId:7}
  const property={id:7,ownerId:9}
  const state={contacts:[contact,owner],visits:[visit],properties:[property],caseFiles:[]}
  function file(caseType,linkedId,details={}){
    const row={id:state.caseFiles.length+1,caseType,linkedId,stage:'approved',preparedBy:'agent',approvedBy:'direction',details}
    state.caseFiles.push(row)
    return row
  }
  const consent=(id=7,channel='Téléphone',patch={})=>file('clientCommunication',id,{channel,commercial:'Oui',notices:'Non',source:'PV-103',effective:'2026-05-01',...patch})
  return {browser,contact,owner,visit,property,file,consent,make:f=>browser.logisPeopleDeliverable.make(f,state)}
}

test('Consentement par canal, source et finalité. Aucun export implicite.',()=>{
  const {make,contact,consent,file}=setup()
  const search=file('buyerSearch',7)
  assert.equal(make(search),null)
  const pref=consent()
  assert.match(make(search),/TEL;TYPE=VOICE:\+2250700010203\r\n/)
  assert.doesNotMatch(make(contact),/EMAIL|DOMICILE|CNI|PV-103/)
  consent(7,'Courriel')
  assert.match(make(search),/EMAIL;TYPE=INTERNET:contact@example.ci/)
  assert.doesNotMatch(make(pref),/EMAIL/)
  assert.equal(make(file('tenantEvidence',7)),null)
  assert.equal(make(file('landOrigin',7)),null)
  assert.equal(make(file('buyerSearch',7,{paused:'Oui'})),null)
  assert.equal(make(search),null)
})

test('Autorisations incertaines, expirations de session et refus bloquent la carte',()=>{
  for(const change of [{stage:'review'},{approvedBy:'agent'},{stage:'archived'},{approvedBy:null}]){
    const {make,contact,consent}=setup()
    Object.assign(consent(),change)
    assert.equal(make(contact),null)
  }
  for(const patch of [{effective:'2026-05-11'},{effective:'2026-02-30'},{commercial:'Non'},{source:''}]){
    const {contact,consent,make}=setup()
    consent()
    consent(7,'Téléphone',patch)
    assert.equal(make(contact),null)
  }
  const {browser,contact,consent,make}=setup()
  consent()
  for(const field of ['anonymizedAt','mergedInto','archivedAt']){
    contact[field]=1
    assert.equal(make(contact),null)
    delete contact[field]
  }
  browser.sessionUser.restrictions=['contacts']
  assert.equal(make(contact),null)
  browser.sessionUser={role:'agent'}
  assert.equal(make(contact),null)
  browser.sessionUser={role:'manager'}
  browser.canExport=()=>false
  assert.equal(make(contact),null)
  browser.sessionUser=null
  assert.equal(make(contact),null)
})

test('Visite, logement et interlocuteur utilisent la bonne personne même en présence de numéros de fiche identiques',()=>{
  const {make,file,consent,visit,property}=setup()
  consent()
  assert.match(make(visit),/Kouamé/)
  visit.status='Annulée'
  assert.equal(make(visit),null)
  const housing=file('unitSiteVisit',7)
  assert.equal(make(housing),null)
  consent(9,'Courriel',{commercial:'Non',notices:'Oui'})
  assert.equal(make(property),make(housing))
  assert.match(make(housing),/bailleur@example.ci/)
  assert.doesNotMatch(make(housing),/TEL|Kouamé/)
  const delegate=file('clientMainContact',7,{recipient:9,purpose:'Avis contractuels',channel:'Courriel'})
  assert.equal(make(delegate),make(housing))
  assert.equal(make({...property}),null)
  assert.equal(make({...housing,linkedId:9}),null)
})

test('La candidature retirée ne permet plus de récupérer la carte depuis le projet de bail',()=>{
  const {make,file,consent}=setup()
  consent(7,'Téléphone',{commercial:'Non',notices:'Oui'})
  const app=file('tenantApplication',7,{candidate:7,decision:'Admise',occupant:9})
  const draft=file('tenantDraft',7,{application:app.id})
  assert.match(make(draft),/Kouamé/)
  file('tenantWithdrawal',7,{file:app.id})
  assert.equal(make(app),null)
  assert.equal(make(draft),null)
})

test('vCard 3.0 en UTF-8, lignes repliées à 75 octets et injection de champs neutralisée',()=>{
  const {make,contact,consent}=setup()
  contact.name='N’Dri, Sémi; '+('É😀'.repeat(40))+'\r\nURL:https://example.invalid'
  contact.email='faux@example.ci\nADR:secret'
  consent()
  consent(7,'Courriel')
  const card=make(contact)
  assert.ok(card.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n'))
  assert.ok(card.endsWith('END:VCARD\r\n'))
  for(const line of card.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75)
  const flat=card.replace(/\r\n /g,'')
  assert.ok(flat.includes('FN:N’Dri\\, Sémi\\; '+('É😀'.repeat(40))))
  assert.doesNotMatch(flat,/\r\nURL:|\r\nADR:|EMAIL|\uFFFD/)
  contact.phone='07 00 01 02 03\nTEL:123'
  assert.equal(make(contact),null)
})

test('EX037 · le visa de la préférence téléphonique de démonstration ouvre uniquement le canal autorisé',async()=>{
  const {application}=await import('./server.mjs')
  const {prepare}=await import('./scripts/fixtures-agency.mjs')
  const {createServer}=await import('node:http')
  const {once}=await import('node:events')
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  try{
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    const login=async(login,password,code)=>{
      let cookie=''
      const request=async(path,body,method=body?'POST':'GET')=>{
        const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method,headers:{'content-type':'application/json',cookie},body:JSON.stringify(body)})
        if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0]
        const data=await response.json()
        assert.ok(response.ok,data.error)
        return data
      }
      await request('auth/login',{login,password,code})
      return request
    }
    const admin=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
    const manager=await login('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
    const state=await admin('state?photos=0')
    const today=new Date().toISOString().slice(0,10)
    const e=globalThis.logisExCatalog.find(c=>c.id==='EX037')
    const fixture=await prepare({state,today,post:admin},e)
    const row=await admin('caseFiles',{...fixture,originEx:e.id,caseType:e.caseType,stage:'review'})
    const {browser}=setup()
    browser.today=()=>today
    const make=browser.logisPeopleDeliverable.make
    assert.equal(make(row,await manager('state?photos=0')),null)
    const approved=await manager('caseFiles/'+row.id,{stage:'approved',expectedRevision:row.revision},'PATCH')
    const card=make(approved,await admin('state?photos=0'))
    assert.match(card,/TEL;TYPE=VOICE:\+225\d{10}/)
    assert.match(card,/Avis contractuels/)
    assert.doesNotMatch(card,/EMAIL|ADR:|PHOTO|CONSENT-37/)
  }finally{server.close();app.close()}
})
