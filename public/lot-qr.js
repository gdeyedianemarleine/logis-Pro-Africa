// Génération locale, sans transmission des documents à un service QR.
;(()=>{
  function target(path){
    const base=window.LOGIS_API_BASE||localStorage.getItem('logis_api_base')||location.origin
    const url=new URL(base)
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('Adresse de serveur invalide.')
    url.search=''
    url.hash=''
    return url.href.replace(/\/+$/,'')+path
  }
  function qr(url,size,label){
    const code=qrcode(0,'M')
    code.addData(url,'Byte')
    code.make()
    return '<span style="display:block;width:'+size+'mm;max-width:100%;line-height:0" role="img" aria-label="'+label+'">'+code.createSvgTag({scalable:true})+'</span>'
  }
  function localNotice(url){
    return ['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname)?
      '<small>Serveur local · lecture sur ce poste uniquement.</small>':''
  }
  window.receiptQr=function(payment){
    const token=payment?.verificationToken
    if(typeof token!=='string'||!/^\d+\.[a-f0-9]{64}$/.test(token))return ''
    // Le reçu doit rester imprimable même si le serveur QR est mal configuré.
    try{
      const url=target('/api/verify-receipt/'+token)
      return qr(url,26,'Vérification de la référence du reçu')+localNotice(url)
    }catch{return ''}
  }
  function authorized(id){
    return sessionUser&&allows('lots')&&!deniedForAccount('lots')&&
      Number.isSafeInteger(id)&&id>0&&state?.lots?.find(x=>x.id===id)
  }
  window.printLotQr=function(lot){
    const row=authorized(lot?.id)
    if(!row||!canExport())return toast('Fiche indisponible ou accès refusé.','error')
    const project=state.developments.find(x=>x.id===row.developmentId)
    try{
      const url=target('/#lots/'+sessionUser.agencyId+'/'+row.id)
      const title='Fiche de lot · '+row.number
      const fields=[
        ['Lotissement',project?.name],['Îlot',row.blockCode],['Phase',row.phaseCode],
        ['Surface',row.area.toLocaleString('fr-FR')+' m²'],['Affectation',row.usageType],
        ['Référence cadastrale',row.cadastralRef],['Statut à l’impression',row.status],
        ['Blocage technique ou juridique',row.freeze],['Prix',money(row.price)]
      ]
      printSheet(title,'<small>DOCUMENT INTERNE · '+esc(state.agency[0].name)+'</small><h1>'+esc(title)+'</h1>'+
        '<table>'+fields.filter(([,v])=>v).map(([k,v])=>'<tr><th>'+k+'</th><td>'+esc(v)+'</td></tr>').join('')+'</table>'+
        '<figure>'+qr(url,42,'Accès interne à la fiche de lot')+
        '<figcaption>Scannez pour consulter la fiche actualisée. Connexion à l’agence requise.</figcaption>'+localNotice(url)+'</figure>'+
        '<footer>Édité le '+new Date().toLocaleDateString('fr-FR')+' · Cette fiche ne vaut ni titre de propriété ni autorisation de vente.</footer>')
    }catch{toast('Impossible de générer le QR interne. Vérifiez l’adresse du serveur.','error')}
  }
  let sequence=0
  window.followLotQr=async function(){
    const match=/^#lots\/([1-9]\d*)\/([1-9]\d*)$/.exec(location.hash)
    if(!match||!sessionUser||!state)return
    history.replaceState(history.state,'','#lots')
    const user=sessionUser,id=Number(match[2]),request=++sequence
    const unavailable=()=>toast('Fiche indisponible ou accès refusé.','error')
    if(String(user.agencyId)!==match[1]||!authorized(id))return unavailable()
    // Une fiche en cache peut précéder la vente, la suppression ou le retrait des droits.
    const current=()=>request===sequence&&location.hash==='#lots'&&sessionUser===user
    try{
      const [{user:active},fresh]=await Promise.all([
        api('auth/me',{cache:'no-store'}),api('lots/'+id,{cache:'no-store'})
      ])
      if(!current())return
      const row=authorized(id)
      if(!row||!active||active.agencyId!==user.agencyId||active.id!==user.id||
        active.role!==user.role||active.restrictions?.includes('lots')||fresh?.id!==id||
        (fresh.revision||0)<(row.revision||0))return unavailable()
      state.lots[state.lots.indexOf(row)]=fresh
      showRecord('lots',id)
    }catch(err){
      if(!current())return
      if(err?.network)return toast('Connexion nécessaire pour vérifier les droits et le statut du lot.','error')
      unavailable()
    }
  }
})()
