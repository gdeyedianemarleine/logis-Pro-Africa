import test from 'node:test'
import assert from 'node:assert/strict'
import {criteria} from './scripts/check-criteria.mjs'

test('Matrice de recette · chaque module a vingt références avec des liens vérifiables',()=>{
  for(let i=0;i<25;i++){
    const records=criteria.filter(c=>Math.ceil(Number(c.id.slice(2))/20)===i+1)
    assert.equal(records.length,20)
    assert.ok(records.every(c=>c.title.trim()&&c.acceptance.trim()&&c.refs.length))
  }
})
