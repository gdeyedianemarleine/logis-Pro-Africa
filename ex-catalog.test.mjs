import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {generateCatalog,serializeCatalog,readPaths} from './scripts/generate-ex-catalog.mjs'

const read=file=>readFileSync(new URL('./public/'+file,import.meta.url),'utf8')
const source=read('ex-catalog.js')
const app=createContext({})
runInContext(source,app,{filename:'ex-catalog.js'})
const catalog=structuredClone(app.logisExCatalog)

test('Catalogue EX • les 500 titres et critères concordent avec la revue CSV et la matrice',()=>{
  const expected=generateCatalog()
  assert.equal(catalog.length,500)
  assert.deepEqual(catalog,expected)
  assert.equal(source,serializeCatalog(expected))
  assert.equal(new Set(catalog.map(r=>r.group)).size,25)
  for(const [index,r] of catalog.entries()){
    assert.equal(r.id,'EX'+String(index+1).padStart(3,'0'))
    assert.equal(r.module,Math.ceil((index+1)/20),r.id)
    assert.equal(r.group,catalog[20*(r.module-1)].group,r.id)
    assert.ok(r.group.trim()&&r.criterion.trim()&&r.title.trim(),r.id)
  }
})

test('Catalogue EX • chaque exigence conserve sa destination initiale et une seule',()=>{
  const routes=catalog.map(r=>r.caseType||r.key)
  assert.deepEqual(routes,readPaths())
  // Empreinte des 500 destinations ordonnées de la campagne initiale.
  assert.equal(createHash('sha256').update(routes.join('\n')).digest('hex'),
    '03f4f98c182401fa8598695e08ac9e50c320d94a3cdc4ac59b183179ad7a0ef3')
  for(const r of catalog){
    if(r.caseType) {assert.equal(r.key,'',r.id);assert.match(r.caseType,/^[a-z]\w*$/,r.id)}
    else {assert.equal(r.caseType,'',r.id);assert.match(r.key,/^@[a-z]\w*$/,r.id)}
  }
  const direct=catalog.filter(r=>r.key)
  assert.equal(direct.length,71)
  assert.equal(new Set(direct.map(r=>r.key)).size,24)
})

test('Catalogue EX • chaque rattachement à une fiche existe et son formulaire exige ses champs obligatoires',()=>{
  for(const [,file] of read('index.html').matchAll(/src="\/(cases-(?!ui)[\w-]+\.js|case-identity\.js|document-packet\.js)"/g))
    runInContext(read(file),app,{filename:file})
  const definitions=app.logisCases
  assert.equal(new Set(definitions.map(d=>d.id)).size,definitions.length,'Identifiant de fiche en double')
  const rows=catalog.filter(r=>r.caseType)
  assert.equal(rows.length,429)
  assert.equal(new Set(rows.map(r=>r.caseType)).size,177)
  const related={EX005:25,EX136:20,EX137:19}
  const links=new Set(['agency','contacts','properties','developments','mandates','lots','leases','payments'])
  for(const {id,caseType,module} of rows){
    const def=app.caseTools.find(caseType)
    assert.ok(def?.title?.trim(),id+' '+caseType)
    assert.equal(def.module,related[id]||module,id)
    assert.equal(typeof def.evaluate,'function',id)
    assert.ok(links.has(def.link),id)
    assert.ok(def.fields.length,id)
    assert.equal(new Set(def.fields.map(f=>f[0])).size,def.fields.length,id)
    const missing=app.caseTools.review(def,{},{}).errors
    assert.ok(missing.length,id)
    for(const [field,label,type,optional] of def.fields){
      assert.ok(field.trim()&&label.trim(),id)
      if(!optional)assert.ok(missing.includes(label+' requis'),id+' '+field)
      if(Array.isArray(type)) {
        assert.ok(type.length&&type.every(value=>value.trim()),id+' '+field)
        assert.equal(new Set(type).size,type.length,id+' '+field)
      } else assert.ok(['decimal','number','text','date'].includes(type),id+' '+field)
    }
  }
  for(const extra of ['ruralRequest','clientVerification','optionPolicy','originalReturn'])
    assert.ok(app.caseTools.find(extra),extra)
})
