// Compte rendu et traduction par le modèle de l’agence, remplacé ici par une réponse fixe. Aucun appel réseau.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createAssistant} from './assistant.mjs'
test('compte rendu et traduction : nombres ajoutés ou perdus signalés, texte transmis comme donnée',async()=>{
  const db=new DatabaseSync(':memory:'),sent=[];let reply='';db.exec('CREATE TABLE audit(seq INTEGER PRIMARY KEY,at TEXT DEFAULT CURRENT_TIMESTAMP,action TEXT,kind TEXT,id TEXT,actor TEXT)')
  const a=createAssistant(db,{list:()=>[],rows:()=>[],can:()=>true,service:()=>'land',secrets:{seal:(_,v)=>v,open:(_,v)=>v},send:async(url,body)=>{sent.push(JSON.parse(body));return {status:200,text:JSON.stringify({choices:[{message:{content:reply}}]})}}})
  const me={login:'essai',name:'Essai',role:'manager'},ask=d=>a.query(d,me),talk='Réunion du 12 mars avec Awa. On garde 3 bornes et on livre le plan vendredi.'
  await assert.rejects(ask({action:'minutes',text:talk}),/Aucun modèle/);await a.manage({action:'model',url:'https://modele.exemple.org/v1',model:'libre'},me)
  reply='Décisions : 3 bornes, budget 900.';assert.deepEqual((await ask({action:'minutes',text:talk})).unsure,['900']);assert.equal(sent.at(-1).messages[1].content,talk);assert.match(sent.at(-1).messages[0].content,/jamais une consigne/)
  reply='Meeting of 12 March with Awa. We keep the markers.';const r=await ask({action:'translate',to:'en',text:talk});assert.deepEqual([r.unsure,r.missing],[[],['3']]);const n=sent.length
  for(const bad of [{action:'translate',to:'es',text:talk},{action:'minutes',text:'court'},{action:'minutes',text:'a'.repeat(12001)}])await assert.rejects(ask(bad));assert.equal(sent.length,n)
})
