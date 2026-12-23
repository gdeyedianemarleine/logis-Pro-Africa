// Relevés · lecture CSV, OFX, MT940 et propositions. Fichiers composés pour le test selon les formats publiés, sans donnée réelle.
import assert from 'node:assert/strict'
import test from 'node:test'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-bank.js'
const {landBank:B,landSheets:S}=globalThis

test('Montants et dates des relevés',()=>{
  for(const [s,n] of [['1 234 567',1234567],['1.234,56',1234.56],['1,234.56',1234.56],['12.500',12500],['(5 000)',-5000],['5000-',-5000],['-1\u202f500 FCFA',-1500],['150000,00',150000],['abc',null],['',null]])assert.equal(B.amount(s),n,s)
  for(const [s,d] of [['31/12/2026','2026-12-31'],['1-2-26','2026-02-01'],['20260315120000','2026-03-15'],['2026-03-15T10:00','2026-03-15'],['31/02/2026',null]])assert.equal(B.date(s),d,s)
})
test('CSV avec en-tête de banque, débit et crédit, guillemets',()=>{
  const r=B.read('\ufeffBanque d’essai;;;;\r\nCompte;XX12;;;\r\nDate opération;Libellé;Débit;Crédit;Référence\r\n02/03/2026;"VIR ""KONE""; mars";;150 000;F-1\r\n03/03/2026;FRAIS;2 500,00;;\r\nSolde;;;;\r\n','x.csv')
  assert.equal(r.kind,'CSV');const {lines,skipped}=B.fromTable(r.table,r.found);assert.deepEqual(lines.map(l=>[l.date,l.montant]),[['2026-03-02',150000],['2026-03-03',-2500]]);assert.equal(lines[0].libelle,'VIR "KONE"; mars');assert.equal(skipped.length,1)
})
test('OFX et MT940',()=>{
  const o=B.read('OFXHEADER:100\n<OFX><CURDEF>XOF<BANKTRANLIST><STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20260302120000<TRNAMT>150000.00<FITID>A1<NAME>KONE &amp; FILS<MEMO>F-1\n<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260303<TRNAMT>-2500<FITID>A2<NAME>FRAIS</STMTTRN></BANKTRANLIST></OFX>')
  assert.deepEqual(o.lines.map(l=>[l.date,l.montant,l.libelle]),[['2026-03-02',150000,'KONE & FILS · F-1'],['2026-03-03',-2500,'FRAIS']])
  const m=B.read(':20:REL\n:25:CI00\n:28C:1/1\n:60F:C260301XOF1000,\n:61:2603020302C150000,NTRFF-1//BK9\n:86:VIREMENT KONE\nAWA\n:61:260303RC2500,00NMSCNONREF\n:86:?20ANNULATION?21 VERSEMENT\n:62F:C260303XOF148500,\n-')
  assert.deepEqual(m.lines.map(l=>[l.date,l.montant,l.reference]),[['2026-03-02',150000,'F-1'],['2026-03-03',-2500,'']]);assert.equal(m.lines[1].libelle,'ANNULATION VERSEMENT')
  assert.throws(()=>B.read('<OFX><CURDEF>EUR<STMTTRN><DTPOSTED>20260302<TRNAMT>1</STMTTRN></OFX>'),/FCFA/)
})
test('Empreintes : même fichier reconnu, lignes jumelles distinctes',()=>{
  const l={date:'2026-03-02',montant:500,libelle:'X',reference:''},a=B.seal([l,l]),b=B.seal([l,l]);assert.notEqual(a[0].empreinte,a[1].empreinte);assert.deepEqual(a,b)
})
test('Propositions expliquées et opérations de confirmation',()=>{
  const row=(id,sheet,cells)=>({id,sheet,cells}),ctx=S.context([row(1,'comptes',{nom:'B',type:'Banque'}),row(2,'factures',{reference:'F-1',type:'Facture',client:9,ht:150000,etat:'Émise',date:'2026-03-01'}),row(3,'releves',{libelle:'VIR KONE AWA F-1',compte:1,date:'2026-03-02',montant:150000,empreinte:'a'}),row(4,'depenses',{objet:'Carburant',montant:2500,etat:'Validé',date:'2026-03-03'}),row(5,'releves',{libelle:'CARTE',compte:1,date:'2026-03-04',montant:-2500,empreinte:'b'}),row(6,'reglements',{reference:'R1',montant:2500,date:'2026-03-04',mode:'Espèces',vente:99})],'2026-03-05')
  const rows=ctx.rows('releves'),p=B.propose(ctx,rows[0],new Map([[9,'Awa Koné']]));assert.equal(p[0].key,'facture');assert.deepEqual(p[0].why,['solde exact','référence retrouvée','nom du client retrouvé'])
  const ops=B.confirm(ctx,rows[0],p[0],'2026-03-05');assert.equal(ops[0].cells.mode,'Virement');assert.equal(ops[1].cells.reglement,-1)
  const d=B.propose(ctx,rows[1]);assert.equal(d.length,1);assert.equal(d[0].key,'depense');assert.deepEqual(B.confirm(ctx,rows[1],d[0],'2026-03-05')[1].cells,{paye:'2026-03-04',compte:1})
})
