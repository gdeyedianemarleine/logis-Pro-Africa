// EX_PROJECT_UI=1 node scripts/direct-people.cjs
const assert=require('node:assert/strict')
module.exports=async function(page,base,project,lots,before,a,school){
  page.setDefaultTimeout(45000)
  await page.goto(base+'/#dashboard')
  async function open(code){
    await page.fill('[data-land-hub] input','EX'+code)
    await page.click('[data-land-code=EX'+code+']')
    await page.click('#modalBody [data-target="'+project.id+'"]')
  }
  for(const code of [224,226,232]){
    await open(code)
    const scenario=key=>page.locator('[data-scenario='+key+']')
    for(const [k,size] of [['A',500],['B',250]]){
      for(const [field,value] of Object.entries({area:size,price:15000,road:1000,facilities:500,green:500,assigned:3})){
        await scenario(k).locator('[name='+field+']').fill(String(value))
      }
    }
    const read=async k=>(await scenario(k).locator('[data-result]').innerText()).replace(/\s/g,'')
    const first=await read('A')
    assert.match(first,/8lots·4000m²vendables/)
    assert.match(await read('B'),/16lots·4000m²vendables/)
    assert.match(first,/60000000/)
    assert.match(first,/Écart·[-−]7500000.*Écart·\+7500000/)
    await page.keyboard.press('Escape')
    assert.deepEqual(await lots(),before)
    console.log('EX'+code+' OK Deux scénarios, 4 000 m² vendables, écarts de ±7 500 000 FCFA et stock inchangé.')
  }
  await open(280)
  const works=(await page.innerText('#modalBody article')).replace(/\s/g,'')
  assert.match(works,/Mesuré.*Validé.*40.*38.*Déjàpayé.*PV280.*250000/)
  await page.keyboard.press('Escape')
  console.log('EX280 OK Rapport affiché sur les visas du programme, 40 mesurés, 38 validés et 250 000 payés.')
  await open(227)
  assert.equal(await page.inputValue('#content [data-project]'),String(project.id))
  const has=async lot=>(await page.locator('.g-grid tr[data-id="'+lot.id+'"]').count())===1
  assert.ok(await has(school))
  await page.selectOption('#content [data-stock]','yes')
  assert.ok(await has(a))
  assert.equal(await has(school),false)
  console.log('EX227 OK École visible en stock complet, exclue des vendables.')
}
