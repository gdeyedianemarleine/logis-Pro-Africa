// Classification française embarquée. Aucun enregistrement de la voix ou de l’historique.
// Adaptation synchrone du classifieur multinomial bayes 1.0.0, lib/naive_bayes.js.
// https://github.com/ttezel/bayes — comptages Map, classement et seuil de rejet.
/*
(The MIT License)

Copyright (c) by Tolga Tezel <tolgatezel11@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/
;(()=>{
  const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
  const ignored=new Set('a au aux le la les de des du ma mon mes en pour moi je veux voudrais affiche afficher ouvre ouvrir voir montre montrer consulte consulter page menu onglet dans aller vers s il te plait'.split(' '))
  const tokenize=text=>fold(text).split(' ').filter(t=>t.length>1&&!ignored.has(t))
  function train(corpus){
    const vocabulary=new Set(),categories=[]
    let totalDocuments=0
    for(const [key,lines] of Object.entries(corpus)){
      const counts=new Map()
      let size=0
      for(const text of lines)for(const token of tokenize(text)){
        vocabulary.add(token)
        counts.set(token,(counts.get(token)||0)+1)
        size++
      }
      categories.push({key,counts,size,documents:lines.length})
      totalDocuments+=lines.length
    }
    return text=>{
      const words=tokenize(text).filter(t=>vocabulary.has(t))
      if(!words.length)return null
      const ranked=categories.map(({key,counts,size,documents})=>{
        let score=Math.log(documents/totalDocuments)
        for(const word of words)score+=Math.log(((counts.get(word)||0)+1)/(size+vocabulary.size))
        return {key,score}
      }).sort((a,b)=>b.score-a.score)
      return ranked[0].score-ranked[1].score>=Math.log(1.5)?ranked[0].key:null
    }
  }
  // Corpus fourni avec l’application, sans données de l’agence.
  const destination=train({
    dashboard:['accueil','tableau de bord','vue générale'],
    contacts:['clients locataires','liste des contacts','client locataire contact'],
    proprietaires:['propriétaires','propriétaire','bailleurs bailleur'],
    properties:['biens immobiliers','immeubles appartements','logements maisons biens'],
    leases:['baux','contrat de bail','contrats location'],
    mandates:['mandats','mandat','mandats de gestion'],
    payments:['paiements','reçus quittances','historique des paiements reçu quittance'],
    dues:['suivi des loyers','échéances loyers','loyer échéancier'],
    recovery:['impayés','retards de paiement','recouvrement arriérés'],
    visits:['visites','agenda visite','rendez vous'],
    maintenance:['maintenance','tickets incidents','réparations dépannage'],
    lots:['lots','parcelles','terrain lot'],
    developments:['lotissements','lotissement','programmes fonciers'],
    crm:['prospects','prospection','crm'],
    reports:['documents','rapports','rapport'],
    scanner:['scanner','numérisation','ocr'],
    accounting:['comptabilité','balance','journal comptable'],
    conformite:['conformité','tâches','obligations rappels'],
    inspections:['états des lieux','état des lieux','inspections'],
    help:['aide','assistance','guide']
  })
  const blocked=/\b(?:encaisse\w*|paie|payer|regle\w*|vire\w*|valide\w*|approuv\w*|confirm\w*|signer?|supprim\w*|effac\w*|annul\w*|clotur\w*|rembours\w*|vend\w*|reserve\w*|transfer\w*|export\w*|imprim\w*|envoi\w*|envoyer|archiv\w*|modifi\w*|mot de passe|code secret)\b/
  const clean=s=>s.trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'')
  function schedule(text,now){
    const s=fold(text)
    const days=/\bapres demain\b/.test(s)?2:/\bdemain\b/.test(s)?1:/\baujourd hui\b/.test(s)?0:null
    const date=days===null?'':new Date(Date.parse(now)+days*86400000).toISOString().slice(0,10)
    const time=text.match(/\b([01]?\d|2[0-3])\s*(?:h(?:eures?)?(?:\s*([0-5]\d))?|:\s*([0-5]\d))\b(?!\s*\d)/i)
    return {date,time:time?time[1].padStart(2,'0')+':'+(time[2]||time[3]||'00'):''}
  }
  function interpret(raw,now=new Date().toISOString().slice(0,10)){
    const text=clean(raw),normalized=fold(text)
    if(!normalized||text.length>240)return {kind:'unknown'}
    if(/^(comment|aide|explique|assistance|guide)\b/.test(normalized))return {kind:'help'}
    if(blocked.test(normalized))return {kind:'blocked'}
    const query=text.replace(/^(?:recherche[r]?|cherche[r]?|trouve[r]?|retrouve[r]?)\s+([:–-]\s*)?/i,'')
    if(query!==text&&query)return {kind:'search',query}
    const task=text.match(/^(?:(?:ajoute[r]?|crée[r]?|prépare[r]?|cree[r]?|prepare[r]?|planifie[r]?)\s+(?:un[e]?\s+)?)?(?:t[aâ]che|rappel|rappelle[- ]moi(?: de)?)\s*[:–-]?\s+(.+)/i)
    if(task){
      const title=task[1].replace(/\b(?:apr[èe]s[- ])?demain\b|aujourd['’ ]hui/gi,'').trim()
      if(!title||title.length>180)return {kind:'unknown'}
      return {kind:'task',title,...schedule(text,now)}
    }
    if(/^(planifie\w*|programme\w*|organise\w*|prepare\w*|cree\w*|ajoute\w*)\b.*\b(visite|rendez vous)\b/.test(normalized))
      return {kind:'visit',...schedule(text,now)}
    if(/\b(ajoute\w*|cree\w*|enregistre\w*|non|pas|sans)\b/.test(normalized))return {kind:'unknown'}
    const key=destination(text)
    return !key?{kind:'unknown'}:key==='help'?{kind:'help'}:{kind:'route',key}
  }
  globalThis.logisVoiceIntent=interpret

  const visible=key=>Object.hasOwn(nav,key)&&allows(key)&&!hiddenRental(key)&&!deniedForAccount(key)
  function permitted(command){
    if(!sessionUser||!state||onPlatform())return false
    switch(command.kind){
      case 'task':return visible('conformite')&&canWrite('conformite')&&Array.isArray(state.conformite)
      case 'visit':return visible('visits')&&visible('contacts')&&visible('properties')&&canWrite('visits')
      case 'route':return visible(command.key)
      default:return ['help','search'].includes(command.kind)
    }
  }
  let dispose
  globalThis.openVoice=()=>{
    if(!sessionUser||!state||onPlatform())return
    dispose?.()
    const user=sessionUser
    const native=window.Capacitor?.Plugins?.LogisVoice
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
    const examples=['Ouvre les clients','Cherche Cocody','Comment préparer un bail ?']
    if(permitted({kind:'visit'}))examples.push('Planifie une visite demain à 10 h')
    if(permitted({kind:'task'}))examples.push('Rappelle-moi de vérifier les mandats demain')
    const box=modal('Commandes vocales',`
      <section class="voice">
        <p>Dictez ou écrivez une demande. Vérifiez la proposition avant de continuer.</p>
        <form class="voice-input">
          <label for="voiceText">Votre demande</label>
          <input id="voiceText" maxlength="240" autocomplete="off" placeholder="Ouvre les clients">
          <div class="voice-actions">
            <button type="button" class="btn" id="voiceMic">Dicter</button>
            <button type="submit" class="btn primary">Comprendre</button>
          </div>
        </form>
        <div id="voiceResult" role="status" aria-live="polite"></div>
        <div class="voice-examples">${examples.map(s=>'<button type="button" class="btn">'+esc(s)+'</button>').join('')}</div>
        <div class="voice-privacy">
          <strong>Confidentialité</strong>
          <p>La commande est analysée sur cet appareil. Le micro démarre uniquement avec « Dicter ». Évitez les données personnelles et les secrets.</p>
          <label><input id="voiceNetwork" type="checkbox"> J’autorise aussi la transcription en ligne. Le service vocal du navigateur ou du téléphone peut recevoir ma voix.</label>
          <small>Aucun encaissement, transfert ou engagement par commande vocale.</small>
        </div>
      </section>`,540)
    const root=box.querySelector('.voice'),dialog=el('dialog')
    const input=el('voiceText'),output=el('voiceResult'),mic=el('voiceMic'),network=el('voiceNetwork')
    let running=null,closed=false
    const active=()=>!closed&&dialog.open&&root.isConnected&&sessionUser===user&&state&&!onPlatform()
    const message=text=>{output.textContent=text}
    function stop(){
      const current=running
      running=null
      mic.textContent='Dicter'
      mic.setAttribute('aria-pressed','false')
      network.disabled=false
      if(current){
        clearTimeout(current.timer)
        try{Promise.resolve(current.cancel?.()).catch(()=>{})}catch{}
      }
    }
    const hide=()=>{if(document.hidden&&running){stop();message('Écoute interrompue.')}}
    const observe=new MutationObserver(()=>{if(!root.isConnected||!dialog.open)cleanup()})
    function cleanup(){
      if(closed)return
      closed=true
      stop()
      input.value=''
      network.checked=false
      output.replaceChildren()
      observe.disconnect()
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('pagehide',cleanup)
      if(dispose===cleanup)dispose=null
    }
    dispose=cleanup
    observe.observe(dialog,{attributes:true,attributeFilter:['open'],childList:true,subtree:true})
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('pagehide',cleanup)
    const denied='Action indisponible pour ce compte ou cette activité.'
    function button(label,fn){
      const b=document.createElement('button')
      b.type='button'
      b.className='btn primary'
      b.textContent=label
      b.onclick=fn
      output.append(b)
    }
    function propose(){
      stop()
      if(!active())return
      const raw=input.value,command=interpret(raw,today())
      const {kind,key}=command
      if(kind==='blocked')return message('Action sensible refusée. Utilisez l’écran métier et ses contrôles habituels.')
      if(kind==='unknown')return message('Demande imprécise. Essayez un exemple ci-dessous.')
      if(!permitted(command))return message(denied)
      function confirm(action){
        return ()=>{
          if(!active()||raw!==input.value||!permitted(command))return message(denied)
          cleanup()
          action()
        }
      }
      if(kind==='search'){
        const query=fold(command.query)
        message('')
        for(const resource of ['contacts','properties','developments','lots']){
          if(!visible(resource))continue
          for(const row of state[resource]||[]){
            const label=resource==='lots'?'Lot '+row.number+(row.blockCode?' · '+row.blockCode:''):row.name
            const searchable=[label,row.city,row.phone,row.reference].filter(Boolean).join(' ')
            if(!query||!fold(searchable).includes(query))continue
            button(nav[resource][0]+' · '+label,confirm(()=>{
              if(visible(resource))showRecord(resource,row.id)
            }))
            if(output.childElementCount>=8)return
          }
        }
        if(!output.childElementCount)message('Aucun résultat accessible. Essayez un nom ou une commune.')
        return
      }
      if(kind==='help'){
        message('Le centre d’aide explique les principales opérations.')
        button('Consulter l’aide',confirm(()=>help()))
      }else if(kind==='route'){
        message('Page proposée')
        button('Ouvrir · '+nav[key][0],confirm(()=>go(key)))
      }else{
        if(kind==='visit'&&(!state.contacts?.length||!state.properties?.length))return message('Créez un bien et un contact avant la visite.')
        const when=command.date?fmtDate(command.date):'Date à préciser'
        message((kind==='task'?command.title:'Visite')+' · '+when+(kind==='visit'&&command.time?' · '+command.time:'')+'. Vérifiez et enregistrez le formulaire pour confirmer.')
        button(kind==='task'?'Préparer la tâche de conformité':'Préparer la visite',confirm(()=>{
          if(kind==='task')prepareInternalTask({title:command.title,due:command.date})
          else editVisit(null,null,command)
        }))
      }
    }
    input.oninput=()=>{stop();message('')}
    root.querySelector('form').onsubmit=e=>{e.preventDefault();propose()}
    for(const b of root.querySelectorAll('.voice-examples button'))b.onclick=()=>{input.value=b.textContent;propose()}
    if(!native?.listen&&!Speech){
      mic.disabled=true
      network.closest('label').hidden=true
      message('Dictée indisponible sur cet appareil. La saisie au clavier reste disponible.')
    }
    mic.onclick=async()=>{
      if(running){stop();return message('Dictée annulée.')}
      if(!active())return
      const job=running={}
      const online=network.checked
      network.disabled=true
      mic.textContent='Annuler la dictée'
      mic.setAttribute('aria-pressed','true')
      message('Écoute en cours…')
      const valid=()=>active()&&running===job
      const fail=code=>{
        if(!valid())return
        stop()
        if(['not-allowed','service-not-allowed','PERMISSION_DENIED'].includes(code))message('Micro refusé. Vérifiez les autorisations ou utilisez le clavier.')
        else if(!online&&['OFFLINE_UNAVAILABLE','language-not-supported','network'].includes(code))message('Dictée locale indisponible. Utilisez le clavier ou autorisez la transcription en ligne.')
        else message('Dictée interrompue ou inaudible. Réessayez ou utilisez le clavier.')
      }
      const accept=text=>{
        if(!valid())return
        if(!text?.trim()||text.length>240)return fail()
        input.value=text.trim()
        if(native?.listen)job.cancel=null
        propose()
      }
      job.timer=setTimeout(()=>fail(),30000)
      try{
        if(native?.listen){
          job.cancel=()=>native.cancel?.()
          const result=await native.listen({allowNetwork:online})
          accept(result.text)
        }else{
          const recognizer=new Speech()
          if(!online&&!('processLocally' in recognizer))return fail('OFFLINE_UNAVAILABLE')
          if('processLocally' in recognizer)recognizer.processLocally=!online
          if(!online&&recognizer.processLocally!==true)return fail('OFFLINE_UNAVAILABLE')
          recognizer.lang='fr-FR'
          recognizer.continuous=false
          recognizer.interimResults=false
          recognizer.onresult=e=>accept(e.results[0]?.[0]?.transcript)
          recognizer.onerror=e=>fail(e.error)
          recognizer.onend=()=>fail()
          job.cancel=()=>recognizer.abort()
          recognizer.start()
        }
      }catch(e){fail(e.code)}
    }
    if(matchMedia('(pointer:fine)').matches)input.focus()
  }
})()
