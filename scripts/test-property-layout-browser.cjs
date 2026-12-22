const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
async function main(){
  const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const page=await browser.newPage({viewport:{width:320,height:760}})
    page.setDefaultTimeout(7000)
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(url)
    await demoLogin(page)
    await page.waitForSelector('.dash-qa-primary')
    await page.evaluate(()=>editRecord('properties',1))
    const field=k=>page.locator('.g-form [name='+k+']')
    await field('type').selectOption('Studio')
    for(const key of ['rooms','kitchens','bathrooms']){
      assert.equal(await field(key).inputValue(),'1')
      assert.equal(await field(key).isEditable(),false)
    }
    assert.equal(await field('garages').isVisible(),true)
    await field('terraces').fill('2')
    assert.equal(await field('terraces').evaluate(el=>el.validity.rangeOverflow),true)
    await field('terraces').fill('1')
    await field('type').selectOption('Maison')
    for(let n=2;n<=5;n++){
      await page.click('[data-rooms="'+n+'"]')
      assert.equal(await field('bedrooms').inputValue(),String(n-1))
      assert.equal(await field('rooms').inputValue(),String(n))
      assert.match(await page.innerText('[data-room-summary]'),new RegExp(n+' pièces'))
    }
    await field('type').selectOption('Villa triplex')
    await field('salons').fill('2')
    assert.equal(await field('rooms').inputValue(),'6')
    for(const key of ['frontYards','backYards','gardens','pools','garages','toilets'])await field(key).fill('1')
    assert.ok(await page.evaluate(()=>document.querySelector('#dialog').scrollWidth<=document.querySelector('#dialog').clientWidth+1))
    await page.click('.g-form [type=submit]')
    await page.waitForFunction(()=>state.properties.find(p=>p.id===1)?.pools===1)
    await page.evaluate(()=>editRecord('properties',1))
    assert.equal(await field('type').inputValue(),'Villa triplex')
    assert.equal(await field('rooms').inputValue(),'6')
    assert.equal(await field('garages').inputValue(),'1')
    assert.deepEqual(errors,[])
    console.log('OK typologie et persistance à 320 px')
  }finally{await browser?.close();server.kill()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
