// EX369. Registre interne d’échéances, sans mouvement financier ni émission de reçu.
import {ownerForTerm} from './owner-transfer.mjs'

const isDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
const next=month=>month.endsWith('-12')?String(Number(month.slice(0,4))+1).padStart(4,'0')+'-01':month.slice(0,5)+String(Number(month.slice(5))+1).padStart(2,'0')
function* coveredMonths(first,last){
  for(let month=first;month<=last;month=next(month)){
    yield month
    if(month===last)return
  }
}
const dueDate=(lease,month)=>{
  const date=month+'-'+String(lease.dueDay).padStart(2,'0')
  return date<lease.start?lease.start:date>lease.end?lease.end:date
}

// Les charges ne transitent pas par les quittances de loyer. La référence du
// contrôle et le montant approuvé sont figés avec chaque nouveau règlement.
export function approvedRentTerms(files,leases){
  const byId=new Map(leases.map(l=>[l.id,l])),result={}
  for(const c of files){
    if(c.caseType!=='leaseTermCheck'||!(c.stage==='approved'||c.stage==='archived'&&c.approvedBy))continue
    const d=c.details,lease=byId.get(c.linkedId)
    if(!lease||!isDate(d?.period)||!d.period.endsWith('-01'))continue
    const month=d.period.slice(0,7)
    const length=d.basis==='30 jours'?30:new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate()
    const frozen=String(c.metrics?.['Loyer proratisé']??'').replace(/\s/g,'')
    const rent=/^\d+FCFA$/.test(frozen)?Number(frozen.slice(0,-4)):Math.round(lease.rent*d.occupied/length)
    const amount=d.waived==='Oui'?0:rent-d.prepaid
    if(!Number.isSafeInteger(amount)||amount<0||!Number.isSafeInteger(d.charges)||d.charges<0)continue
    result[lease.id+'/'+month]={caseId:c.id,amount,charges:d.charges}
  }
  return result
}

