import test from 'node:test'
import assert from 'node:assert/strict'
import './public/land-rules.js'
import './public/lot-import.js'
const {csv,preview,read,template}=globalThis.logisLotImport
const site={id:1,name:'Domaine',area:1000,roadArea:100,facilityArea:50}
const head='Îlot;N° de lot;Surface (m²);Prix de vente (FCFA);Affectation;IDUFCI;Référence cadastrale\n'
const inspect=(body,lots=[])=>preview(csv(head+body),site,lots)

test('EX242 EX483 · CSV Excel, guillemets, virgule décimale, espaces et zéros initiaux',async()=>{
  const file=new File(['\uFEFFsep=;\r\n'+head+'A;001;100,50;1 250 000;Commercialisable;CI-8;"Cadastre ""A""; Nord"'],'test.csv')
  const result=preview(await read(file),site,[])
  assert.deepEqual(result.rows,[{developmentId:1,number:'001',blockCode:'A',area:100.5,price:1250000,usageType:'Commercialisable',status:'Disponible',idufci:'CI-8',cadastralRef:'Cadastre "A"; Nord'}])
  assert.equal(result.remaining,749.5)
  assert.equal(preview(csv(template+'\nA;01;100;300000;;;;;'),site,[]).rows.length,1)
})
test('EX242 · numéro physique malgré les cellules sur plusieurs lignes et les lignes vides',()=>{
  const result=inspect('A;12;150;100;;;"Deux\nlignes"\n\nB;13;-20;8,4;;;')
  assert.equal(result.entries[1].line,5)
  assert.match(result.entries[1].errors.join(' '),/Surface.*Prix/)
  assert.deepEqual(result.rows,[])
  assert.throws(()=>inspect('A;"12;0;0;;;'),/Ligne 2/)
  assert.throws(()=>preview(csv('Lot;Surface;Surface;Prix\nA;1;2;3'),site,[]),/double/)
})
test('EX243 · la simulation conserve le stock et refuse tout le lot en cas d’erreur',()=>{
  const stock=Object.freeze([Object.freeze({developmentId:1,number:'1',area:600,idufci:'CI-1'})])
  const result=inspect('A;2;200;50;;;\nB;3;60;80;Espace vert;ci-1;',stock)
  assert.equal(stock.length,1)
  assert.equal(result.invalid,1)
  assert.equal(result.rows.length,0)
  assert.match(result.entries[1].errors.join(' '),/Prix nul.*IDUFCI.*Emprise/)
  assert.equal(inspect('A;2;250;0;Équipement collectif;;',stock).remaining,0)
})
test('EX244 · clé par lotissement, îlot et lot, suffixe distinct et normalisation Unicode',()=>{
  const stock=[{developmentId:2,number:'12',blockCode:'A',area:10,idufci:'Unique'}]
  const body='A;12;20;100;;;\nB;12;20;100;;;\nB;12 bis;20;100;;;'
  assert.equal(inspect(body,stock).rows.length,3)
  assert.match(inspect(body+'\nｂ;12   BIS;20;100;;;',stock).entries.at(-1).errors[0],/ligne 4/)
  assert.match(inspect('A;12;20;100;;UNIQUE;',stock).entries[0].errors[0],/IDUFCI/)
  assert.match(inspect('A;12;20;100;;;',[{...stock[0],developmentId:1}]).entries[0].errors[0],/stock/)
})
test('EX242 · prévient les imports de stock attribué ou d’un autre programme',()=>{
  const result=preview(csv('Lot,Surface,Prix,Statut,Lotissement\n12,20,100,Vendu,Autre'),site,[])
  assert.equal(result.entries[0].errors.length,2)
  assert.equal(result.rows.length,0)
  assert.equal(preview(csv('Lot\tSurface\tPrix\n12\t200\t4000'),site,[]).rows[0].number,'12')
})
test('EX243 · limites du lot et formats refusés avant toute écriture',async()=>{
  const rows=Array.from({length:201},(_,i)=>'A;'+i+';1;100;;;')
  assert.equal(inspect(rows.slice(0,200).join('\n')).rows.length,200)
  assert.throws(()=>inspect(rows.join('\n')),/200/)
  await assert.rejects(read(new File(['abc'],'abc.xls')),/Formats/)
  await assert.rejects(read(new File(['abc'],'abc.xlsx')),/XLSX/)
})
test('EX243 · contrôle du poids de la requête UTF-8 avant envoi',()=>{
  const rows=Array.from({length:200},(_,i)=>'A;'+i+';1;100;;;'+ 'é'.repeat(400))
  assert.throws(()=>inspect(rows.join('\n')),/128 Ko/)
})

test('EX242, EX243, EX483 · valeurs juxtaposées et centimes de FCFA ne sont pas convertis silencieusement',()=>{
  const result=inspect('A;0001;2 0;1800;;;\nA;0002;10;1 23 456;;;\nA;0003;10;9007199254740990,25;;;\nA;0004;2 000,05;35 000,00;;;')
  assert.equal(result.rows.length,0)
  assert.match(result.entries[0].errors.join(),/Surface/)
  assert.match(result.entries[1].errors.join(),/Prix/)
  assert.match(result.entries[2].errors.join(),/Prix/)
  assert.deepEqual(result.entries[3].errors,['Emprise disponible dépassée'])
  assert.equal(result.entries[3].row.price,35000)
  assert.equal(result.entries[3].row.number,'0004')
})
