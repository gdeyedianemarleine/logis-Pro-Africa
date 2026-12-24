import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createBackupService } from './backup.mjs'

function offline() {
  const ctx = {
    navigator: { onLine: false }, window: { addEventListener() {} },
    sessionUser: { id: 1, agencyId: 2, login: 'gestion', role: 'manager' },
    canWrite: () => true, setTimeout(){return 1}, clearTimeout(){}
  }
  vm.runInNewContext(readFileSync(new URL('./public/logis-offline.js',import.meta.url),'utf8'),ctx)
  return [ctx,ctx.window.logisOffline]
}

test('La reprise reste possible pendant un envoi, même si un autre écran tente un retrait',async()=>{
  const [ctx,queue]=offline()
  const item=await queue.enqueue('payments',{amount:20000},'Loyer','reprise-1')
  const sent=Promise.withResolvers(), response=Promise.withResolvers()
  ctx.navigator.onLine=true
  ctx.save=async(...args)=>{sent.resolve(args);return response.promise}
  const syncing=queue.syncOutbox()
  assert.equal((await sent.promise)[3],'reprise-1')
  assert.equal(await queue.removeItem(item.id),false)
  await queue.retryItem(item.id)
  response.resolve({id:9,receipt:'RL-009'})
  assert.equal((await syncing).synced,1)
  assert.equal(await queue.removeItem(item.id,item.localRevision),false)
  assert.equal((await queue.listOutbox())[0].status,'synced')
  assert.equal(await queue.clearSynced(),1)
  assert.equal((await queue.listOutbox()).length,0)
})

test('Après restriction scanner, les pièces sont conservées sans lecture, envoi ou effacement',async()=>{
  const [ctx,queue]=offline()
  const first=await queue.enqueue('contacts',{idBackImage:'verso'},'Contact')
  await queue.enqueue('properties',{attachments:['contrat']},'Bien')
  await queue.enqueue('contacts',{name:'Fiche ordinaire'},'Fiche')
  ctx.sessionUser.restrictions=['scanner']
  assert.equal((await queue.listOutbox()).length,1)
  assert.equal(await queue.removeItem(first.id),false)
  await assert.rejects(queue.enqueue('contacts',{idFrontImage:'recto'},'Contact'),/Droits/)
  const sent=[]
  ctx.save=async(kind,data)=>{sent.push(data);return {id:sent.length}}
  ctx.navigator.onLine=true
  assert.equal((await queue.syncOutbox()).synced,1)
  assert.equal(sent[0].name,'Fiche ordinaire')
  ctx.sessionUser.restrictions=[]
  assert.equal((await queue.syncOutbox()).synced,2)
  assert.equal(sent[1].idBackImage,'verso')
  assert.equal(sent[2].attachments[0],'contrat')
})

test('Restauration de la clé exacte parmi deux versions du même jour, aucune substitution si supprimée',async t=>{
  const db=new DatabaseSync(':memory:')
  const old=process.env.BLOB_READ_WRITE_TOKEN
  const hook=registerHooks({resolve(name,context,next){
    if(name!=='@vercel/blob')return next(name,context)
    return {shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent(
      'export const {list,get}=globalThis.testBackup317')}
  }})
  t.after(()=>{
    hook.deregister()
    db.close()
    delete globalThis.testBackup317
    if(old===undefined)delete process.env.BLOB_READ_WRITE_TOKEN
    else process.env.BLOB_READ_WRITE_TOKEN=old
  })
  process.env.BLOB_READ_WRITE_TOKEN='simulation-locale'
  db.exec(`CREATE TABLE records(kind,id,data);
    CREATE TABLE receipts(seq,token,payload,paymentId);
    CREATE TABLE counters(kind,n);
    CREATE TABLE audit(seq,at,action,kind,id,actor);`)
  const service=createBackupService(db,{agencyId:7,kinds:['contacts']})
  const folder='immovia-backups-7/', date='2026-07-24'
  const entries=new Map()
  for(const n of [1,2]){
    db.prepare('INSERT INTO records VALUES(?,?,?)').run('contacts',n,JSON.stringify({id:n}))
    entries.set(folder+date+'/full-08000'+n+'.json',JSON.stringify(service.createSnapshot()))
  }
  const [first,second]=entries.keys()
  globalThis.testBackup317={
    async list({prefix,cursor}){
      assert.equal(prefix,folder)
      return cursor?{blobs:[{pathname:second}]}:{blobs:[{pathname:first}],hasMore:true,cursor:'page2'}
    },
    async get(key,opts){
      assert.equal(opts.access,'private')
      assert.equal(opts.useCache,false)
      return entries.has(key)?{stream:new Response(entries.get(key)).body}:null
    }
  }
  assert.equal((await service.listBackups()).total,2)
  await assert.rejects(service.restoreBackup(date),/Plusieurs sauvegardes/)
  db.exec('DELETE FROM records')
  const key=second.slice(folder.length)
  assert.equal((await service.restoreBackup(key,{mode:'dry-run'})).backupCounts.contacts,2)
  assert.equal((await service.restoreBackup(key,{mode:'replace'})).backupCounts.contacts,2)
  entries.delete(second)
  await assert.rejects(service.restoreBackup(key,{mode:'replace'}),/non trouvée/)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM records').get().n,2)
})

test('Le formulaire ignore une simulation périmée et bloque le remplacement pendant une reprise', async()=>{
  const fields=new Map()
  const control=name=>{
    if(!fields.has(name))fields.set(name,{isConnected:true,querySelector:control,querySelectorAll:()=>[]})
    return fields.get(name)
  }
  const file={files:[{text:async()=>'{}'}]}
  const form=control('#bk-verify-form')
  form.elements={file,passphrase:{value:''}}
  control('#bk-csv-kind').value='contacts'
  const checks=Promise.withResolvers()
  let replacements=0,notice=''
  const ctx={
    window:{logisOffline:{listOutbox:async()=>[{status:'pending'}]}},
    document:{createElement:()=>control('root')},el:()=>({replaceChildren(){}}),
    canDelete:()=>true,icon:()=>'',esc:String,toast:message=>{notice=message},
    async api(path,options){
      if(path==='backup')return {configured:false}
      if(JSON.parse(options.body).mode==='dry-run')return checks.promise
      replacements++
    }
  }
  vm.runInNewContext(readFileSync(new URL('./public/backup.js',import.meta.url),'utf8'),ctx)
  ctx.window.renderBackup()
  const verify=()=>form.onsubmit({preventDefault(){}})
  const run=verify()
  file.onchange()
  checks.resolve({agencyId:2,currentCounts:{},backupCounts:{}})
  await run
  assert.equal(control('#bk-restore-preview').innerHTML,'')
  await verify()
  control('#bk-confirm-replace').checked=true
  await control('#bk-do-replace').onclick()
  assert.equal(replacements,0)
  assert.match(notice,/opérations locales/)
})
