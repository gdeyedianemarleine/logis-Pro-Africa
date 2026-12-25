// Export local d'un instantané de suivi. Aucun texte libre ne rejoint l'agenda.
;(()=>{
  'use strict'
  const validId=n=>Number.isSafeInteger(n)&&n>0
  function calendarDate(value){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000'))return null
    const day=new Date(value+'T00:00:00Z')
    if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==value)return null
    return value.replaceAll('-','')
  }
  function make(rows,agencyId){
    if(!Array.isArray(rows)||!validId(agencyId))return null
    const latest=new Map()
    for(const row of rows){
      if(!validId(row?.id)||row.agencyId!=null&&row.agencyId!==agencyId)continue
      const prior=latest.get(row.id)
      if(prior&&(prior.revision||0)>(row.revision||0))continue
      latest.set(row.id,row)
    }
    const events=[]
    for(const row of latest.values()){
      const app=row.application
      if(row.stage!=='approved'||!app?.result||app.closed)continue
      const day=calendarDate(app.result.due||row.nextDate)
      if(!day)continue
      const code=typeof row.originEx==='string'&&/^EX\d{3}$/.test(row.originEx)?' '+row.originEx:''
      events.push({id:row.id,day,code})
    }
    return write(events,'suivi-'+agencyId+'-',e=>'Suivi LOGIS'+e.code+' - dossier '+e.id)
  }
  // Échéances des procédures d’un bail · ni nom, ni objet du litige.
  function deadlines(rows,agencyId){
    if(!Array.isArray(rows)||!validId(agencyId))return null
    return write(rows.map(r=>({id:r.id,file:r.file,day:calendarDate(r.date)})).filter(e=>validId(e.id)&&validId(e.file)&&e.day),'procedure-'+agencyId+'-',e=>'Echeance LOGIS - dossier '+e.file)
  }
  function write(events,prefix,label){
    if(!events.length)return null
    events.sort((a,b)=>a.day.localeCompare(b.day)||a.id-b.id)
    const stamp=new Date().toISOString().slice(0,19).replace(/[-:]/g,'')+'Z'
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//LOGIS PRO AFRICA//Suivi//FR','CALSCALE:GREGORIAN']
    // Les dates civiles sans heure restent identiques dans tous les fuseaux.
    // Chaque ligne est bornée à moins de 75 octets par construction.
    for(const e of events){
      lines.push('BEGIN:VEVENT','UID:'+prefix+e.id+'@logis-pro-africa.invalid',
        'DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+e.day,'DURATION:P1D',
        'SUMMARY:'+label(e),
        'CLASS:PRIVATE','TRANSP:TRANSPARENT','END:VEVENT')
    }
    lines.push('END:VCALENDAR','')
    return lines.join('\r\n')
  }
  globalThis.logisFollowupCalendar=Object.freeze({make,deadlines})
})()
