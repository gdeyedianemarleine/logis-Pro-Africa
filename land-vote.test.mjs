import assert from 'node:assert/strict'
import test from 'node:test'
import {lab} from './fixtures/portails-lab.mjs'
import {recount} from './land-vote.mjs'

test('Vote en ligne : poids, voix unique, secret jusqu’à la clôture, résultat vérifiable',()=>lab(async({login,open})=>{
  const land=await login('land'),add=async(sheet,cells)=>(await land('POST','land-rows',{ops:[{op:'add',sheet,cells}]})).rows[0].id
  const who=[];for(const n of ['Awa Essai','Bakary Essai','Chantal Essai'])who.push((await land('POST','contacts',{name:n,role:'Prospect',phone:'0700000000'},201)).id)
  const co=await add('copros',{nom:'Résidence vote',base:1000}),lot=(numero,proprietaire,tantiemes,more={})=>add('coprolots',{numero,copro:co,proprietaire,tantiemes,...more})
  await lot('1',who[0],300);await lot('2',who[0],150);await lot('3',who[1],250);await lot('4',who[2],200,{voix:true});await lot('5',undefined,100)
  const meeting=await add('assemblees',{objet:'Assemblée 2026',copro:co}),q1=await add('votes',{resolution:'Approuver les comptes',assemblee:meeting,majorite:'Simple des voix exprimées'}),q2=await add('votes',{resolution:'Refaire le toit',assemblee:meeting,majorite:'Absolue de tous les tantièmes'})
  const p=await land('POST','votes-en-ligne',{action:'prepare',meeting});assert.deepEqual(p.people.map(x=>x.weight),[450,250]);assert.equal(p.aside.length,2)
  const closes=new Date(Date.now()+2*3600000).toISOString(),ask={action:'open',meeting,questions:[q1,q2],closes,accord:true}
  await land('POST','votes-en-ligne',{...ask,accord:false},422);await land('POST','votes-en-ligne',{...ask,closes:new Date().toISOString()},422);await (await login('rental'))('GET','votes-en-ligne',null,403)
  const b=await land('POST','votes-en-ligne',ask);assert.equal(b.links.length,2);await land('POST','votes-en-ligne',ask,409)
  const [awa,bak]=b.links,view=await open('vote',{token:awa.token,code:awa.code});assert.equal(view.voix,450);assert.equal(view.questions.length,2);assert.ok(!JSON.stringify(view).includes('Bakary'))
  // La résolution est figée pendant le vote ; un code faux ou l’accès d’un autre ne passe pas.
  await land('POST','land-rows',{ops:[{op:'set',id:q1,cells:{resolution:'Autre texte'}}]},409);await open('vote',{token:awa.token,code:bak.code},200,/incorrect/)
  await open('vote',{token:awa.token,code:awa.code,action:'voter',choix:['Pour']},422);await open('vote',{token:awa.token,code:awa.code,action:'voter',choix:['Pour','Oui']},422)
  const done=await open('vote',{token:awa.token,code:awa.code,action:'voter',choix:['Pour','Contre'],voix:9999});assert.match(done.recu,/^[a-f0-9]{64}$/);await open('vote',{token:awa.token,code:awa.code,action:'voter',choix:['Contre','Contre']},409)
  const mid=(await land('GET','votes-en-ligne')).scrutins[0];assert.ok(mid.tickets.every(t=>t.choices===null));assert.ok(!JSON.stringify(mid).includes('"Contre"'));await land('POST','votes-en-ligne',{action:'close',id:b.id},409)
  // Un lien perdu est remplacé tant que la personne n’a pas voté.
  const tb=mid.tickets.find(t=>t.name==='Bakary Essai'),ta=mid.tickets.find(t=>t.name==='Awa Essai');await land('POST','votes-en-ligne',{action:'renew',ticket:ta.id},409);const n=(await land('POST','votes-en-ligne',{action:'renew',ticket:tb.id})).links[0];await open('vote',{token:bak.token,code:bak.code},200,/incorrect/)
  const race=await Promise.allSettled([1,2].map(()=>open('vote',{token:n.token,code:n.code,action:'voter',choix:['Contre','Pour']})));assert.equal(race.filter(r=>r.status==='fulfilled').length,1)
  const end=(await land('POST','votes-en-ligne',{action:'close',id:b.id})).scrutins[0];assert.equal(end.state,'clos');assert.equal(end.sound,true);assert.deepEqual(end.result.totals,[{Pour:450,Contre:250,Abstention:0},{Pour:250,Contre:450,Abstention:0}])
  const rows=(await land('GET','state?photos=0')).landRows,row=id=>rows.find(r=>r.id===id).cells;assert.equal(row(q1).pour,450);assert.equal(row(q2).contre,450);assert.equal(row(meeting).presents,700);await land('POST','land-rows',{ops:[{op:'set',id:q1,cells:{pour:1}}]},409)
  // Chacun recalcule le résultat ; une voix modifiée se voit.
  const final=await open('vote',{token:n.token,code:n.code}),casts=final.liste.map(x=>({sealed:x.texte,hash:x.empreinte}));assert.ok(final.liste.some(x=>x.empreinte===final.recu));const r=recount(final.scrutin,final.questions,casts);assert.equal(r.sound,true);assert.equal(r.seal,final.resultat.seal)
  assert.equal(recount(final.scrutin,final.questions,[{...casts[0],sealed:casts[0].sealed.replace('450','451')},casts[1]]).sound,false);assert.equal(recount(final.scrutin,final.questions,[casts[1]]).sound,false)
}))
test('Sauvegarde des votes : un scrutin clos revient, un scrutin ouvert est annulé, ancienne sauvegarde acceptée',async()=>{
  const {DatabaseSync}=await import('node:sqlite'),{landVote,attachVote,restoreVote}=await import('./land-vote.mjs'),db=new DatabaseSync(':memory:');landVote(db,{list:()=>[],batch(){}})
  const put=state=>db.prepare("INSERT INTO vote_ballots(meeting,title,place,base,opens,closes,state,questions,created,author) VALUES(1,'A','B',100,1,2,?,'[]','2026-01-01','D')").run(state);put('clos');put('ouvert')
  const data={};attachVote(db,data);assert.equal(data.votes.ballots.length,2);restoreVote(db,JSON.parse(JSON.stringify(data.votes)));assert.deepEqual(db.prepare('SELECT state FROM vote_ballots ORDER BY id').all().map(r=>r.state),['clos','annulé'])
  restoreVote(db,undefined);assert.equal(db.prepare('SELECT count(*) AS n FROM vote_ballots').get().n,0)
})
