// Une carte par destinataire et par finalité. Les préférences sont relues dans
// l’état courant, jamais déduites d’un numéro renseigné ou d’une notice acceptée.
;(()=>{
  const direct=new Set(['clientProfile','clientCompany','clientCorrection','clientCommunication','ownerPortfolio',
    'ownerStatement','ownerOriginals','buyerSearch','buyerBudget','buyerLoan','buyerComparison','tenantEvidence','tenantIncome','salesSelection'])
  const property=new Set(['unitAddress','unitAnnex','unitEquipment','unitSupply','unitSiteVisit','unitVacancy','chargeClosure'])
  const valid=row=>row?.stage==='approved'&&row.approvedBy&&row.approvedBy!==row.preparedBy
  const text=value=>String(value??'').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g,' ').trim().replace(/[\\;,]/g,'\\$&')
  function fold(line){
    // 75 octets, espace de continuation compris, sans couper un caractère UTF-8.
    let bytes=0,out=''
    for(const ch of line){
      const cp=ch.codePointAt(0),size=cp<128?1:cp<2048?2:cp<65536?3:4
      if(bytes+size>75){out+='\r\n ';bytes=1}
      out+=ch
      bytes+=size
    }
    return out
  }
  function phone(value){
    let tel=String(value||'').trim().replace(/[ ().-]/g,'')
    if(/^\d{10}$/.test(tel))tel='+225'+tel
    else if(/^225\d{10}$/.test(tel))tel='+'+tel
    else tel=tel.replace(/^00/,'+')
    return (tel.startsWith('+225')?/^\+225\d{10}$/:/^\+[1-9]\d{6,14}$/).test(tel)?tel:null
  }
  function target(file,s){
    if(s.contacts.includes(file))return {id:file.id}
    if(s.visits?.includes(file)){
      if(!['Planifiée','Effectuée'].includes(file.status))return
      return {id:file.clientId,purpose:file.type==='Visite commerciale'?'commercial':'notices'}
    }
    if(s.properties?.includes(file))return file.mergedInto?null:{id:file.ownerId,purpose:'notices'}
    const row=s.caseFiles.find(c=>c.id===file.id&&c.caseType===file.caseType&&c.linkedId===file.linkedId)
    if(!valid(row)||!row.details)return
    const {caseType:type,linkedId:id,details:d}=row
    if(type==='clientMainContact'){
      if(!['Avis contractuels','Prospection'].includes(d.purpose))return
      return {id:d.recipient,purpose:d.purpose==='Prospection'?'commercial':'notices',channel:d.channel}
    }
    if(type==='clientCommunication')return {id,channel:d.channel,purpose:d.notices==='Oui'?'notices':'commercial'}
    if(type==='buyerParcel'||type==='buyerSignatures')return d.decision==='Refusée'?null:{id:d.buyer,purpose:'commercial'}
    if(type==='tenantDraft'||type==='tenantApplication'){
      const app=type==='tenantDraft'?s.caseFiles.find(c=>c.id===d.application&&c.caseType==='tenantApplication'&&c.linkedId===id):row
      if(!valid(app)||!['En étude','Admise'].includes(app.details?.decision)||
        s.caseFiles.some(c=>c.caseType==='tenantWithdrawal'&&c.linkedId===id&&c.details?.file===app.id))return
      return {id:app.details.candidate,purpose:'notices'}
    }
    if(property.has(type))return {id:s.properties?.find(p=>p.id===id&&!p.mergedInto)?.ownerId,purpose:'notices'}
    if(type==='leaseNotice')return {id:s.leases?.find(l=>l.id===id)?.tenantId,purpose:'notices'}
    if(!direct.has(type)||d.paused==='Oui')return
    if(type==='clientProfile')return {id,purpose:d.purpose==='Visite d’achat'?'commercial':'notices'}
    if(type.startsWith('buyer')||type==='salesSelection')return {id,purpose:'commercial'}
    return {id,purpose:type.startsWith('client')?null:'notices'}
  }
  function make(file,s){
    if(!file||!Array.isArray(s?.contacts)||!Array.isArray(s.caseFiles))return null
    if(typeof window!=='undefined'&&(typeof canExport!=='function'||!canExport()||typeof sessionUser==='undefined'||
      !['manager','superadmin'].includes(sessionUser?.role)||sessionUser.restrictions?.some(x=>x!=='readOnly')))return null
    const dest=target(file,s)
    if(!Number.isSafeInteger(dest?.id)||dest.id<1)return null
    const c=s.contacts.find(x=>x.id===dest.id)
    if(!c||c.anonymizedAt||c.mergedInto||c.archivedAt||!text(c.name))return null
    const purpose=dest.purpose||(c.role==='Prospect'?'commercial':'notices')
    if(purpose==='commercial'&&s.caseFiles.some(x=>x.caseType==='buyerSearch'&&x.linkedId===c.id&&x.stage!=='archived'&&x.details?.paused==='Oui'))return null
    const date=typeof today==='function'?today():new Date().toISOString().slice(0,10)
    function allowed(channel){
      if(dest.channel&&dest.channel!==channel)return false
      const prefs=s.caseFiles.filter(x=>x.caseType==='clientCommunication'&&x.linkedId===c.id&&x.stage!=='archived'&&x.details?.channel===channel)
      return prefs.length>0&&prefs.every(p=>{
        const d=p.details
        return valid(p)&&d[purpose]==='Oui'&&typeof d.source==='string'&&d.source.trim()&&
          /^\d{4}-\d\d-\d\d$/.test(d.effective)&&Number.isFinite(Date.parse(d.effective))&&
          new Date(d.effective).toISOString().slice(0,10)===d.effective&&d.effective<=date
      })
    }
    const tel=allowed('Téléphone')&&phone(c.phone)
    const mail=allowed('Courriel')&&String(c.email||'').trim()
    const fields=[]
    if(tel)fields.push('TEL;TYPE=VOICE:'+tel)
    if(mail&&/^[^\s@,;:<>\\\x00-\x1f]+@[^\s@,;:<>\\\x00-\x1f]+\.[^\s@,;:<>\\\x00-\x1f]+$/.test(mail))fields.push('EMAIL;TYPE=INTERNET:'+text(mail))
    if(!fields.length)return null
    return ['BEGIN:VCARD','VERSION:3.0','FN:'+text(c.name),'N:'+text(c.name)+';;;;',...fields,
      'NOTE:Usage interne · '+(purpose==='commercial'?'Prospection':'Avis contractuels'),'END:VCARD',''].map(fold).join('\r\n')
  }
  globalThis.logisPeopleDeliverable={make}
})()
