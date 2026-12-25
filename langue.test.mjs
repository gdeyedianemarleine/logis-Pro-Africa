// Pages externes en anglais : dictionnaire, phrases composées et textes laissés tels quels.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import './public/langue.js'
const {en}=langue
test('phrases composées traduites, montants et noms propres intacts',()=>{
  for(const [fr,out] of [['Payer 5 000 FCFA','Pay 5 000 FCFA'],['Octobre 2026','October 2026'],['Octobre 2026 · 45 000 FCFA','October 2026 · 45 000 FCFA'],['De octobre 2026 à novembre 2026 · 90 000 FCFA','From October 2026 to November 2026 · 90 000 FCFA'],['12 mars 2026 à 10:30','12 March 2026 at 10:30'],['Vous ne recevrez plus les annonces et messages du cabinet.','You will no longer receive announcements and messages from the firm.'],['  Fermer\n','  Close\n'],['3 votants sur 5, soit 1 200 tantièmes.','3 of 5 voters, i.e. 1 200 shares.'],['Awa Koné','Awa Koné'],['<b>x</b>','<b>x</b>'],['','']])assert.equal(en(fr),out)
})
test('les textes fixes des pages en mode automatique ont une traduction',()=>{
  for(const page of ['demarches','verifier','desinscription','paiement','avis','vote','espace-locatif','releve']){
    const html=readFileSync(new URL('./public/'+page+'.html',import.meta.url),'utf8');assert.ok(html.indexOf('/langue.js" data-auto')<html.indexOf('/'+page+'.js'),page)
    for(const [,t] of html.replace(/<style>[\s\S]*?<\/style>/g,'').matchAll(/>([^<>]*\p{L}[^<>]*)</gu))if(!/LOGIS PRO AFRICA/.test(t))assert.notEqual(en(t),t,page+' : '+t)
  }
})
test('identité · couleur proche toujours lisible',async()=>{
  await import('./public/portal-look.js')
  for(const c of ['#ffffff','#ffee00','#e0a030','#065f46','#ff0000'])assert.ok(portalLook.readable(portalLook.nearest(c)),c);assert.equal(portalLook.nearest('#065f46'),'#065f46');assert.equal(portalLook.contrast('#000000').toFixed(1),'21.0');assert.equal(portalLook.readable('red'),false)
})
