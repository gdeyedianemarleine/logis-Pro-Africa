import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'
import './public/lot-import.js'
const script=readFileSync(new URL('./public/backup.js',import.meta.url),'utf8')
function reader(logisLotImport){
 const window={}
 runInNewContext(script,{window,logisLotImport})
 return window.readAgencyList
}
test('EX483 agence · CSV inchangé et XLSX tronqué ou surdimensionné refusé',async()=>{
 const read=reader(globalThis.logisLotImport)
 const list=await read(new File(['nom;tel;identite\nAya;0701000000;0012'],'contacts.csv'),'contacts')
 assert.equal(list.rows[0].identity,'0012')
 await assert.rejects(read(new File(['abc'],'a.xlsx'),'contacts'),/invalide/)
 await assert.rejects(read(new File([new Uint8Array(2097153)],'a.xlsx'),'contacts'),/2 Mo/)
})
test('EX483 agence · ligne source et références texte, refus des colonnes ambiguës',async()=>{
 const header=['nom','profil','téléphone','identité']
 const read=reader({read:async()=>[{line:1,cells:header},{line:7,cells:['Aya','Locataire','0701000000','0012']}]})
 const file={name:'agence.XLSX'}
 const [row]=(await read(file,'contacts')).rows
 assert.equal(row._line,7)
 assert.equal(row.phone,'0701000000')
 assert.equal(row.identity,'0012')
 header.push('identity')
 await assert.rejects(read(file,'contacts'),/double/)
})
