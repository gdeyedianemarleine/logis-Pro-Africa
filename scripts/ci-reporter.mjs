// Conserver le rapport Node et identifier le test fautif sur la révision GitHub.
import {basename} from 'node:path'
export default async function* report(events){
  for await(const event of events){
    if(process.env.GITHUB_ACTIONS==='true'&&event.type==='test:fail'){
      const {file,line,name,details}=event.data
      const cause=details?.error?.cause
      const source=String(cause?.stack||'').split('\n').find(l=>l.includes('.test.mjs:'))
      const location=source?.match(/([\w.-]+\.test\.mjs:\d+:\d+)/)?.[1]||''
      const message=[name,cause?.code,location].filter(Boolean).join(' · ').replaceAll('%','%25').replaceAll('\r','%0D').replaceAll('\n','%0A')
      yield '::error file='+basename(file||'package.json')+',line='+(line||1)+'::'+message+'\n'
    }
  }
}
