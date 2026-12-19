import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/document-packet.js'

const def=caseTools.find('documentPacket')
const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64)
const details={reference:'ACTE 119',version:1,signed:'2026-02-13',pages:'30V 30R',hashes:b+' '+a,order:'Validé'}
const prior={id:1,linkedId:4,caseType:def.id,stage:'approved',details}
const check=(changes={},caseFiles=[],ctx={})=>caseTools.review(def,{...details,...changes},{
  id:2,record:{id:4},state:{caseFiles},today:'2026-03-25',stage:'review',...ctx
})
test('EX462 · recto et verso suivent l’ordre soumis et vérifié',()=>{
  const calls=[]
  const result=check({},[],{scanDigest:(id,face)=>{calls.push([id,face]);return face==='image'?a:b}})
  assert.deepEqual(result.errors,[])
  assert.deepEqual(calls,[[30,'backImage'],[30,'image']])
  assert.equal(result.metrics.Ordre,'30V → 30R')
  assert.match(check({order:'À contrôler'}).errors.join(),/Confirmez/)
  assert.match(check({pages:'0R 31V'}).errors.join(),/faces/)
  assert.match(check({},[],{scanDigest:()=>null}).errors.join(),/Page 1 absente/)
})
test('EX463 · détection par octets sans nom ni référence du tiers',async()=>{
  const hash=await logisPacket.digest('data:image/jpeg;base64,YWJj')
  assert.equal(hash,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  assert.equal(hash,await logisPacket.digest('data:image/png;base64,YWJj'))
  await assert.rejects(logisPacket.digest(''),/indisponible/)
  const other={...prior,linkedId:5,details:{...details,reference:'Dossier secret'}}
  const result=check({pages:'1R 2R'},[other])
  assert.deepEqual(result.errors,['Copie identique déjà enregistrée. Vérifiez les originaux.'])
  assert.doesNotMatch(JSON.stringify(result),/Dossier secret/)
  assert.match(check({hashes:a+' '+a}).errors.join(),/identique/)
})
test('EX467 · suite des versions, archives et immutabilité des originaux',()=>{
  const saved=structuredClone(prior)
  const replacement={reference:' acte   119 ',version:2,pages:'30V 31R',hashes:b+' '+c}
  assert.deepEqual(check(replacement,[prior]).errors,[])
  assert.deepEqual(prior,saved)
  assert.match(check({...replacement,version:1},[prior]).errors.join(),/version 2/)
  assert.match(check({version:2},[prior]).errors.join(),/identique/)
  assert.match(check({},[{...prior,stage:'review'}]).errors.join(),/attend déjà/)
  const archived={...prior,stage:'archived',approvedBy:'Direction'}
  assert.deepEqual(check(replacement,[archived]).errors,[])
  assert.equal(logisPacket.inUse([archived],'30'),true)
  assert.equal(logisPacket.inUse([archived],3),false)
  assert.equal(logisPacket.inUse([{...prior,stage:'archived'}],30),false)
})

test('EX464, EX473 · référence OCR à confirmer et contrôle avant visa',()=>{
  assert.equal(logisPacket.extractReference('Acte\nRéférence : AB-2026/001'), 'AB-2026/001')
  assert.equal(logisPacket.extractReference('Nom, téléphone'), '')
  const d={source:'Réception en ligne',inspection:'À contrôler',ocrProposal:'AB123',ocrConfirmed:'Non'}
  assert.match(check(d).errors.join(),/OCR/)
  d.ocrConfirmed='Oui'
  assert.equal(check(d).metrics.Classement,'Quarantaine')
  assert.match(check(d,[],{stage:'approved'}).errors.join(),/quarantaine/)
  const row={...prior,stage:'review',details:{...details,...d}}
  assert.ok(logisPacket.quarantined([row],30))
  assert.ok(!logisPacket.quarantined([row],31))
  d.inspection='Contrôlé'
  assert.deepEqual(check(d,[],{stage:'approved'}).errors,[])
  assert.ok(!logisPacket.quarantined([{...row,stage:'approved',details:{...details,...d}}],30))
})

test('API EX487, EX465, EX466, EX463, EX473 · casier réservé, restitution, doublon et quarantaine',async()=>{
  const {application}=await import('./server.mjs')
  const {Readable}=await import('node:stream')
  const app=await application(':memory:')
  try{
    async function req(cookie,method,path,body,status=200,target=app){
      let header,raw
      const input=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[])
      const request={method,url:'/api/'+path,headers:{host:'127.0.0.1:5173','content-type':'application/json',cookie},socket:{remoteAddress:'127.0.0.1'},[Symbol.asyncIterator]:()=>input[Symbol.asyncIterator]()}
      const response={statusCode:200,setHeader(k,v){if(k.toLowerCase()==='set-cookie')header=String(v).split(';')[0]},end(v){raw=JSON.parse(v)}}
      try{await target.respond(request,response)}catch(e){response.statusCode=e.status||500;raw={error:e.message}}
      assert.equal(response.statusCode,status,path+' '+(raw?.error||''))
      return path==='auth/login'?header:raw
    }
    const admin=await req('','POST','auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
    const add=async role=>{
      const account={role,agencyId:1,login:'vault.'+role,name:'Test '+role,password:'CheckManager!2026'}
      const {code}=await req(admin,'POST','admin/users',account)
      return req('','POST','auth/login',{login:account.login,password:account.password,code})
    }
    const manager=await add('manager'),agent=await add('agent')
    const submit=(caseType,details,status=201)=>req(admin,'POST','caseFiles',{linkedId:1,caseType,stage:'review',evidence:'PJ',details},status)
    const approve=(r,status=200)=>req(manager,'PATCH','caseFiles/'+r.id,{stage:'approved',expectedRevision:1},status)
    const vault=await submit('originalVault',{reference:'A',locker:'COFFRE-123',received:'2024-01-01',kind:'Acte',condition:'Bon état'})
    assert.equal((await approve(vault)).details.locker,undefined)
    assert.doesNotMatch(JSON.stringify(await req(manager,'GET','state')),/COFFRE-123/)
    const loan=await submit('originalLoan',{reference:'A',out:'2024-02-01',due:'2024-02-05',holder:'A'})
    await approve(loan)
    const returned=await approve(await submit('originalReturn',{loanId:loan.id,returned:'2024-02-08',condition:'Bon état'}))
    assert.equal(returned.metrics.Retard,'3 j')
    await submit('originalReturn',returned.details,422)
    await req(admin,'PUT','scanner/config',{enabled:true,keepOriginalImage:true})
    const imageDataUrl='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    const {scanId}=await req(admin,'POST','scanner/extract',{category:'document',imageDataUrl})
    const packet={...details,pages:scanId+'R',hashes:await logisPacket.digest(imageDataUrl),signed:'2024-01-01',source:'Réception en ligne',inspection:'À contrôler'}
    const row=await submit('documentPacket',packet)
    await approve(row,422)
    await req(agent,'GET','scanner/scans/'+scanId,null,403)
    assert.equal((await req(agent,'GET','scanner/scans')).scans.length,0)
    await req(manager,'GET','backup/export',null,403)
    const snapshot=await req(admin,'GET','backup/export')
    assert.deepEqual(snapshot.data.documentFaces,{[scanId+'R']:imageDataUrl})
    await req(admin,'POST','backup/restore',{mode:'replace',snapshot:{...snapshot,agencyId:2}},403)
    await req(admin,'POST','backup/restore',{mode:'replace',snapshot})
    const replacement=await application(':memory:')
    try{
      const login=await req('','POST','auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'},200,replacement)
      await req(login,'GET','scanner/scans/'+scanId,null,404,replacement)
      await req(login,'POST','backup/restore',{mode:'replace',snapshot},200,replacement)
      const restored=await req(login,'GET','scanner/scans/'+scanId,null,200,replacement)
      assert.equal(restored.image,imageDataUrl)
      assert.equal(restored.backImage,'')
    }finally{replacement.close()}
    await req(agent,'GET','scanner/scans/'+scanId,null,403)
    assert.equal((await req(manager,'GET','scanner/scans/'+scanId)).image,imageDataUrl)
    assert.match((await submit('documentPacket',{...packet,reference:'AUTRE'},422)).error,/identique/)
    await req(admin,'PATCH','caseFiles/'+row.id,{stage:'draft',expectedRevision:1})
    await req(admin,'PATCH','caseFiles/'+row.id,{stage:'review',expectedRevision:2,details:{...packet,inspection:'Contrôlé'}})
    await req(manager,'PATCH','caseFiles/'+row.id,{stage:'approved',expectedRevision:3})
    const client=await req(admin,'PATCH','contacts/1',{idType:'Passeport',idNumber:'FICTIF',idFrontImage:imageDataUrl})
    const verification={packet:row.id,category:'Justificatif de domicile',revision:client.identityRevision,original:'Oui',consistent:'Oui'}
    const file=await submit('clientVerification',verification)
    await req(admin,'PATCH','caseFiles/'+file.id,{stage:'approved',expectedRevision:1},403)
    const modified=await req(admin,'PATCH','contacts/1',{idNumber:'FICTIF-2'})
    await approve(file,422)
    const fresh=await submit('clientVerification',{...verification,revision:modified.identityRevision})
    assert.equal((await approve(fresh)).stage,'approved')

  }finally{app.close()}
})
