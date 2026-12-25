// Les pièces d'un même bail restent accessibles depuis chaque étape.
function dossier(leaseId){
 const lease=state.leases.find(l=>l.id===Number(leaseId))
 if(!lease)return {}
 const property=state.properties.find(p=>p.id===lease.propertyId)
 const contact=id=>state.contacts.find(c=>c.id===id)
 const item=(key,type)=>state[key]?.find(r=>r.leaseId===lease.id&&(!type||r.type===type))
 return {lease,property,tenant:contact(lease.tenantId),owner:property?contact(property.ownerId):null,agency:state.agency[0],
 entry:item('inspections','Entrée'),exit:item('inspections','Sortie'),quote:item('quotes'),deposit:item('deposits'),settlement:item('settlements')}
}
// opts.sheet, opts.ref : fiche imprimée ; opts.rental, opts.ref : document locatif ; opts.kind : type de rapport ; opts.qr===false : jamais de QR ; opts.at : place fixe sur une feuille à l’échelle.
function printSheet(title,html,opts={}){
 const frame=document.createElement('iframe')
 frame.className='printFrame'
 frame.title=title
 document.body.append(frame)
 frame.onload=async()=>{
  const win=frame.contentWindow
  await win.document.fonts.ready
  win.onafterprint=()=>setTimeout(()=>frame.remove(),1000)
  win.focus()
  win.print()
 }
 // Dans le service foncier, chaque page imprimée porte le nom de la personne et la date, et le document reçoit son QR.
 const land=typeof landRoutes!=='undefined'&&landRoutes.has(page)&&sessionUser
 const who=land?`${sessionUser.name} · compte ${sessionUser.id} · ${new Date().toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})}`:''
 const mark=land?`<p style="margin-top:10mm;font-size:7pt;color:#667">Imprimé par ${esc(who)}</p>${opts.at?'':`<div aria-hidden="true" style="position:fixed;top:45%;left:-10%;right:-10%;text-align:center;transform:rotate(-30deg);font-size:20pt;color:#0f3d3012;z-index:-1">${esc(who)}</div>`}`:''
 const css=land&&!opts.at?`<style>@page{@bottom-left{content:"${who.replace(/[\\"<>\n]/g,' ')}";font:7pt Arial;color:#667}@bottom-right{content:counter(page) " / " counter(pages);font:7pt Arial;color:#667}}</style>`:''
 if(mark)globalThis.landGrid?.trace?.(title)
 const write=seal=>{frame.srcdoc=`<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><title>${esc(title)}</title>
 <style>@page{size:A4;margin:16mm}*{box-sizing:border-box}body{margin:0;color:#18273a;font:10pt/1.5 Arial,sans-serif;overflow-wrap:anywhere}h1,h2,h3{break-after:avoid;color:#00664e}h1{font-size:18pt;letter-spacing:-.5pt}h2{font-size:13pt}h3{font-size:11pt}p{margin:6pt 0}table{width:100%;border-collapse:collapse;font-size:9pt;margin:10pt 0 16pt}th,td{text-align:left;padding:6pt 4pt;border-bottom:1px solid #dce5e7;vertical-align:top;max-width:65mm}th{background:#edf7f3;color:#14523e}img{max-width:45mm;max-height:42mm;object-fit:contain}tr,footer,figure{break-inside:avoid}footer{margin-top:20pt;padding-top:12pt;border-top:1px solid #ccd9dc}small{color:#586977}.ins-report{line-height:1.22}.ins-report h2{font-size:11pt;margin:8pt 0 4pt}.ins-report table{margin:4pt 0}.ins-report :is(th,td){padding:3pt 4pt}.ins-report p{margin:4pt 0}*{print-color-adjust:exact}</style>${css}
 <body>${state?.agency?.[0]?.license==='DÉMO'?'<small>SPÉCIMEN · DONNÉES DE DÉMONSTRATION</small>':''}${/^<div data-seal/.test(seal)?seal+html:html+seal}${mark}</body></html>`}
 if(land&&opts.qr!==false&&globalThis.landShare)landShare.stampOf(opts).then(write)
 else if(opts.rental&&globalThis.landShare)landShare.stampOf(opts).then(write)
 else write('')
}
const fieldPages={
 visits:['Visites','visit','Planifier une visite','Organisez les rendez-vous et consignez les comptes rendus.','renderVisits','editVisit'],
 inspections:['États des lieux','clipboard','Nouvel état des lieux','Comparez les équipements et leur état à l’entrée et à la sortie.','renderInspections','editInspection'],
 quotes:['Devis de réparation','tools','Nouveau devis','Chiffrez les travaux et répartissez les frais par responsable.','renderQuotes','editQuote'],
 deposits:['Cautions et départs','shield','Gérer une caution','Suivez les dépôts versés, les retenues justifiées et les soldes de sortie.','renderDeposits','openDeposit']
}
window.fieldPages=fieldPages
function runField(index){window[fieldPages[page][index]]()}
function agendaRows(){
 return (state.visits||[]).filter(v=>v.status==='Planifiée').sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
}
function fieldAlerts(){
 const visits=agendaRows()
 const ready=state.leases.map(l=>dossier(l.id)).filter(d=>d.exit?.status==='Validé'&&!d.settlement)
 return `<h3>Visites planifiées · ${visits.length}</h3>${visits.slice(0,4).map(v=>`<button class="match" onclick="openVisit(${v.id})">${icon('visit')}${esc(state.properties.find(p=>p.id===v.propertyId)?.name)}<small>${fmtDate(v.date)} · ${esc(v.time)}</small></button>`).join('')||'Aucun rendez-vous.'}
 <h3>Départs à traiter · ${ready.length}</h3>${ready.slice(0,5).map(d=>`<button class="match" onclick="openDeposit(${d.lease.id})">${icon('shield')}${esc(d.tenant.name)}<small>${d.quote?.status==='Validé'?'Décompte à préparer':'Devis à préparer'}</small></button>`).join('')||'Aucun décompte en attente.'}${lateActs()}`
}
// Échéances de procédure dépassées ou dues dans les sept jours.
function lateActs(){
 const soon=new Date(Date.parse(today())+7*864e5).toISOString().slice(0,10),last=new Map()
 for(const s of [...(state.procedureSteps||[])].sort((a,b)=>a.stepOn.localeCompare(b.stepOn)||a.id-b.id))last.set(s.procedureId,s)
 const list=(state.procedures||[]).filter(p=>p.procedureState==='En cours'&&last.get(p.id)?.nextOn<=soon)
 return list.length?`<h3>Procédures à échéance · ${list.length}</h3>${list.slice(0,5).map(p=>`<button class="match" onclick="closeModal();go('vie-bail')">${icon('alert')}${esc(p.subject)}<small>${fmtDate(last.get(p.id).nextOn)}${last.get(p.id).nextOn<today()?' · en retard':''}</small></button>`).join('')}`:''
}