export function createRentCalls(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS rent_calls(
      leaseId INTEGER NOT NULL, month TEXT NOT NULL, dueDate TEXT NOT NULL, generatedOn TEXT NOT NULL,
      propertyId INTEGER NOT NULL, tenantId INTEGER NOT NULL, rent INTEGER NOT NULL, amount INTEGER NOT NULL,
      mandateId INTEGER, caseId INTEGER, PRIMARY KEY(leaseId,month)
    );
    CREATE TRIGGER IF NOT EXISTS rent_calls_lease_removed AFTER DELETE ON records
    WHEN OLD.kind='leases' BEGIN DELETE FROM rent_calls WHERE leaseId=CAST(OLD.id AS INTEGER); END;
  `)
  const records=db.prepare('SELECT data FROM records WHERE kind=?')
  const list=kind=>records.all(kind).map(r=>JSON.parse(r.data))
  const read=db.prepare('SELECT * FROM rent_calls WHERE dueDate<=? ORDER BY dueDate DESC,leaseId')
  const insert=db.prepare(`INSERT INTO rent_calls(leaseId,month,dueDate,generatedOn,propertyId,tenantId,rent,amount,mandateId,caseId)
    VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(leaseId,month) DO NOTHING`)
  return function syncRentCalls(today=new Date().toISOString().slice(0,10)){
    if(!isDate(today))throw Error('Date de génération invalide.')
    db.exec('SAVEPOINT rent_call_run')
    try{
      const leases=new Map(list('leases').map(l=>[l.id,l]))
      const properties=new Map(list('properties').map(p=>[p.id,p]))
      const revoked=new Map(),terms=new Map()
      for(const c of list('caseFiles')){
        if(!(c.stage==='approved'||c.stage==='archived'&&c.approvedBy)||!c.details)continue
        const date=c.caseType==='mandateRevocation'?c.details.effective:c.caseType==='mandatePower'?c.details.revoked:null
        if(isDate(date)&&date<(revoked.get(c.linkedId)||'9999-12-31'))revoked.set(c.linkedId,date)
        if(c.caseType==='leaseTermCheck'&&isDate(c.details.period)&&c.details.period.endsWith('-01'))
          terms.set(c.linkedId+'/'+c.details.period.slice(0,7),c)
      }
      const mandates=list('mandates').filter(m=>isDate(m.start)&&isDate(m.end))
      const byId=new Map(mandates.map(m=>[m.id,m]))
      // L’échéance est la date de référence, y compris pour les mandats révoqués après génération.
      function covers(m,p,month,due){
        if(!m||!p||m.start>due||m.end<due||revoked.get(m.id)<=due)return false
        const owner=ownerForTerm(p,month,due)
        if(m.scope==='owner_all'||!m.propertyId)return !!owner&&m.ownerId===owner
        return m.propertyId===p.id&&(!m.ownerId||m.ownerId===owner)
      }
      const existing=new Set(read.all(today).map(r=>r.leaseId+'/'+r.month))
      for(const l of leases.values()){
        const p=properties.get(l.propertyId)
        if(!p||!l.tenantId||!isDate(l.start)||!isDate(l.end)||l.end<l.start||l.start>today||
          !Number.isSafeInteger(l.rent)||l.rent<=0||!Number.isInteger(l.dueDay)||l.dueDay<1||l.dueDay>28)continue
        const last=(l.end<today?l.end:today).slice(0,7)
        const candidates=mandates.filter(m=>m.scope==='owner_all'||!m.propertyId||m.propertyId===p.id)
        for(const month of coveredMonths(l.start.slice(0,7),last)){
          const key=l.id+'/'+month
          if(existing.has(key))continue
          const due=dueDate(l,month)
          if(due>today)continue
          const mandate=candidates.find(m=>covers(m,p,month,due))
          const file=terms.get(key)
          if(!mandate&&!file)continue
          let amount=l.rent
          if(file){
            const d=file.details
            const length=d.basis==='30 jours'?30:new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate()
            if(!Number.isInteger(d.occupied)||d.occupied<1||d.occupied>length||!Number.isSafeInteger(d.prepaid)||d.prepaid<0)continue
            // Le visa conserve le loyer proratisé, révisions en cours de mois incluses.
            // Le solde affiché au visa inclut déjà les paiements. Ne jamais le redéduire.
            const frozen=String(file.metrics?.['Loyer proratisé']??'').replace(/\s/g,'')
            const rent=/^\d+FCFA$/.test(frozen)?Number(frozen.slice(0,-4)):Math.round(l.rent*d.occupied/length)
            if(!Number.isSafeInteger(rent))continue
            amount=d.waived==='Oui'?0:Math.max(0,rent-d.prepaid)
          }
          insert.run(l.id,month,due,today,l.propertyId,l.tenantId,l.rent,amount,mandate?.id??null,file?.id??null)
        }
      }
      const result=read.all(today).map(row=>{
        const l=leases.get(row.leaseId)
        // Le visa de terme demeure une base autonome. À défaut, vérifier le mandat
        // d’origine sans rattacher un ancien appel à un nouveau mandat.
        const leaseChanged=!l||l.propertyId!==row.propertyId||l.tenantId!==row.tenantId||l.rent!==row.rent||
          dueDate(l,row.month)!==row.dueDate
        const termChanged=row.caseId!==(terms.get(row.leaseId+'/'+row.month)?.id??null)
        const mandateChanged=!row.caseId&&!covers(byId.get(row.mandateId),properties.get(row.propertyId),row.month,row.dueDate)
        const reason=leaseChanged?'Bail modifié':termChanged?'Terme modifié':mandateChanged?'Mandat non valide à l’échéance':''
        return {...row,reference:'BAIL-'+row.leaseId+'-'+row.month,stale:!!reason,...(reason?{reviewReason:reason}:{})}
      })
      db.exec('RELEASE rent_call_run')
      return result
    }catch(error){
      db.exec('ROLLBACK TO rent_call_run; RELEASE rent_call_run')
      throw error
    }
  }
}
