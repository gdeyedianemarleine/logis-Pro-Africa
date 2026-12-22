import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

test('Portail locataire · un règlement partiel ouvre son justificatif sans être qualifié de quittance',()=>{
  const tab={dataset:{portalTab:'tenant'}}
  const buttons=[], opened=[]
  const root={
    querySelectorAll(selector){
      if(selector==='[data-portal-tab]')return [tab]
      if(selector==='[data-receipt-id]'){
        buttons.length=0
        for(const [,receiptId] of this.innerHTML.matchAll(/data-receipt-id="(\d+)"/g))
          buttons.push({dataset:{receiptId}})
        return buttons
      }
      return []
    }
  }
  const payment={id:41,leaseId:11,date:'2026-03-09',month:'2026-03',amount:40000,receipt:'R41',snapshot:{balance:60000}}
  const state={
    contacts:[{id:1,name:'Test',role:'Locataire'}],
    leases:[{id:11,tenantId:1,rent:100000,start:'2026-01-01',end:'2026-12-31'}],
    payments:[payment,{...payment,id:42,receipt:'R42',rejectedAt:'2026-03-10'},{...payment,id:43,leaseId:12,receipt:'R43'}]
  }
  const window={}
  runInNewContext(readFileSync(new URL('./public/logis-portals.js',import.meta.url),'utf8'),{
    state,window,el:id=>id==='content'?root:null,icon:()=>'',canWrite:()=>false,esc:String,
    fmtMonth:String,fmtDate:String,money:String,accord:(n,t)=>n+' '+t,today:()=>'2026-03-11',showReceipt:id=>opened.push(id)
  })
  window.renderPortals()
  tab.onclick()
  assert.match(root.innerHTML,/Partiel/)
  assert.match(root.innerHTML,/R41/)
  assert.match(root.innerHTML,/data-receipt-id="41">\s*Justificatif<\/button>/)
  assert.doesNotMatch(root.innerHTML,/quittance|R42|R43/i)
  assert.equal(buttons.length,1)
  buttons[0].onclick()
  assert.deepEqual(opened,[41])
  state.payments=[]
  window.renderPortals()
  assert.match(root.innerHTML,/Aucun justificatif enregistré/)
  assert.equal(buttons.length,0)
})
