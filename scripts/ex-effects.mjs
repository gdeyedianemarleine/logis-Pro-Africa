import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

// Variantes exécutables sur une copie neuve. Créer une situation sans engagement futur.
export async function situation(ctx,e){
  if(!['EX138','EX373'].includes(e.id))return
  const {today,post}=ctx
  const contact=(name,phone,role='Propriétaire')=>post('contacts',{name,phone,role})
  const owner=await contact('Cédant de démonstration','0100000001')
  const tenant=await contact('Locataire de recette','0100000003','Locataire')
  const unit=name=>post('properties',{name,type:'Villa',ownerId:owner.id,city:'Abidjan',address:'Rue témoin',rent:120000,rooms:2})
  const first=await unit('Porte A')
  const month=today.slice(0,7)
  const previous=new Date(Date.parse(month+'-01')-86400000).toISOString().slice(0,7)
  const dates=e.id==='EX138'?{start:'2001-01-01',end:'2002-12-31'}:{start:previous+'-01',end:(Number(today.slice(0,4))+1)+'-12-31'}
  const lease=await post('leases',{...dates,tenantId:tenant.id,propertyId:first.id,rent:120000,advance:0,deposit:0,dueDay:5})
  if(e.id==='EX138'){
    const second=await unit('Porte B')
    return {linkedId:first.id,details:{second:second.id,target:'Porte AB',effective:today,visa:'PV-138'}}
  }
  const buyer=await contact('Repreneur de démonstration','0100000002')
  for(const ownerId of [owner.id,buyer.id])await post('mandates',{...dates,ownerId,commission:5})
  const pay=period=>post('payments',{leaseId:lease.id,date:today,method:'Espèces',month:period,amount:40000},'POST',201,randomUUID())
  const original=await pay(previous)
  return {linkedId:lease.id,details:{owner:buyer.id,previous:owner.id,effective:today,deed:'Acte 373'},async after(){
    assert.equal((await pay(previous)).snapshot.owner.id,owner.id)
    assert.equal((await pay(month)).snapshot.owner.id,buyer.id)
    assert.deepEqual((await post('state?photos=0')).payments.find(r=>r.id===original.id),original)
  }}
}

export async function execute(ctx,file,before,restart,ui){
  const {manager,post}=ctx
  const route='case-executions/'+file.id
  const confirmation=String(file.id),expectedRevision=file.revision
  await manager(route,{confirmation:'',expectedRevision},'POST',422)
  const {execution}=ui?await ui.execute(file):await manager(route,{confirmation,expectedRevision})
  const replay=await manager(route,{confirmation,expectedRevision})
  assert.equal(replay.replay,true)
  assert.deepEqual(replay.execution,execution)
  await restart()
  const after=await post('state?photos=0')
  const find=(table,id)=>after[table].find(r=>r.id===id)
  const record=find('caseFiles',file.id)
  assert.deepEqual(record.execution,execution)
  assert.equal(record.revision,expectedRevision+1)
  assert.deepEqual(after.payments,before.payments)
  const r=execution.result
  switch(file.caseType){
    case 'portfolioTransfer':
      assert.ok(r.taskIds.length)
      for(const id of r.taskIds){
        assert.equal(find('caseFiles',id).assignee,file.details.to)
        assert.equal(find('caseFiles',id).history.at(-1).transferId,file.id)
      }
      assert.equal(record.details.earned,75000)
      break
    case 'unitMerge':
      assert.equal(after.properties.length,before.properties.length+1)
      assert.deepEqual(after.leases,before.leases)
      assert.ok(after.leases.some(l=>l.propertyId===file.linkedId))
      for(const id of [file.linkedId,file.details.second])assert.equal(find('properties',id).mergedInto,r.propertyId)
      break
    case 'leaseLandlordChange':
      assert.equal(find('properties',r.propertyId).ownerId,file.details.owner)
      assert.equal(find('properties',r.propertyId).ownerHistory.at(-1).caseId,file.id)
      break
    case 'landTransfer':{
      const lot=find('lots',file.linkedId)
      assert.equal(lot.holderId,lot.clientId)
      assert.equal(lot.holderSince,ctx.today)
      assert.equal(lot.transferFileId,file.id)
      break
    }
    case 'lotReferences':{
      const parent=find('lots',file.linkedId)
      assert.equal(parent.status,'Inactif')
      assert.equal(parent.childIds.length,2)
      assert.equal(after.lots.length,before.lots.length+2)
      assert.equal(parent.childIds.reduce((sum,id)=>{
        const child=find('lots',id)
        assert.equal(child.parentLotId,parent.id)
        return sum+child.area
      },0),parent.area)
      break
    }
    default:throw Error('Exécution non prévue')
  }
}
