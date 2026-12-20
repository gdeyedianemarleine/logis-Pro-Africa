// Filtre partagé par le tableau de bord et les traitements après visa.
;(()=>{
  const landOnly=new Set([5,8,9,10,11,12,13,14,16,17,18])
  const rentalOnly=new Set([6,7,19,20])
  function domain(e,link){
    if(['EX471','EX491'].includes(e.id)||landOnly.has(e.module)||['lots','developments'].includes(link))return 'land'
    if(['EX432','EX470','EX472','EX474','EX488'].includes(e.id)||rentalOnly.has(e.module)||
      ['leases','payments'].includes(link)||['@receipts','@verify','@cash','@payout'].includes(e.key))return 'rental'
    if(e.module===15&&e.key==='@crm')return 'land'
    if(e.key==='@import')return 'land'
    return 'both'
  }
  globalThis.logisExDomain=domain
  globalThis.logisLandActivity=(e,link)=>domain(e,link)==='land'||e.module===15
  // Un agent foncier peut préparer une fiche, sans lire les contrôles confidentiels.
  globalThis.logisLandDraft=(user,service,e,link)=>Boolean(user?.role==='foncier'&&!user.restrictions?.length&&
    service!=='rental'&&e?.caseType&&['developments','lots','contacts'].includes(link)&&
    globalThis.logisLandActivity(e,link))
})()
