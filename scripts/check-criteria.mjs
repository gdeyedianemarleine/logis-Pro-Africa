// Chaque repère groupé de la matrice 3.0.6 reçoit un test isolé.
// Une ligne ne donne pas d'avis sur la portée réglementaire du scénario.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const file='docs/tracabilite-exigences.md'
const md=readFileSync(file,'utf8')
const tests=new Map()
for(const name of readdirSync('.').filter(n=>/^individual-.*\.test\.mjs$/.test(n))){
  readFileSync(name,'utf8').split(/\r?\n/).forEach((line,i)=>{
    const id=line.match(/^test\('([A-Z]{2}\d{3}) /)?.[1]
    if(!id)return
    assert.ok(!tests.has(id),'Test individuel en double '+id)
    tests.set(id,'['+name+' L'+(i+1)+'](../'+name+'#L'+(i+1)+')')
  })
}
assert.equal(tests.size,434)
const seen=new Set(),counts={P1:0,P2:0}
const doc=md.split(/\r?\n/).map(line=>{
  if(!/^\| EX\d{3} \| P[12] \|/.test(line))return line
  const cells=line.split(' | ')
  const id=cells[0].slice(2)
  assert.ok(!seen.has(id),id)
  seen.add(id)
  if(!['Groupée','Dédiée'].includes(cells[4]))return line
  assert.ok(tests.has(id),'Scénario absent '+id)
  counts[cells[1]]++
  cells[4]='Dédiée'
  cells[5]=tests.get(id)+' |'
  return cells.join(' | ')
}).join('\n')
assert.equal(seen.size,500)
assert.deepEqual(counts,{P1:291,P2:143})
if(process.argv.includes('--write'))writeFileSync(file,doc)
else assert.ok(doc===md.replaceAll('\r\n','\n'),'Actualiser la matrice avec node scripts/check-criteria.mjs --write')
console.log('500 références contrôlées dont 291 nouveaux tests P1 et 143 P2.')
