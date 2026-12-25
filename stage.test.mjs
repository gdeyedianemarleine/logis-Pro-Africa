// Préproduction : reconnue, signalée et sans argent réel.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {stage} from './stage.mjs'
import {paystackKey,paystackMode} from './paystack.mjs'
import {open} from './fixtures/agence-essai.mjs'

test('une valeur inconnue est refusée',()=>{assert.equal(stage({}),'');assert.equal(stage({APP_STAGE:' Preproduction '}),'preproduction');assert.throws(()=>stage({APP_STAGE:'preprod'}),/APP_STAGE accepte/)})
test('la préproduction s’annonce et n’accepte pas de clé de paiement réelle',async t=>{
  const {boss}=await open(t),before=process.env.NODE_ENV;assert.equal((await boss('auth/me')).data.stage,undefined)
  process.env.APP_STAGE='preproduction';process.env.NODE_ENV='production'
  try{assert.equal((await boss('auth/me')).data.stage,'preproduction');assert.equal((await boss('health')).data.mode,'preproduction');assert.equal(paystackMode(),'test');assert.equal(paystackKey('sk_live_abcdefghij'),false)
    process.env.APP_STAGE='production';assert.equal(paystackMode(),'live')
  }finally{delete process.env.APP_STAGE;before===undefined?delete process.env.NODE_ENV:process.env.NODE_ENV=before}
})
