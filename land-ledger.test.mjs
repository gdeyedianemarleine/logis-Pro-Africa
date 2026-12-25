// Clôture mensuelle : un mois figé ne change plus, l’écart passe dans le mois suivant.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {open} from './fixtures/agence-essai.mjs'
import {DatabaseSync} from 'node:sqlite'
import {landLedger,attachLedger,restoreLedger} from './land-ledger.mjs'

const POSTES=['Clients','Honoraires','TVA collectée','Caisse']
function books(){
  const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE audit(seq INTEGER PRIMARY KEY,action TEXT,kind TEXT,id TEXT,actor TEXT)')
  let id=0;const rows=[],add=(sheet,cells)=>{rows.push({id:++id,sheet,cells});return rows.at(-1).cells}
  POSTES.forEach((poste,i)=>add('postes',{poste,numero:String(4110+i)}))
  const l=landLedger(db,{list:()=>rows,transaction:fn=>{db.exec('BEGIN');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}},clock:()=>Date.parse('2026-06-15T10:00:00Z')})
  return {db,rows,add,l}
}
const boss={id:1,login:'chef',name:'Chef Essai',role:'manager'}
const sums=list=>{const m={};for(const e of list)for(const x of e.lines)m[x.poste]=(m[x.poste]||0)+x.debit-x.credit;return m}

test('figer, corriger, régulariser et contrôler la chaîne',()=>{
  const {db,add,l}=books(),bill=add('factures',{reference:'F-1',type:'Facture',etat:'Émise',date:'2026-02-10',ht:100000,tva:18});add('reglements',{reference:'R-1',date:'2026-03-05',montant:50000,mode:'Espèces',facture:5})
  assert.throws(()=>l.close('2026-06',boss),/pas terminé/);assert.throws(()=>l.close('2026-13',boss),/invalide/);assert.throws(()=>l.close('2026-02',{...boss,role:'agent'}),/réservée/)
  assert.throws(()=>l.close('2026-02',{...boss,restrictions:['readOnly']}),/réservée/)
  const feb=l.close('2026-02',boss);assert.equal(feb.count,1);assert.equal(feb.debit,118000);assert.throws(()=>l.close('2026-02',boss),/déjà clos/);assert.throws(()=>l.close('2026-04',boss),/dans l’ordre/)
  // La facture change après la clôture : février reste identique, mars porte la différence.
  bill.ht=80000;assert.equal(l.overview(boss).drift,1);assert.equal(l.read('2026-02',boss).entries[0].lines[0].debit,118000)
  const mar=l.close('2026-03',boss);assert.equal(mar.fixes,1);const fix=l.read('2026-03',boss).entries[0];assert.match(fix.libelle,/^Régularisation · Facture/);assert.deepEqual(sums([fix]),{Clients:-23600,Honoraires:20000,'TVA collectée':3600});assert.equal(fix.no,2)
  assert.equal(l.overview(boss).drift,0,'écart soldé');assert.equal(l.close('2026-04',boss).count,0)
  // Une pièce annulée puis une pièce antidatée.
  bill.etat='Annulée';add('factures',{reference:'F-2',type:'Facture',etat:'Émise',date:'2026-02-20',ht:10000});const may=l.close('2026-05',boss);assert.equal(may.fixes,2)
  const all=['2026-02','2026-03','2026-04','2026-05'].flatMap(m=>l.read(m,boss).entries);assert.deepEqual(sums(all),{Clients:10000-50000,Honoraires:-10000,'TVA collectée':0,Caisse:50000});assert.deepEqual(all.map(e=>e.no),all.map((e,i)=>i+1))
  // Sauvegarde reprise ailleurs, puis altérée.
  const saved={};attachLedger(db,saved);const other=books();restoreLedger(other.db,saved.ledgerMonths);assert.deepEqual(other.l.overview(boss).faults,[]);assert.equal(other.l.overview(boss).months.length,4)
  const bad=structuredClone(saved.ledgerMonths);bad[1].entries=bad[1].entries.replace('23600','13600');assert.throws(()=>restoreLedger(books().db,bad),/incohérentes/)
  db.exec("UPDATE ledger_months SET entries=replace(entries,'118000','18000') WHERE month='2026-02'");assert.deepEqual(l.overview(boss).faults,['2026-02'])
})

test('une clôture incomplète est refusée',()=>{
  const {add,l,rows}=books();add('factures',{reference:'F-1',type:'Facture',etat:'Émise',date:'2026-02-10',ht:1000});rows.splice(1,1)
  assert.throws(()=>l.close('2026-02',boss),/numéro de compte de : Honoraires/);assert.equal(l.overview(boss).months.length,0)
})

test('route : droits, succursales et sauvegarde',async t=>{
  const {boss:chief,staff,root,agent,add}=await open(t)
  assert.equal((await staff('land-ledger')).status,403)
  await root('admin/users',{login:'compta',name:'Compta Essai',role:'comptable',agencyId:1,password:'MotDePasse!2026'});const desk=agent();await desk('auth/login',{login:'compta',password:'MotDePasse!2026',space:'land'})
  const month='2024-01',done=await desk('land-ledger',{action:'close',month});assert.equal(done.status,200,JSON.stringify(done.data));assert.equal((await chief('land-ledger')).data.next,'2024-02');assert.equal((await chief('land-ledger?month='+month)).data.month,month)
  const copy=await chief('backup/export');assert.equal(copy.status,200);assert.equal(copy.data.data.ledgerMonths[0].month,month)
  await chief('land-visa',{action:'rule',rule:'branch',active:true});assert.equal((await desk('land-ledger')).status,403);assert.equal((await chief('land-ledger')).status,200)
})
