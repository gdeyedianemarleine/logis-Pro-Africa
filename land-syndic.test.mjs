// Comptabilité de syndic : équilibre, reprise des appels, annulation, régularisation au franc et clôture figée.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {open} from './fixtures/agence-essai.mjs'

test('du premier appel à la clôture',async t=>{
  const {boss,staff,add}=await open(t),year=new Date().getUTCFullYear()-1,d=x=>year+'-'+x
  const co=await add(boss,'copros',{nom:'Résidence Essai',base:1000}),lots=[];for(const [numero,tantiemes] of [['A1',333],['A2',333],['A3',334]])lots.push(await add(boss,'coprolots',{numero,copro:co,tantiemes}))
  let key=0;const send=async(action,more={},status=200)=>{const r=await boss('land-syndic',{action,copro:co,key:'essai-'+String(++key).padStart(6,'0'),...more});assert.equal(r.status,status,action+' '+JSON.stringify(r.data).slice(0,300));return r.data}
  const see=async()=>(await boss('land-syndic?copro='+co)).data,sum=s=>s.trial.reduce((n,a)=>n+a.debit-a.credit,0)
  assert.equal((await staff('land-syndic')).status,403)
  const N={banque:'5210',copros:'4500',provisions:'7010',fonds:'1050',travaux:'1060',fournisseurs:'4010',charges:'6050',produits:'7580'};for(const [role,number] of Object.entries(N))await send('account',{role,number,title:'Compte '+role})
  await send('account',{role:'banque',number:'5211',title:'x'},409);await send('account',{role:'charges',number:'60A',title:'x'},422);await send('account',{role:'charges',number:'6100',title:'Gardiennage'})
  const acc=Object.fromEntries((await see()).accounts.map(a=>[a.number,a.id]))
  // Reprise déséquilibrée sans compte de report : refus entier, rien n’est ouvert.
  await send('start',{start:d('01-01'),balances:{banque:50000}},409);assert.equal((await see()).book,null)
  await send('account',{role:'report',number:'1100',title:'Report'});await send('start',{start:d('01-01'),balances:{banque:50000,fonds:30000,lots:{[lots[0]]:5000}}});await send('start',{start:d('01-01')},409)
  const call=(lot,montant,more={})=>add(boss,'appels',{objet:'Charges T1',lot,nature:'Charges courantes',date:d('02-01'),echeance:d('02-28'),montant,...more})
  const calls=[await call(lots[0],100001),await call(lots[1],100000),await call(lots[2],100000)];await call(lots[0],20000,{nature:'Fonds de travaux',objet:'Fonds'});await call(lots[0],1,{date:(year-1)+'-05-01',objet:'Ancien'})
  let s=await see();assert.equal(s.pending.list.length,4);assert.equal(s.pending.older,1);s=(await send('sync')).state;assert.equal(s.pending.list.length,0);assert.equal(sum(s),0)
  // Appel corrigé après reprise : seule la différence passe.
  await boss('land-rows',{ops:[{op:'set',id:calls[1],cells:{montant:90000}}]});assert.equal((await see()).pending.list[0].value,-10000);await send('sync')
  // Encaissement : la colonne Réglé suit, une double saisie est refusée, l’annulation rend l’appel impayé.
  await send('receive',{lot:lots[1],amount:60000,date:d('03-01'),mode:'Virement',key:'meme-cle-01'});await send('receive',{lot:lots[1],amount:60000,date:d('03-01'),mode:'Virement',key:'meme-cle-01'},409)
  const regle=async id=>(await boss('land-rows')).data.find(r=>r.id===id).cells.regle||0;assert.equal(await regle(calls[1]),60000);s=await see();await send('reverse',{entry:s.entries.find(e=>e.source.startsWith('recu:')).id,reason:'Chèque rejeté',date:d('03-02')});assert.equal(await regle(calls[1]),0)
  await send('receive',{lot:lots[1],amount:60000,date:d('03-05'),mode:'Virement'});assert.equal(await regle(calls[1]),60000);await send('receive',{lot:lots[1],amount:-5,date:d('03-05'),mode:'Virement'},422)
  // Charges : facture à payer, dépense payée, fonds de travaux limité à son solde.
  await send('charge',{funding:'courant',account:acc[6050],amount:200000,date:d('04-01'),label:'Eau',supplier:'Fournisseur d’essai'});await send('charge',{funding:'courant',account:acc[6100],amount:100000,date:d('05-01'),label:'Gardien',paid:true})
  await send('charge',{funding:'fonds',amount:50001,date:d('06-01'),label:'Toiture',paid:true},409);await send('charge',{funding:'fonds',amount:50000,date:d('06-01'),label:'Toiture',paid:true})
  s=await see();const bill=s.entries.find(e=>e.unpaid);await send('settle',{entry:bill.id,date:d('04-20')});await send('settle',{entry:bill.id,date:d('04-21')},409);await send('reverse',{entry:bill.id,reason:'essai',date:d('05-02')},409)
  await send('income',{account:acc[7580],amount:9,date:d('07-01'),label:'Intérêts'});await send('misc',{debit:acc[4500],debitLot:lots[2],credit:acc[7580],amount:1,date:d('07-02'),label:'Frais de relance'});await send('misc',{debit:acc[4500],credit:acc[7580],amount:1,date:d('07-02'),label:'Sans lot'},422)
  // Répartition : 300 000 − 10 = 299 990 aux tantièmes, exacte au franc.
  let p=(await boss('land-syndic',{action:'preview',copro:co,end:d('12-31')})).data;assert.deepEqual(p.stops,[]);assert.equal(p.total,299990);assert.deepEqual(p.shares.map(x=>x.part),[99897,99897,100196]);assert.equal(p.shares.reduce((n,x)=>n+x.part,0),299990);assert.equal(p.provisions,290001)
  await boss('land-rows',{ops:[{op:'set',id:lots[0],cells:{tantiemes:300}}]});assert.match((await boss('land-syndic',{action:'preview',copro:co,end:d('12-31')})).data.stops[0],/tantièmes/);await boss('land-rows',{ops:[{op:'set',id:lots[0],cells:{tantiemes:333}}]})
  await send('close',{end:d('12-31'),digest:'x'},409);s=(await send('close',{end:d('12-31'),digest:p.digest})).state
  const y=s.years[0],bal=Object.fromEntries(s.trial.map(a=>[a.number,a.debit-a.credit]));assert.equal(sum(s),0);for(const n of ['6050','6100','7010','7580'])assert.equal(bal[n],0,n);assert.equal(bal[4500],y.lots.reduce((n,l)=>n+l.solde,0));assert.equal(bal[1050],0);assert.equal(s.from,(year+1)+'-01-01');assert.deepEqual(s.faults,[])
  // L’exercice clos ne reçoit plus rien. Une correction d’appel passe dans le suivant.
  await send('charge',{funding:'courant',account:acc[6050],amount:1,date:d('12-31'),label:'Tard'},409);await boss('land-rows',{ops:[{op:'set',id:calls[2],cells:{montant:99000}}]});s=(await send('sync')).state;assert.equal(s.entries.at(-1).date,s.from);assert.match(s.entries.at(-1).label,/^Correction/);assert.deepEqual(s.faults,[])
  assert.ok(s.entries.every(e=>e.lines.reduce((n,l)=>n+l.debit-l.credit,0)===0))
  // Sauvegarde fidèle, sauvegarde altérée refusée.
  const {createBackupService}=await import('./backup.mjs');assert.ok(createBackupService);const {restoreSyndic,landSyndic}=await import('./land-syndic.mjs'),{DatabaseSync}=await import('node:sqlite'),copy=(await boss('backup/export')).data
  assert.equal((await boss('backup/restore',{mode:'replace',snapshot:copy})).status,200);assert.deepEqual((await see()).years[0],y)
  const db=new DatabaseSync(':memory:');landSyndic(db,{list:()=>[]});const bad=structuredClone(copy.data.syndic),e=bad.syndic_entries.find(x=>x.lines.includes('200000'));e.lines=e.lines.replaceAll('200000','100000');assert.throws(()=>restoreSyndic(db,bad),/altérée/);restoreSyndic(db,copy.data.syndic)
})
