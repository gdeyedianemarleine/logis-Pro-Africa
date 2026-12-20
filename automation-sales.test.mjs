import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/cases-sales.js'
import {automate} from './automation-sales.mjs'
import {apply} from './effects-sales.mjs'

const today='2026-12-19'
const context=caseFiles=>({today,state:{caseFiles},check:(ok,msg)=>assert.ok(ok,msg),
  get:(kind,id)=>({id,number:'A'+id,developmentId:5,area:450})})

test('Régression EX329–331 · les brouillons incomplets ne participent ni au tri ni aux délais des conditions',()=>{
  const condition=(id,stage,due,result='En attente')=>({id,caseType:'saleCondition',originEx:'EX329',stage,linkedId:4,
    details:{promise:'PROM',condition:'Clause '+id,owner:'Banque',due,result}})
  const file=condition(1,'approved','2026-12-24')
  const ctx=context([file,condition(2,'draft'),condition(3,'archived','2026-12-15'),condition(4,'review','2026-12-18','Défaillante'),
    condition(5,'draft','2026-12-10')])
  const entries=automate(file,ctx).entries
  assert.deepEqual(entries.map(c=>[c.label,c.phase,c.joursRestants]),[['Clause 4','review',-1],['Clause 1','approved',5]])
  assert.equal(apply(file,ctx).values['Conditions ouvertes'],2)
})

test('Régression EX297 · la visite antérieure vise le même lot, y compris une étape secondaire, et doit avoir pris fin',()=>{
  const visit=(id,linkedId,date,status='Effectuée',others)=>({id,caseType:'salesTour',originEx:'EX297',stage:'approved',linkedId,
    details:{reference:'B-01',date,start:'08:00',end:'09:00',status,others,vehicle:'CAR-1',meeting:'Portail',barrier:'Aucun'}})
  const file=visit(8,4,today)
  Object.assign(file.details,{previous:'B-01',reference:'RETOUR'})
  const initial=visit(7,3,'2026-12-15','Effectuée','1,4')
  const ctx=context([visit(1,44,'2026-12-01'),visit(2,4,'2026-12-17','Absence'),visit(3,4,'2026-12-18','Prévue'),
    visit(4,4,'2026-12-22'),visit(5,4,today),{...visit(6,4,'2026-12-16'),stage:'review'},initial,file])
  assert.equal(automate(file,ctx).entries[0].delaiDepuisVisite,4)
  assert.equal(apply(file,ctx).values['Visite initiale'],7)
})

test('Régression EX340 · une condition au brouillon ne suspend pas la clôture, une condition en revue la suspend',()=>{
  const file={id:2,linkedId:4,caseType:'deedClosing',originEx:'EX340',stage:'approved',details:{date:today,promise:'PROM',
    buyer:35,promisedBuyer:35,act:'ACTE',signature:today,pending:0,close:'Oui',transfer:'MUTATION'}}
  const term={id:1,linkedId:4,caseType:'saleCondition',stage:'draft',details:{promise:'PROM'}}
  const ctx=context([file,term])
  ctx.state.contacts=[{id:35,role:'Prospect'}]
  ctx.geoGuard=ids=>assert.deepEqual(ids,[4])
  const review=()=>caseTools.review(caseTools.find('deedClosing'),file.details,
    {...ctx,id:file.id,record:{id:4},stage:'approved'})
  assert.deepEqual(review().errors,[])
  assert.equal(apply(file,ctx).values['Formalités restantes'],0)
  term.stage='review'
  Object.assign(term.details,{condition:'Accord bancaire',due:today,owner:'Banque',result:'En attente'})
  assert.match(review().errors.join(),/attente/)
  assert.throws(()=>apply(file,ctx),/Clôture suspendue/)
})
