import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {readFile,readdir,stat} from 'node:fs/promises'
const require=createRequire(import.meta.url)
const doc=require('./scripts/video/document.cjs')
const {LOGIS_GUIDE:G,LOGIS_VIDEO:V}=globalThis
const text=p=>readFile(new URL(p,import.meta.url),'utf8').then(s=>s.replaceAll('\r\n','\n'))
const images=new Set(await readdir(new URL('./public/guide/',import.meta.url)))
for(const [kind,g] of Object.entries(G)){
  const cards=g.parties.flatMap(p=>p[1]),ids=cards.map(c=>c[0])
  test(`Mode d’emploi ${kind} : fiches, vidéo, scènes et images concordent`,()=>{
    assert.equal(new Set(ids).size,ids.length)
    assert.deepEqual([...ids].sort(),V[kind].chapitres.map(c=>c[0]).sort())
    assert.deepEqual(require(`./scripts/video/scenes-${kind}.cjs`).map(s=>s[0]),V[kind].chapitres.map(c=>c[0]))
    V[kind].chapitres.reduce((a,[,b])=>(assert.ok(b>a),b),-1)
    for(const c of cards){assert.equal(c.length,6);assert.ok(c[4].length>=3);assert.ok(images.has(`${kind}-${c[0]}.webp`),c[0])}
    for(const [q,list,right,why,id] of g.quiz){assert.ok(q&&why&&list[right]);assert.ok(ids.includes(id),id)}
  })
  test(`Vidéo ${kind} : sous-titres ordonnés et taille contenue`,async()=>{
    const sec=s=>s.split(':').reduce((a,b)=>a*60+ +b,0)
    const cues=[...(await text(`./public/formation-${kind}.vtt`)).matchAll(/^(\S+) --> (\S+)\n(.+(?:\n.+)?)$/gm)]
    assert.ok(cues.length>100)
    let last=0
    for(const [,a,b,t] of cues){assert.ok(sec(a)>=last-.001&&sec(b)>sec(a),a);last=sec(b);for(const l of t.split('\n'))assert.ok(l.length<=50,l)}
    assert.ok(last<=V[kind].duree+.1)
    // Le fichier est embarqué dans les applications Android et Windows.
    assert.ok((await stat(new URL(`./public/formation-${kind}.mp4`,import.meta.url))).size<18e6)
  })
}
test('Les documents écrits suivent le mode d’emploi',async()=>{
  assert.equal(await text('./user_guide.md'),doc.guide())
  assert.equal(await text('./docs/formation.md'),doc.formation())
})
