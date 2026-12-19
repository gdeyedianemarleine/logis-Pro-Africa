// Un loyer se rapporte au mois du bail, un encaissement à la date de caisse.
// Chaque paiement conserve le propriétaire mentionné sur sa pièce d'origine.
;(() => {
  function period(anchor, length) {
    const year = anchor.slice(0,4)
    const start = Math.floor((Number(anchor.slice(5))-1)/length)*length+1
    const ym = n => year+'-'+String(n).padStart(2,'0')
    return Array.from({length}, (_,i)=>ym(start+i))
  }

  // Le mois du terme détermine la période. Un rapprochement confirme
  // le versement à sa date de contrôle, pas à la date de saisie du reçu.
  function recovery(rows) {
    const payable = rows.reduce((sum,r)=>sum+r.payable,0)
    const confirmed = rows.some(r=>r.confirmed===null) ? null : rows.reduce((sum,r)=>sum+r.confirmed,0)
    const rate = payable && confirmed!==null ? confirmed/payable : null
    const label = !payable ? 'Non applicable' : confirmed===null ? 'Accès restreint' :
      rate.toLocaleString('fr-FR',{style:'percent',maximumFractionDigits:2})
    return {payable,confirmed,rate,label}
  }

  function calculate(data, months, today, cutoff=today) {
    const matches = Array.isArray(data.reconciliations)
      ? new Map(data.reconciliations.filter(r=>r.date && r.date<=cutoff).map(r=>[r.paymentId,r]))
      : null
    const owners = new Map()
    const contacts = new Map(data.contacts.map(c=>[c.id,c]))
    const properties = new Map(data.properties.map(p=>[p.id,p]))
    const leases = new Map(data.leases.map(l=>[l.id,l]))
    const paid = new Map()
    const group = owner => {
      const id = owner?.id || 0
      if (!owners.has(id)) owners.set(id,{
        id, name:contacts.get(id)?.name || owner?.name || 'Propriétaire à préciser',
        due:0, collected:0, balance:0, late:0, cash:0, lines:[], receipts:[],
        cutoff,payable:0,confirmed:matches ? 0 : null
      })
      return owners.get(id)
    }
    for (const c of data.contacts) if (c.role==='Propriétaire') group(c)
    for (const p of data.payments) {
      if (p.rejectedAt && p.rejectedAt<=cutoff) continue
      const lease = leases.get(p.leaseId) || p.snapshot?.lease
      const property = p.snapshot?.property || properties.get(lease?.propertyId)
      const owner = p.snapshot?.owner || contacts.get(property?.ownerId)
      if (months.includes(p.date.slice(0,7))) {
        const row = group(owner)
        row.cash += p.amount
        row.receipts.push(p)
      }
      if (!months.includes(p.month)) continue
      const key = p.leaseId+'/'+p.month
      if (!paid.has(key)) paid.set(key,[])
      paid.get(key).push({payment:p,owner})
    }
    for (const lease of data.leases) {
      const prop = properties.get(lease.propertyId)
      for (const month of months) {
        if (lease.start.slice(0,7)>month || lease.end.slice(0,7)<month) continue
        const scheduled = month+'-'+String(lease.dueDay).padStart(2,'0')
        const dueDate = scheduled<lease.start ? lease.start : scheduled>lease.end?lease.end:scheduled
        const receipts = paid.get(lease.id+'/'+month) || []
        const amounts = new Map()
        const confirmedByOwner = new Map()
        for (const {payment,owner} of receipts) {
          const row = group(owner)
          amounts.set(row,(amounts.get(row)||0)+payment.amount)
          const match = matches?.get(payment.id)
          if (match && match.amount===payment.amount && payment.date<=match.date) {
            confirmedByOwner.set(row,(confirmedByOwner.get(row)||0)+payment.amount)
          }
        }
        const rest = Math.max(0,lease.rent-receipts.reduce((s,r)=>s+r.payment.amount,0))
        // Dès qu’une mutation est documentée, la période du terme prévaut
        // pour le solde. Les ventilations encaissées restent celles des reçus.
        const last = receipts.reduce((a,b)=>!a || a.payment.id<b.payment.id ? b : a,null)
        const next = prop?.ownerHistory?.find(h=>month<h.effective.slice(0,7)||today<h.effective)
        const holder = contacts.get(next?.from??prop?.ownerId)
        const balanceOwner = group(prop?.ownerHistory?.length?holder:(last?.owner||holder))
        if (!amounts.has(balanceOwner)) amounts.set(balanceOwner,0)
        for (const [row,collected] of amounts) {
          const balance = row===balanceOwner ? rest : 0
          const due = balance+collected
          const late = dueDate<today ? balance : 0
          // Les commissions de gestion n’affectent pas la dette locative.
          const payable = dueDate<=cutoff ? due : 0
          const confirmed = matches ? Math.min(payable,confirmedByOwner.get(row)||0) : null
          row.payable+=payable
          if (matches) row.confirmed+=confirmed
          const line = {month,leaseId:lease.id,property:prop?.name||'—',
            tenant:contacts.get(lease.tenantId)?.name||'—',dueDate,due,collected,balance,late,payable,confirmed}
          row.lines.push(line)
          for (const k of ['due','collected','balance','late']) row[k]+=line[k]
        }
      }
    }
    return [...owners.values()]
  }

  // Les textes saisis par les utilisateurs sont des chaînes OOXML, jamais des formules.
  const xml = v => String(v??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const letter = i => String.fromCharCode(65+i)
  function sheet(headers, rows, numeric) {
    const cells = (values,n)=>'<row r="'+n+'">'+values.map((v,i)=>{
      const ref = letter(i)+n
      if(typeof v==='number') return '<c r="'+ref+'" s="2"><v>'+v+'</v></c>'
      return '<c r="'+ref+'" t="inlineStr" s="'+(n===1?1:0)+'"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>'
    }).join('')+'</row>'
    const end = rows.length+1
    const columns = headers.map((_,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+(i===0?34:24)+'" customWidth="1"/>').join('')
    const totals = numeric.map(i=>{
      const col=letter(i)
      return '<c r="'+col+(end+1)+'" s="2"><f>SUBTOTAL(109,'+col+'2:'+col+end+')</f><v>'+rows.reduce((s,r)=>s+r[i],0)+'</v></c>'
    }).join('')
    return '<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+columns+'</cols><sheetData>'+
      cells(headers,1)+rows.map((r,i)=>cells(r,i+2)).join('')+
      (rows.length?'<row r="'+(end+1)+'"><c r="A'+(end+1)+'" t="inlineStr" s="1"><is><t>Total filtré (FCFA)</t></is></c>'+totals+'</row>':'')+
      '</sheetData><autoFilter ref="A1:'+letter(headers.length-1)+end+'"/></worksheet>'
  }
  function workbook(rows, months, agency) {
    const interval = months[0]+' – '+months.at(-1)
    const sheets = [
      ['Propriétaires',sheet(['Propriétaire','Agence','Période','Loyers prévus','Encaissé sur loyers','Reste à encaisser','Dont en retard','Entrées de caisse','Arrêté du taux','Confirmé imputé','Net exigible','Taux de recouvrement'],
        rows.map(r=>[r.name,agency,interval,r.due,r.collected,r.balance,r.late,r.cash,r.cutoff,r.confirmed??'Accès restreint',r.payable,recovery([r]).label]),
        rows.some(r=>r.confirmed===null)?[3,4,5,6,7,10]:[3,4,5,6,7,9,10])],
      ['Échéances',sheet(['Propriétaire','Bien','Locataire','Mois','Échéance','Loyer prévu','Encaissé','Reste à encaisser','Dont en retard'],
        rows.flatMap(r=>r.lines.map(l=>[r.name,l.property,l.tenant,l.month,l.dueDate,l.due,l.collected,l.balance,l.late])),[5,6,7,8])],
      ['Caisse',sheet(['Propriétaire','Reçu','Date de paiement','Mois du loyer','Mode','Montant'],
        rows.flatMap(r=>r.receipts.map(p=>[r.name,p.receipt,p.date,p.month,p.method,p.amount])),[5])]
    ]
    const files={}
    const put=(name,text)=>{ files[name]=fflate.strToU8('<?xml version="1.0" encoding="UTF-8"?>'+text) }
    const relationships=items=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([type,path],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+path+'"/>').join('')+'</Relationships>'
    const overrides=[['workbook.xml','sheet.main'],['styles.xml','styles'],...sheets.map((_,i)=>['worksheets/sheet'+(i+1)+'.xml','worksheet'])]
    put('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+overrides.map(([path,type])=>'<Override PartName="/xl/'+path+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+type+'+xml"/>').join('')+'</Types>')
    put('_rels/.rels',relationships([['officeDocument','xl/workbook.xml']]))
    put('xl/_rels/workbook.xml.rels',relationships([...sheets.map((_,i)=>['worksheet','worksheets/sheet'+(i+1)+'.xml']),['styles','styles.xml']]))
    put('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets.map(([name],i)=>'<sheet name="'+name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>')
    put('xl/styles.xml','<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF065F46"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFill="1"/><xf xfId="0" numFmtId="3" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')
    sheets.forEach(([,content],i)=>put('xl/worksheets/sheet'+(i+1)+'.xml',content))
    return fflate.zipSync(files,{level:4})
  }
  window.ownerBook={period,calculate,recovery,workbook}
})()
