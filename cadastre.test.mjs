import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/cases-land.js'
import './public/land-rules.js'

const today='2026-12-19',lot={id:7,number:'007',blockCode:'04'},later='2027-01-10'
const file=(caseType,details,extra={})=>({caseType,details,id:1,linkedId:7,stage:'approved',nextDate:later,...extra})
const review=(id,data,caseFiles=[],opt={})=>caseTools.review(caseTools.find(id),data,{
  today,nextDate:later,record:lot,stage:'approved',state:{lots:[lot],caseFiles},...opt
})
const block={blockMode:'Numéroté',block:'04'}
const link={...block,district:'Dabou',parcel:'13',section:'AZ',plan:'V2',reason:'Bornage A',idufci:'CI1'}
const request={...block,city:'Grand-Lahou',project:'Projet A',lot:'007',asked:today,result:'Candidats à examiner'}
const rights={service:'Conservation',requester:'Agence',power:'Mandat 1',individual:'TF2',mother:'TF1',response:'État individuel',answer:'TF2'}
const holds=(rows,date=today)=>logisLand.holds(lot,rows,date)
test('GEO001 GEO002 GEO005 · graphies historiques, îlot et période',()=>{
  for(const former of ['007','7','7 bis']){
    const d={...block,former,plan:'V1',start:'2025-01-01',end:today}
    assert.equal(logisCadastre.aliasMatches('007',d),true)
    assert.equal(logisCadastre.aliasMatches('70',d),false)
    assert.equal(review('cadAlias',d).metrics.Désignation,former+' · V1 · 2025-01-01 → '+today)
    assert.ok(review('cadAlias',{...d,block:'',blockMode:'Inconnu'}).errors.length)
    assert.deepEqual(review('cadAlias',{...d,block:'',blockMode:'Sans îlot selon le plan'}).errors,[])
    assert.ok(review('cadAlias',{...d,start:later}).errors.length)
  }
})
test('GEO006 à GEO009 · titres séparés, plusieurs parcelles et identité contestée à ressort égal',()=>{
  const prev=[file('cadLink',link)]
  assert.equal(review('cadLink',link).metrics['Titre individuel'],'Non communiqué')
  const result=review('cadLink',{...link,parcel:'14',idufci:'CI2'},prev)
  assert.deepEqual(result.errors,[])
  assert.match(result.metrics['Autres liens'],/Bornage A/)
  assert.ok(review('cadLink',{...link,idufci:'CI2'},prev).errors.length)
  assert.ok(review('cadQuery',{...request,section:'AZ',parcel:'13'}).errors.length)
  const conflict=file('cadLink',{...link,idufci:'CI2'},{id:2,linkedId:8})
  assert.ok(holds([...prev,conflict]).length)
  conflict.details.district='Autre'
  assert.deepEqual(holds([...prev,conflict]),[])
})
test('GEO010 · deux parents après division et prévention des cycles',()=>{
  const files=[file('cadParent',{parent:2}),file('cadParent',{parent:3})]
  const state={lots:[lot,{id:2,parentLotId:1},{id:3}],caseFiles:files}
  assert.deepEqual(logisCadastre.lineage(lot,state),[2,3,1])
  assert.match(review('cadParent',{parent:7,kind:'Fusion',plan:'V1'},files,{state,record:{id:1}}).errors[0],/Boucle/)
})
test('GEO011 à GEO015 · données minimales, indisponibilité, échéance et écarts de candidat',()=>{
  assert.doesNotMatch(logisCadastre.query({...request,seller:'Nom privé'}),/privé/)
  assert.match(review('cadQuery',{...request,result:'Portail indisponible'}).metrics.Réponse,/aucune conclusion/)
  assert.ok(review('cadQuery',request,[],{nextDate:today}).errors.length)
  assert.equal(review('cadQuery',{...request,result:'Non trouvé à cette date'}).metrics.Réponse,'Non trouvé à cette date')
  const result=review('cadCandidate',{...request,block:'03',request:1,source:'Fiche 2',decision:'Écarté',reason:'Îlot différent'},[file('cadQuery',request)])
  assert.equal(result.metrics.Lot,'007')
  assert.match(result.metrics.Îlot,/04 → 03/)
})
test('GEO016 à GEO020 · état individuel, portée, restriction et renouvellement à échéance',()=>{
  assert.deepEqual(review('cadRights',rights).errors,[])
  assert.deepEqual(holds([file('cadRights',rights)]),[])
  for(const response of ['Capture du portail','État sur titre mère','En attente'])
    assert.ok(holds([file('cadRights',{...rights,response})]).length)
  assert.ok(holds([file('cadRights',{...rights,answer:'TF1'})]).length)
  const d={...rights,restriction:'À examiner',lawyer:'Juriste 1'}
  assert.match(review('cadRights',d).metrics['Tâche juridique'],/Juriste 1/)
  assert.ok(holds([file('cadRights',d)]).length)
  assert.ok(holds([file('cadRights',rights)],later).length)
  assert.deepEqual(holds([file('cadRights',rights,{stage:'archived'})],later),[])
})
