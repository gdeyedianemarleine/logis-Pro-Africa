// EX479. Appel synchrone dans la transaction du dossier de l’agence.
// Une décision générique ou un ancien avis de purge n’autorise aucune suppression.
import {createHash} from 'node:crypto'

const day=86400000
const sha=value=>createHash('sha256').update(value).digest('hex')
const canonical=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'')
function categoryOf(value){
  const k=canonical(value)
  if(['idcard','cni','identite','pieceidentite','piecedidentite','piecesdidentite','cartedidentite'].includes(k))return 'id_card'
  if(['photo','photos','image','images'].includes(k))return 'photo'
  if(['document','documents','piece','pieces'].includes(k))return 'document'
  return k
}
const validDate=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
function readScan(db,id,check){
  check(Number.isSafeInteger(id)&&id>0,'Numéro de scan invalide.')
  const row=db.prepare('SELECT id,createdAt,category,actor,label,source,confidence,extracted,image,backImage FROM scanner_scans WHERE id=?').get(id)
  check(row,'Scan absent ou déjà supprimé.',404)
  const since=row.createdAt.slice(0,10)
  check(validDate(since)&&['document','id_card','photo'].includes(row.category),'Origine du scan à vérifier.',409)
  const digest=sha(JSON.stringify(Object.values(row)))
  return {row,target:{id,category:row.category,since,digest}}
}
export function purgeTarget(db,id,check){
  return readScan(db,id,check).target
}
function matches(policy,id,category){
  if(policy.targetScan)return policy.targetScan===id
  const k=categoryOf(policy.category)
  return k===categoryOf(category)||['tous','tout','toutes','scanner','scans','touteslescategories'].includes(k)
}
const guardedPacket=f=>f.caseType==='documentPacket'&&(f.stage!=='archived'||f.approvedBy||
  f.details.source==='Réception en ligne'||['Rejeté','À contrôler'].includes(f.details.inspection))

function checkFingerprints(row,files,list,check){
  // Les fiches historiques peuvent référencer un fichier par ses octets sans numéro de scan.
  const fingerprint=image=>image&&sha(Buffer.from(image.split(',')[1]||'','base64'))
  const hashes=new Set([row.image,row.backImage].filter(Boolean).map(fingerprint))
  if(hashes.size){
    const linked=files.some(f=>guardedPacket(f)&&
      String(f.details.hashes||'').toLowerCase().split(/[\s;,]+/).some(h=>hashes.has(h)))||
      list('contacts').some(c=>[c.idFrontImage,c.idBackImage].some(img=>img&&hashes.has(fingerprint(img))))||
      list('properties').some(p=>p.attachments?.some(a=>a.image&&hashes.has(fingerprint(a.image))))
    check(!linked,'Cette pièce est liée à un autre dossier.',409)
  }
}

function checkLinks(id,files,check){
  // Un archivage conserve les effets d’un visa. Seule la mainlevée
  // de la même opposition sur la même pièce du même bail y met fin.
  const holds=files.filter(f=>f.caseType==='evidenceHold'&&f.details.targetScan===id&&
    (f.stage==='approved'||(f.stage==='archived'&&f.approvedBy)))
  const key=f=>JSON.stringify([f.linkedId,...[f.details.proof,f.details.reference].map(v=>v.normalize('NFKC').toUpperCase().replace(/\s+/g,''))])
  const lifted=new Set(holds.filter(f=>f.details.action==='Mainlevée'&&f.approvedBy&&f.approvedBy!==f.preparedBy&&f.approvedBy!==f.author).map(key))
  check(!holds.some(f=>f.details.action==='Opposition'&&!lifted.has(key(f))),'Une opposition sur cette preuve interdit sa suppression.',409)
  const attached=files.some(f=>guardedPacket(f)&&
    String(f.details.pages||'').split(/\s+/).some(p=>p===id+'R'||p===id+'V'))
  check(!attached,'Scan lié à un dossier ou placé en quarantaine.',409)
}
export function guardScanDelete(id,files,check,category){
  id=Number(id)
  checkLinks(id,files,check)
  const controlled=files.some(f=>f.caseType==='retentionReview'&&f.stage!=='archived'&&matches(f.details,id,category))
  check(!controlled,'Scan sous contrôle de conservation. Une purge visée est requise.',409)
}

// L’API supprime dans la transaction qui vérifie les liens, sans fenêtre
// d’écriture permettant de rattacher une nouvelle pièce entre les deux.
export function deleteUnlinkedScan(id,{db,list,deleteScan},check){
  db.exec('BEGIN IMMEDIATE')
  try{
    const row=db.prepare('SELECT category,image,backImage FROM scanner_scans WHERE id=?').get(id)
    check(row,'Document scanné introuvable.',404)
    const files=list('caseFiles')
    guardScanDelete(id,files,check,row.category)
    checkFingerprints(row,files,list,check)
    const result=deleteScan(id)
    db.exec('COMMIT')
    return result
  }catch(error){
    db.exec('ROLLBACK')
    throw error
  }
}

export function applyPurge(file,ctx){
  const {db,list,check,today,actor,userId,role,deleteScan}=ctx
  const d=file.details
  check(['manager','superadmin'].includes(role)&&actor&&userId,'Droits de purge insuffisants.',403)
  check(file.caseType==='retentionReview'&&file.stage==='approved'&&file.approvedBy&&!file.execution&&!file.purge&&
    d.action==='Purger un scan'&&d.visa?.trim()&&file.evidence?.trim(),'Décision de purge visée requise.',409)
  check(file.approvedBy!==file.author&&file.approvedBy!==file.preparedBy,'Visa indépendant obligatoire.',403)
  check(validDate(today)&&d.hold==='Non'&&Number.isSafeInteger(d.duration)&&d.duration>0,'Durée ou conservation obligatoire à vérifier.',409)
  const {row,target}=readScan(db,d.targetScan,check)
  const {id,category,since,digest}=target
  check(d.targetDigest===digest&&d.category===category&&d.since===since,'Le scan a changé. Renouvelez la vérification et le visa.',409)
  check(Date.parse(since)+day*d.duration<=Date.parse(today),'Échéance de conservation non atteinte.',409)
  const files=list('caseFiles')
  checkLinks(id,files,check)
  for(const f of files){
    if(f.caseType!=='retentionReview'||f.id===file.id||f.stage==='archived'||f.execution||!matches(f.details,id,category))continue
    const policy=f.details
    check(policy.hold!=='Oui','Un gel ou une conservation obligatoire interdit cette purge.',409)
    check(policy.action!=='Purger un scan','Une autre demande de purge concerne ce scan.',409)
    if(policy.action==='Conserver'&&['review','approved'].includes(f.stage)){
      const start=Math.max(Date.parse(since),Date.parse(policy.since))
      check(Number.isSafeInteger(policy.duration)&&policy.duration>0&&start+day*policy.duration<=Date.parse(today),
        'Une autre durée de conservation reste applicable.',409)
    }
  }
  checkFingerprints(row,files,list,check)
  deleteScan(id)
  check(!db.prepare('SELECT 1 FROM scanner_scans WHERE id=?').get(id),'La suppression du scan a échoué.',409)
  return {id,category,digest,deletedAt:new Date().toISOString(),actor}
}
