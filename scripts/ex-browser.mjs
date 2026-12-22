import demoLogin from './demo-login.cjs'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')

// Deux sessions de démonstration distinctes. La base est clonée entre les scénarios.
export async function openBrowsers(url){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
  const errors=[]
  async function connect(selector,width){
    const p=await browser.newPage({viewport:{width,height:850},serviceWorkers:'block'})
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(45000)
    await p.emulateMedia({reducedMotion:'reduce'})
    await p.goto(url+'/#dashboard')
    await p.addStyleTag({content:'*{transition:none!important;animation:none!important;backdrop-filter:none!important;box-shadow:none!important;filter:none!important}dialog::backdrop{backdrop-filter:none!important}'})
    await (selector==='#demoAgency'?demoLogin(p):p.click(selector))
    await p.waitForSelector('[data-activities] [data-all]')
    // La base est fermée et remplacée entre deux scénarios, sans flux inter-scénarios.
    await p.evaluate(()=>sessionStream?.close())
    return p
  }
  try{
    const author=await connect('#demoButton',1366)
    const reviewer=await connect('#demoAgency',360)
    async function open(p,code,id){
      await p.evaluate(async({code,id})=>{
        state=await api('state?photos=0')
        closeModal()
        logisActivities.mount()
        const q=document.querySelector('[data-activities] input')
        q.value=code
        q.form.requestSubmit()
        document.querySelector('[data-ex="'+code+'"]').click()
        if(id){
          const cases=Array.from(document.querySelectorAll('.act-context button')).find(b=>b.textContent.includes('Dossiers associés'))
          if(!cases)throw Error('Dossiers associés introuvables')
          cases.click()
          document.querySelector('[data-case="'+id+'"]').click()
        }
      },{code,id})
    }
    async function submit(p,stage){
      const response=p.waitForResponse(r=>/\/api\/caseFiles(\/\d+)?$/.test(r.url())&&['POST','PUT','PATCH'].includes(r.request().method()),{timeout:15000})
      response.catch(()=>{})
      await p.evaluate(stage=>{
        const form=document.querySelector('#dialog[open] .case-form')
        const button=form.querySelector('button[value="'+stage+'"]')
        if(!button||button.disabled)throw Error('Action indisponible '+stage)
        if(!form.checkValidity())throw Error('Saisie invalide '+form.querySelector(':invalid')?.name)
        button.click()
      },stage)
      const r=await response
      const body=await r.json()
      if(!r.ok())throw Error(body.error)
      await p.waitForFunction(()=>!writing&&!document.querySelector('#dialog[open] .case-form'),null,{timeout:15000,polling:35})
      assert.deepEqual(errors.splice(0),[])
      return body
    }
    return {
      async operation(login,path,method,body,key){
        const page=login==='admin'?author:reviewer
        return page.evaluate(async({path,method,body,key})=>{
          const res=await fetch('/api/'+path,{method,body,headers:{
            'Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{})
          }})
          return {ok:res.ok,status:res.status,data:await res.json()}
        },{path,method,body,key})
      },
      async verifyCalculations(row){
        const rendered=await reviewer.evaluate(async id=>{
          closeModal()
          state=await api('state?photos=0')
          openExistingCase(id)
          const dialog=document.querySelector('#dialog[open]')
          return Array.from(dialog.querySelectorAll('[data-derived] .case-stats div'),el=>
            [el.querySelector('small').textContent,el.querySelector('strong').textContent])
        },row.id)
        assert.deepEqual(rendered,row.derivedMetrics.map(k=>[k,String(row.metrics[k])]))
        assert.deepEqual(errors.splice(0),[])
      },
      async review(e,input){
        await open(author,e.id)
        if(e.caseType==='documentPacket'){
          await author.selectOption('.case-form [name=linkedId]',String(input.linkedId))
          await author.fill('.case-form [name=reference]',input.details.reference)
          await author.selectOption('.case-form [name=source]',input.details.source)
          const keys=[]
          for(const key of input.details.pages.split(' ')){
            await author.fill('.case-form [data-id]',key.slice(0,-1))
            await author.selectOption('.case-form [data-face]',key.slice(-1))
            await author.click('.case-form [data-add]')
            keys.push(key)
            await author.waitForFunction(value=>document.querySelector('.case-form [name=pages]').value===value,keys.join(' '))
          }
          assert.equal(await author.inputValue('.case-form [name=hashes]'),input.details.hashes)
        }
        await author.evaluate(input=>{
          const form=document.querySelector('.case-form')
          const put=(i,k,v)=>{
            const field=form.querySelectorAll('fieldset')[i].querySelector('[name="'+k+'"]')
            if(!field||v==null)return
            if(field.readOnly||field.disabled||field.closest('[style*="display: none"]')){
              if(field.value!==String(v))throw Error('Champ calculé divergent '+k)
              return
            }
            if(field.value===String(v))return
            field.value=String(v)
            if(field.value!==String(v))throw Error('Valeur non disponible pour '+k)
            field.dispatchEvent(new Event('input',{bubbles:true}))
            field.dispatchEvent(new Event('change',{bubbles:true}))
          }
          put(0,'linkedId',input.linkedId)
          for(const [k,v] of Object.entries(input.details))put(0,k,v)
          for(const k of ['evidence','nextDate','assignee','reviewSector','note'])put(1,k,input[k])
        },JSON.parse(JSON.stringify(input)))
        return submit(author,'review')
      },
      async approve(row){
        await open(reviewer,row.originEx,row.id)
        return submit(reviewer,'approved')
      },
      async approveInstant(row){
        await open(reviewer,row.originEx,row.id)
        return submit(reviewer,'instant')
      },
      async read(row){
        await open(author,row.originEx,row.id)
        if(row.application)assert.ok((await author.textContent('[data-app-result]')).includes(row.application.result.title))
        if(row.application?.automation){
          const book=row.application.automation
          assert.equal(await author.textContent('[data-book-title]'),book.register)
          assert.equal(await author.locator('[data-book-line]').count(),book.entries.length)
          assert.ok((await author.textContent('[data-book]')).includes(book.entries[0].label))
        }
        return author.evaluate(id=>{
          const form=document.querySelector('#dialog[open] .case-form')
          if(!form?.querySelector('fieldset[disabled]')||!form.querySelector('details'))throw Error('Historique ou verrou absent')
          return state.caseFiles.find(r=>r.id===id)
        },row.id)
      },
      async apply(row){
        await author.click('[data-app-preview]',{timeout:5000})
        await author.waitForSelector('[data-app-confirm]',{timeout:5000})
        const response=author.waitForResponse(r=>r.url().endsWith('/api/case-applications/'+row.id))
        response.catch(()=>{})
        author.once('dialog',d=>d.accept())
        await author.click('[data-app-confirm]')
        const res=await response
        const data=await res.json()
        assert.ok(res.ok(),data.error)
        await author.waitForSelector('[data-app-result]',{timeout:5000})
        assert.deepEqual(errors.splice(0),[])
        return data
      },
      async execute(row){
        const response=author.waitForResponse(r=>r.url().endsWith('/api/case-executions/'+row.id))
        response.catch(()=>{})
        author.once('dialog',dialog=>dialog.accept())
        await author.click('[data-execute]')
        const res=await response
        const data=await res.json()
        assert.ok(res.ok(),data.error)
        await author.waitForFunction(id=>state.caseFiles.find(r=>r.id===id)?.execution,row.id)
        return data
      },
      close:()=>browser.close()
    }
  }catch(e){await browser.close();throw e}
}
