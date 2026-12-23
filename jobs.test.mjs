import assert from 'node:assert/strict'
import test from 'node:test'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {createJobs} from './jobs.mjs'

test('file · unicité, reprise espacée, abandon visible et relance',async t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());let clock=1e12;const q=createJobs(db,{now:()=>clock});assert.equal(q.add('a',1),true);assert.equal(q.add('a',1),false)
  let calls=0;const bad={a:async()=>{calls++;throw Error('panne')}};await q.run(bad);await q.run(bad);assert.equal(calls,1);clock+=59000;await q.run(bad);assert.equal(calls,1);clock+=2000;await q.run(bad);assert.equal(calls,2)
  for(let i=0;i<20;i++){clock+=7*3600000;await q.run(bad)}
  assert.equal(calls,8);assert.deepEqual(q.counts(),{abandon:1});assert.equal(q.list()[0].note,'panne');assert.equal(q.retry(q.list()[0].id),true);await q.run({a:async()=>{}});assert.deepEqual(q.counts(),{})
  q.add('autre',1);assert.equal(await q.run({a:async()=>{}}),0)
})
test('file · deux processus sur un même fichier, bail expiré après un arrêt',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'file-')),one=new DatabaseSync(join(dir,'a')),two=new DatabaseSync(join(dir,'a'));t.after(()=>{one.close();two.close();rmSync(dir,{recursive:true})})
  let clock=1e12;const a=createJobs(one,{now:()=>clock}),b=createJobs(two,{now:()=>clock});for(let i=0;i<20;i++)a.add('t',i)
  const seen=[],h={t:async ref=>{seen.push(ref);await new Promise(r=>setTimeout(r,2))}};await Promise.all([a.run(h,20),b.run(h,20)]);assert.deepEqual([seen.length,new Set(seen).size],[20,20])
  a.add('t','lent');let release;const first=a.run({t:()=>new Promise(r=>{release=()=>r({later:1})})},1);assert.equal(await b.run(h),0);clock+=121000;assert.equal(await b.run(h),1);b.add('t','lent');release();await first
  // L’exécutant dépassé ne modifie pas le travail repris.
  assert.equal(b.list().find(j=>j.ref==='lent').note,null)
})
