// Relevés bancaires et Mobile Money · lecture CSV, OFX et MT940, empreinte de chaque ligne et propositions de rapprochement.
// Le fichier reste sur l’appareil. Rien n’est rapproché sans la confirmation d’une personne.
;(()=>{
  const {days}=landSheets,plain=v=>landSheets.plain(v).toLowerCase(),fail=m=>{throw Error(m)}
  // 1 234,56 · 1.234,56 · 1,234.56 · (1 234) · 1234-
  function amount(v){
    if(typeof v==='number')return Number.isFinite(v)?v:null
    let s=String(v??'').replace(/[\s\u00a0\u202f']/g,'').replace(/(fcfa|xof|cfa)/gi,'');if(!s)return null
    const neg=/^\(.*\)$|^-|-$/.test(s);s=s.replace(/[()+-]/g,'');if(!/^\d[\d.,]*$/.test(s))return null
    const dot=s.lastIndexOf('.'),comma=s.lastIndexOf(','),at=Math.max(dot,comma),cents=at>=0&&s.length-at-1<3&&(s.match(s[at]==='.'?/\./g:/,/g).length===1)
    const n=Number(cents?s.slice(0,at).replace(/[.,]/g,'')+'.'+s.slice(at+1):s.replace(/[.,]/g,''));return Number.isFinite(n)?(neg?-n:n):null
  }
  const iso=(y,m,d)=>{y=+y<100?2000+ +y:+y;const t=y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0'),x=new Date(t+'T00:00:00Z');return Number.isFinite(+x)&&x.toISOString().slice(0,10)===t?t:null}
  function date(v){
    const s=String(v??'').trim();let m
    if((m=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s)))return iso(m[1],m[2],m[3])
    if((m=/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/.exec(s)))return iso(m[3],m[2],m[1])
    if((m=/^(\d{4})(\d{2})(\d{2})/.exec(s)))return iso(m[1],m[2],m[3])
    if(/^\d{5}(\.\d+)?$/.test(s))return new Date(Date.UTC(1899,11,30)+Math.floor(+s)*86400000).toISOString().slice(0,10)
    return null
  }
  function rows(text){
    const head=text.slice(0,4000),sep=[';','\t',','].map(c=>[c,head.split(c).length]).sort((a,b)=>b[1]-a[1])[0][0],out=[];let row=[],cell='',q=false
    for(let i=0;i<text.length;i++){const c=text[i];if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}else if(c==='"'&&!cell.trim()){q=true;cell=''}else if(c===sep){row.push(cell);cell=''}else if(c==='\n'){row.push(cell);out.push(row);row=[];cell=''}else if(c!=='\r')cell+=c}
    if(cell||row.length){row.push(cell);out.push(row)}return out.filter(r=>r.some(x=>String(x).trim()))
  }
  const WORDS={date:['date','date operation','date de l operation','date transaction','jour','date comptable'],libelle:['libelle','description','designation','details','motif','operation','nature','intitule','service','type'],debit:['debit','retrait','sortie','debits','montant debit'],credit:['credit','depot','entree','credits','montant credit'],montant:['montant','amount','valeur','somme'],reference:['reference','ref','n transaction','id transaction','numero','n operation','transaction id']}
  // Colonnes reconnues par leur titre. L’écran laisse la personne corriger.
  function guess(table){
    for(let i=0;i<Math.min(25,table.length);i++){
      const titles=table[i].map(x=>plain(String(x??''))),map={}
      for(const [k,list] of Object.entries(WORDS)){let at=titles.findIndex(t=>list.includes(t));if(at<0)at=titles.findIndex((t,j)=>t&&!Object.values(map).includes(j)&&list.some(w=>t.startsWith(w)));if(at>=0&&!Object.values(map).includes(at))map[k]=at}
      if(map.date!==undefined&&(map.montant!==undefined||map.credit!==undefined||map.debit!==undefined))return {start:i,map}
    }
    return null
  }
  function fromTable(table,{start,map}){
    const lines=[],skipped=[]
    table.slice(start+1).forEach((r,i)=>{
      const d=date(r[map.date]),debit=map.debit===undefined?null:amount(r[map.debit]),credit=map.credit===undefined?null:amount(r[map.credit]),v=map.montant!==undefined?amount(r[map.montant]):(Math.abs(credit||0)-Math.abs(debit||0))
      if(!d||!v)return skipped.push(start+2+i)
      lines.push({date:d,montant:v,libelle:String(r[map.libelle]??'').trim(),reference:String(r[map.reference]??'').trim()})
    });return {lines,skipped}
  }
  const decode=s=>s.replace(/&(amp|lt|gt|quot|apos|nbsp|#\d+);/g,(m,k)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '})[k]??String.fromCodePoint(+k.slice(1)))
  // OFX 1 (SGML, balises non fermées) et OFX 2 (XML).
  function ofx(text){
    const lines=[],currency=/<CURDEF>\s*([A-Z]{3})/i.exec(text)?.[1]||''
    for(const [,b] of text.matchAll(/<STMTTRN>([\s\S]*?)(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi)){
      const get=k=>decode((new RegExp('<'+k+'>([^<\\r\\n]*)','i').exec(b)?.[1]||'').trim()),d=date(get('DTPOSTED')),raw=get('TRNAMT').replace(',','.'),v=raw?Number(raw):NaN
      if(d&&Number.isFinite(v)&&v)lines.push({date:d,montant:v,libelle:[get('NAME'),get('MEMO')].filter(Boolean).join(' · '),reference:get('CHECKNUM')||get('REFNUM')||'',id:get('FITID')})
    }
    return {lines,currency}
  }
  // MT940 : une ligne :61: par mouvement, son libellé dans :86:.
  function mt940(text){
    const lines=[],fields=[];for(const l of text.replace(/\r/g,'').split('\n')){const m=/^:(\d{2}[A-Z]?):(.*)$/.exec(l);if(m)fields.push([m[1],m[2]]);else if(fields.length&&!/^[-{}]/.test(l))fields.at(-1)[1]+='\n'+l}
    const currency=/^[CD]\d{6}([A-Z]{3})/.exec(fields.find(f=>/^60/.test(f[0]))?.[1]||'')?.[1]||''
    for(const [k,v] of fields){
      if(k==='61'){const m=/^(\d{2})(\d{2})(\d{2})(\d{4})?(R?[CD])([A-Z])?(\d[\d]*,\d*)([A-Z][A-Z0-9]{3})([^\n]*)/.exec(v);if(!m)continue
        const n=Number(m[7].replace(',','.')),sign=m[5]==='C'||m[5]==='RD'?1:-1,[own,bank]=m[9].split('//');lines.push({date:iso(m[1],m[2],m[3]),montant:sign*n,libelle:v.split('\n').slice(1).join(' ').trim(),reference:own==='NONREF'?(bank||''):own||bank||''})}
      else if(k==='86'&&lines.length){const t=v.replace(/\n/g,'').replace(/^\d{3}(?=\?)/,'').replace(/\?\d{2}/g,' ').replace(/\s+/g,' ').trim(),x=lines.at(-1);x.libelle=[x.libelle,t].filter(Boolean).join(' ')}
    }
    return {lines:lines.filter(l=>l.date&&l.montant),currency}
  }
  const hash=s=>{let out='';for(const seed of [0xdeadbeef,0x41c6ce57]){let a=seed,b=~seed;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);out+=(b>>>0).toString(16).padStart(8,'0')+(a>>>0).toString(16).padStart(8,'0')}return out}
  // Deux lignes identiques du même jour restent distinctes par leur rang ; le même fichier importé deux fois ne double rien.
  function seal(lines){
    const seen=new Map();return lines.map(l=>{const base=l.id?'id|'+l.id+'|'+l.date+'|'+Math.round(l.montant):[l.date,Math.round(l.montant),plain(l.reference||''),plain(l.libelle||'').replace(/\s+/g,' ')].join('|'),n=(seen.get(base)||0)+1;seen.set(base,n);return {...l,montant:Math.round(l.montant),empreinte:hash(base+'|'+n)}})
  }
  function read(text,name=''){
    text=String(text).replace(/^\ufeff/,'');if(text.length>8e6)fail('Fichier trop lourd. Limite : 8 Mo.')
    const kind=/<OFX>|OFXHEADER/i.test(text)?'OFX':/^:20:|\n:61:/.test(text)?'MT940':'CSV'
    if(kind==='CSV'){const table=rows(text);return {kind,table,found:guess(table)}}
    const r=kind==='OFX'?ofx(text):mt940(text);if(!r.lines.length)fail('Aucun mouvement trouvé dans '+(name||'ce fichier')+'.')
    if(r.currency&&!['XOF','CFA'].includes(r.currency))fail('Ce relevé est en '+r.currency+'. Seuls les relevés en FCFA sont acceptés.')
    return {kind,...r}
  }

  // --- Propositions ------------------------------------------------------------------------------------------------------------------
  const KIND={reglement:['reglements',r=>r.montant,r=>r.date,'Règlement'],depense:['depenses',r=>-r.montant,r=>r.paye||r.date,'Frais'],commande:['commandes',r=>-r.montant,r=>r.recu||r.date,'Commande'],decompte:['decomptes',null,r=>r.paye||r.date,'Décompte'],commission:['commissions',r=>-r.montant,r=>r.date,'Commission']}
  const MODES={Banque:['Virement','Chèque','Paiement en ligne (Paystack)'],'Mobile Money':['Mobile Money (constaté)'],Caisse:['Espèces']}
  // Chaque proposition dit pourquoi : même montant, référence retrouvée, nom retrouvé, écart de dates.
  function propose(ctx,line,people=new Map()){
    const left=line.montant-ctx.get('releves','rapproche',line),out=[];if(!left)return out
    const account=ctx.rows('comptes').find(c=>c.id===line.compte)?.type,said=' '+plain((line.libelle||'')+' '+(line.reference||''))+' ',has=v=>{const t=plain(String(v||''));return t.length>=3&&said.includes(' '+t+' ')}
    const named=id=>{const words=plain(people.get(id)||'').split(' ').filter(w=>w.length>=4);return words.length>0&&words.every(w=>said.includes(' '+w+' '))}
    const score=(x,why,s)=>out.push({...x,why,score:s})
    for(const [key,[sheet,sum,when,label]] of Object.entries(KIND))for(const r of ctx.rows(sheet)){
      if(sheet==='depenses'&&['À valider','Refusé'].includes(r.etat||'À valider')||sheet==='commandes'&&r.etat==='Annulée'||sheet==='decomptes'&&!['Validé','Payé'].includes(r.etat))continue
      if(sheet==='reglements'&&!MODES[account]?.includes(r.mode))continue
      const total=sum?sum(r):-ctx.get('decomptes','net',r),rest=total-(ctx.index('rapprochements',key).get(r.id)||[]).reduce((n,x)=>n+x.montant,0);if(!rest||Math.sign(rest)!==Math.sign(left))continue
      const same=rest===left,ref=has(r.reference)||r.numero&&has(r.numero),far=when(r)?Math.abs(days(when(r),line.date)):99;if(!ref&&!(same&&far<=15))continue
      const v=Math.sign(left)*Math.min(Math.abs(left),Math.abs(rest));score({key,id:r.id,sheet,label,nom:r.reference||r.objet||r.beneficiaire||'N° '+r.id,montant:v},[same?'même montant':'montant partiel',ref&&'référence retrouvée',far<99&&(far?'écart de '+far+' j':'même jour')].filter(Boolean),(same?50:10)+(ref?35:0)+Math.max(0,15-far))
    }
    // Encaissement sans règlement saisi : la facture ou la vente concernée est proposée, le règlement sera créé à la confirmation.
    if(left>0)for(const sheet of ['factures','ventes'])for(const r of ctx.rows(sheet)){
      const rest=sheet==='factures'?r.type==='Facture'&&!['Brouillon','Annulée'].includes(r.etat||'Brouillon')?ctx.get('factures','reste',r):0:r.etat!=='Désistement'?ctx.get('ventes','solde',r):0;if(!(rest>0)||left>rest)continue
      const same=rest===left||sheet==='ventes'&&Math.abs((ctx.get('ventes','mensualite',r)||0)-left)<=1,ref=has(r.reference),who=named(r.client);if(!ref&&!who&&!(same&&rest===left))continue
      score({key:sheet==='factures'?'facture':'vente',id:r.id,sheet,label:sheet==='factures'?'Facture':'Vente',nom:r.reference,client:r.client,montant:left,creates:true},[rest===left?'solde exact':same?'montant d’une échéance':'acompte',ref&&'référence retrouvée',who&&'nom du client retrouvé'].filter(Boolean),(rest===left?45:same?35:10)+(ref?35:0)+(who?20:0))
    }
    return out.sort((a,b)=>b.score-a.score||a.id-b.id).slice(0,6)
  }
  // Opérations d’une confirmation : un seul envoi, donc un règlement n’existe jamais sans son rapprochement.
  function confirm(ctx,line,p,today){
    const base={objet:String(line.libelle||'Ligne').slice(0,120),releve:line.id,montant:p.montant,date:today}
    if(!p.creates){const ops=[{op:'add',sheet:'rapprochements',cells:{...base,[p.key]:p.id}}];if(p.sheet==='depenses'){const r=ctx.rows('depenses').find(x=>x.id===p.id);if(!r.paye)ops.push({op:'set',id:p.id,cells:{paye:line.date,compte:line.compte}})}return ops}
    const type=ctx.rows('comptes').find(c=>c.id===line.compte)?.type,mode=type==='Mobile Money'?'Mobile Money (constaté)':type==='Caisse'?'Espèces':/\b(chq|cheque|remise)\b/.test(plain(line.libelle||''))?'Chèque':'Virement'
    return [{op:'add',sheet:'reglements',as:-1,cells:{reference:(line.reference||'RAP-'+line.id).slice(0,80),date:line.date,[p.key]:p.id,...(p.client?{client:p.client}:{}),montant:p.montant,mode}},{op:'add',sheet:'rapprochements',cells:{...base,reglement:-1}}]
  }
  globalThis.landBank=Object.freeze({amount,date,rows,guess,fromTable,ofx,mt940,seal,read,propose,confirm,WORDS})
})()
