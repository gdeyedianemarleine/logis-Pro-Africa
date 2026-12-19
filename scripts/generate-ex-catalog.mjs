// Génération autonome depuis le dépôt, avec comparaison facultative au CSV fourni.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root),'utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n')

// Libellés courts du CSV 560. Les noms développés restent dans la matrice historique.
const groups = [
  'Agence','Clients','Propriétaires','Mandats','Acquéreurs','Candidatures',
  'Patrimoine','Terrains','Foncier urbain','Foncier rural','Bornage','Lotissements',
  'Stock foncier','Travaux','Commercial','Réservations','Ventes','Échéanciers',
  'Locations','Entretien','Caisse','Finances','Litiges','Documents et portails','Pilotage'
]

// L’audit lit les journaux et produit un rapport. Extraire uniquement ses données
// statiques, sans lancer cet audit ni évaluer du code fourni dans un fichier.
export function readPaths() {
  const source = read('scripts/audit-ex560.mjs')
  const mapping = source.match(/^const mapping=`([^`]+)`$/m)?.[1]
  assert.ok(mapping,'Bornes des parcours introuvables dans audit-ex560.mjs')
  const direct = source.match(/^const direct=\{\n([\s\S]*?)\n\}$/m)?.[1]
  assert.ok(direct,'Parcours directs introuvables')
  const keys = new Set([...direct.matchAll(/^ (\w+):\[/gm)].map(m=>'@'+m[1]))
  const paths = []
  for (const entry of mapping.trim().split(/\s+/)) {
    assert.match(entry,/^\d+:@?[a-zA-Z]\w*$/)
    const [last,path] = entry.split(':')
    assert.ok(Number(last)>paths.length && Number(last)<=500,entry)
    if(path.startsWith('@')) assert.ok(keys.has(path),entry)
    while(paths.length<Number(last)) paths.push(path)
  }
  assert.equal(paths.length,500)
  assert.equal(paths.filter(x=>x.startsWith('@')).length,71)
  return paths
}

function csv(source) {
  const rows=[]
  let row=[], cell='', quoted=false
  for (let i=0;i<source.length;i++) {
    const ch=source[i]
    if(ch==='"') {
      if(quoted && source[i+1]==='"') {cell+='"';i++}
      else quoted=!quoted
    } else if(!quoted && (ch===';'||ch==='\n')) {
      row.push(cell)
      cell=''
      if(ch==='\n') {if(row.length>1)rows.push(row);row=[]}
    } else cell+=ch
  }
  assert.ok(!quoted,'Champ CSV non fermé')
  if(row.length||cell) rows.push([...row,cell])
  return rows
}

function reference(path) {
  const [header,...rows]=csv(read(path))
  const full=header[2]==='Fonctionnalité'
  assert.deepEqual(header.slice(0,full?4:5),full
    ? ['ID','Module','Fonctionnalité','Critère de recette']
    : ['ID','Priorité','Module','Exigence','Critère métier'])
  const records=new Map()
  for(const row of rows){
    if(full && /^GEO\d{3}$/.test(row[0])) continue
    assert.match(row[0],/^EX\d{3}$/)
    assert.equal(row.length,header.length,row[0])
    assert.ok(!records.has(row[0]),'Doublon '+row[0])
    records.set(row[0],row.slice(full?1:2,full?4:5))
  }
  assert.equal(records.size,500)
  return {records,full}
}

export function generateCatalog(file) {
  const paths=readPaths()
  const data=reference(file ? pathToFileURL(file) : 'docs/Revue-500-v311.csv')
  const matrix=read('docs/tracabilite-exigences.md')
  const headings=[...matrix.matchAll(/^## (.+) · EX\d{3} à EX\d{3}$/gm)].map(m=>m[1])
  const rows=matrix.split('\n').filter(s=>/^\| EX\d{3} \| P[12] /.test(s))
  assert.equal(rows.length,500)
  assert.equal(headings.length,25)
  return rows.map((line,i)=>{
    const [id,,title,criterion]=line.slice(2,-2).split(' | ')
    assert.equal(id,'EX'+String(i+1).padStart(3,'0'))
    const groupIndex=Math.floor(i/20)
    const group=groups[groupIndex]
    assert.ok(group && title && criterion,id)
    assert.deepEqual(data.records.get(id),[data.full?group:headings[groupIndex],title,criterion],id+' écart entre matrice et CSV')
    const target=paths[i],direct=target.startsWith('@')
    return {id,module:groupIndex+1,group,title,criterion,caseType:direct?'':target,key:direct?target:''}
  })
}

export function serializeCatalog(rows) {
  return '// Généré par scripts/generate-ex-catalog.mjs. Ne pas modifier manuellement.\n'+
    ';globalThis.logisExCatalog = [\n'+rows.map(item=>'  '+JSON.stringify(item)).join(',\n')+'\n];\n'
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const catalog=generateCatalog(process.argv[2])
  writeFileSync(new URL('public/ex-catalog.js',root),serializeCatalog(catalog))
  console.log('500 exigences, 429 rattachements aux contrôles et 71 parcours directs.')
}
