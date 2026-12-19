import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import './public/cases-core.js'
import './public/cases-land.js'

const context=vm.createContext({caseTools,window:{addEventListener(){}},document:{addEventListener(){}},addEventListener(){}})
vm.runInContext(readFileSync(new URL('./public/dashboard.js',import.meta.url),'utf8'),context)
const day='2026-12-19'
const data=()=>({
 developments:[{id:1,planVersion:'A'},{id:2,planVersion:'B'}],
 lots:[1,2,3,4,5].map(id=>({id,developmentId:id===5?2:1,status:id===4?'Inactif':'Disponible',area:500})),
 caseFiles:[]
})
const contour=(id,stage='approved')=>({caseType:'lotSurvey',linkedId:id,id,stage,details:{
 plan:'A',crs:'UTM 30N',points:'A 0 0; B 20 0; C 20 25; D 0 25',source:'Relevé professionnel',accuracy:.2,visa:'V'
}})
test('GEO058 · distinguer tracés individuels, plans projet, anciens plans et dossiers inactifs',()=>{
 const input=data()
 input.caseFiles=[{...contour(1),caseType:'landSurvey'},contour(2,'draft'),contour(3),contour(4),contour(5)]
 const report=context.landCoverage(input,day,1)
 assert.equal(report.total,3)
 for(const [i,k] of ['none','indicative','approved'].entries())assert.equal(report.groups[k][0].lot.id,i+1)
 assert.equal(context.landCoverage(input,day,2).groups.indicative.length,1)
 input.caseFiles.push({...contour(3,'draft'),id:8})
 assert.equal(context.landCoverage(input,day,1).groups.approved.length,0)
 input.caseFiles.at(-1).stage='archived'
 assert.equal(context.landCoverage(input,day).groups.approved.length,1)
 input.caseFiles[2].details.source='Capture mobile'
 assert.equal(context.landCoverage(input,day).groups.approved.length,0)
})
test('GEO059 · âge des demandes ouvertes séparé des délais de réponse, dossiers incomplets exclus',()=>{
 const input=data()
 const request=(id,requested,received)=>({id,linkedId:1,caseType:'urbanDeposit',stage:'draft',details:{requested,received,response:received?'retour':null,expected:'2026-12-15'}})
 input.caseFiles=[request(1,'2026-12-03'),request(2,'2026-12-10','2026-12-12'),request(3,'2026-12-13','2026-12-18'),request(4,'2026-12-20'),request(5,'2026-12-18')]
 const r=context.landCoverage(input,day)
 assert.equal(r.pending.length,2)
 assert.equal(r.pending[0].days,16)
 assert.equal(r.pending[0].late,true)
 assert.equal(r.mean,3.5)
 assert.equal(r.answers.length,2)
 assert.equal(r.incomplete,1)
 assert.equal(context.landCoverage(input,day,2).mean,null)
})
