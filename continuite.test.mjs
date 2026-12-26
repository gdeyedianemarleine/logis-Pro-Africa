// Reprise depuis la dernière copie dans une base neuve, et interruption lors d’un redémarrage · sur cette machine seulement.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {open} from './fixtures/agence-essai.mjs'
import {recover,interruption,compare} from './scripts/essai-continuite.mjs'

test('dernière copie relue du second stockage, restaurée, redémarrée et comparée',async t=>{
  const box=new Map(),writes=[],s=createServer(async(q,r)=>{
    const parts=[];for await(const x of q)parts.push(x);const u=new URL(q.url,'http://x');if(q.method!=='GET')writes.push(q.method)
    if(u.searchParams.has('list-type')){const p=u.searchParams.get('prefix');return r.end('<R><IsTruncated>false</IsTruncated>'+[...box.keys()].map(k=>k.slice(8)).filter(k=>k.startsWith(p)).sort().map(k=>'<Key>'+k+'</Key>').join('')+'</R>')}
    if(q.method==='PUT'){box.set(u.pathname,Buffer.concat(parts));return r.end()}
    if(q.method==='DELETE'){box.delete(u.pathname);return r.writeHead(204).end()}
    box.has(u.pathname)?r.end(box.get(u.pathname)):r.writeHead(404).end()
  }).listen(0,'127.0.0.1');await once(s,'listening');t.after(()=>{s.closeAllConnections();s.close()})
  for(const [k,v] of Object.entries({BACKUP_S3_ENDPOINT:'http://127.0.0.1:'+s.address().port,BACKUP_S3_BUCKET:'copies',BACKUP_S3_ACCESS_KEY_ID:'a',BACKUP_S3_SECRET_ACCESS_KEY:'b',VAULT_KEY:'e'.repeat(64)})){const old=process.env[k];process.env[k]=v;t.after(()=>{if(old===undefined)delete process.env[k];else process.env[k]=old})}
  const {boss,add,stop}=await open(t);await add(boss,'parcelles',{designation:'Avant sinistre'});await boss('land-vault',{action:'add',kind:'cle',label:'Clé',secret:'valeur'});assert.equal((await boss('backup/copies',{action:'copy'})).status,200);stop();writes.length=0
  const r=await recover('stockage','1');assert.equal(r.ok,true,JSON.stringify(r.ecarts)+r.alterations);assert.ok(r.fiches>50);assert.match(r.copie,/^agence-1\/sauvegardes\//);assert.ok(r.total>0&&r.durees.restauration>=0);assert.deepEqual(writes,[],'le stockage est seulement lu')
  await assert.rejects(recover('stockage','2'),/Aucune copie/)
})
test('un écart est nommé, une copie abîmée est refusée',async t=>{
  const a={data:{records:{lots:[{id:1,n:1},{id:2}],contacts:[]},officeVault:[1,2]}},b={data:{records:{lots:[{id:1,n:2},{id:3}],contacts:[]}}}
  assert.deepEqual(compare(a,b).ecarts,[{partie:'lots',absentes:1,enTrop:1,differentes:1},{partie:'officeVault',attendu:2,trouve:0}])
  const mark={seq:1,at:'2026-01-01',action:'create',kind:'lots',id:'1',actor:'a'},own={data:{records:{},audit:[mark]}};assert.deepEqual(compare(own,{data:{records:{},audit:[],auditPast:[{...mark,lot:'x',device:''}]}}).ecarts,[]);assert.deepEqual(compare(own,{data:{records:{},audit:[{...mark,actor:'b'}]}}).ecarts,[{partie:'journal',absentes:1}])
  const dir=mkdtempSync(join(tmpdir(),'copie-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const {root}=await open(t),snapshot=(await root('backup/export')).data,file=join(dir,'c.json')
  snapshot.data.records.contacts[0].name='Nom changé';writeFileSync(file,JSON.stringify(snapshot));await assert.rejects(recover(file),/backup\/restore/)
  writeFileSync(file,'{"format":"x"}');await assert.rejects(recover(file),/autre type/)
})
test('redémarrage : la coupure est mesurée et aucune écriture confirmée n’est perdue',async()=>{
  const r=await interruption(2);assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.perdues,0);assert.ok(r.ecritures>0);assert.ok(r.coupures.every(n=>n>0&&n<30000))
})
