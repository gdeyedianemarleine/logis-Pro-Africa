// Fichiers Excel (.xlsx) et PowerPoint (.pptx) produits sur l’appareil, sans service externe. Formats Office Open XML (ECMA-376).
;(()=>{
  const x=v=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const HEAD='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',pack=files=>fflate.zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,fflate.strToU8(HEAD+v)])),{level:6})
  const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships',rels=list=>`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id,type,target])=>`<Relationship Id="${id}" Type="${type.startsWith('http')?type:REL+'/'+type}" Target="${target}"/>`).join('')}</Relationships>`
  const core=(title,author,mark='')=>`<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(title)}</dc:title><dc:creator>${x(author)}</dc:creator>${mark?`<dc:description>${x(mark)}</dc:description>`:''}<dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0,19)}Z</dcterms:created></cp:coreProperties>`
  const letter=i=>{let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s}
  const serial=d=>Math.round(Date.parse(d+'T00:00:00Z')/864e5)+25569

  // --- Classeur · feuilles : {name,title?,heads,types:[t|n|m|p|d],rows,notes:[]} -----------------------------------------------------
  // Un texte reste un texte : il ne peut pas devenir une formule à l’ouverture.
  function sheetXml(s){
    const lines=[],width=(s.heads||[]).map(h=>Math.min(48,String(h).length+3)),STYLE={t:0,n:3,m:4,p:5,d:6}
    const text=(ref,v,style=0)=>`<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${x(String(v).slice(0,32000))}</t></is></c>`
    let r=0
    if(s.title){r++;lines.push(`<row r="${r}">${text('A'+r,s.title,1)}</row>`)}
    r++;const top=r;lines.push(`<row r="${r}">${s.heads.map((h,i)=>text(letter(i)+r,h,2)).join('')}</row>`)
    for(const row of s.rows){
      r++;lines.push(`<row r="${r}">${row.map((v,i)=>{
        if(v===null||v===undefined||v==='')return ''
        const ref=letter(i)+r,type=s.types?.[i]||'t';width[i]=Math.min(48,Math.max(width[i]||8,(typeof v==='number'?Math.round(v).toLocaleString('fr-FR').length+2:String(v).length+2)))
        if(type==='d'&&/^\d{4}-\d\d-\d\d$/.test(v))return `<c r="${ref}" s="6"><v>${serial(v)}</v></c>`
        return typeof v==='number'&&Number.isFinite(v)?`<c r="${ref}" s="${STYLE[type]||3}"><v>${v}</v></c>`:text(ref,v)
      }).join('')}</row>`)
    }
    const end=r;for(const n of s.notes||[]){r++;lines.push(`<row r="${r+1}">${text('A'+(r+1),n,7)}</row>`)}
    return `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="${top}" topLeftCell="A${top+1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${width.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${Math.max(10,w)}" customWidth="1"/>`).join('')}</cols><sheetData>${lines.join('')}</sheetData>${s.rows.length?`<autoFilter ref="A${top}:${letter(s.heads.length-1)}${end}"/>`:''}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`
  }
  function xlsx({title='Rapport',author='',mark='',sheets}){
    const used=new Set(),names=sheets.map((s,i)=>{let n=String(s.name||'Feuille '+(i+1)).replace(/[\\/?*[\]:']/g,' ').trim().slice(0,28)||'Feuille',k=n,j=2;while(used.has(k.toLowerCase()))k=n+' '+j++;used.add(k.toLowerCase());return k})
    const files={
      '[Content_Types].xml':`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
      '_rels/.rels':rels([['rId1','officeDocument','xl/workbook.xml'],['rId2','http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties','docProps/core.xml']]),
      'docProps/core.xml':core(title,author,mark),
      'xl/workbook.xml':`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${names.map((n,i)=>`<sheet name="${x(n)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`,
      'xl/_rels/workbook.xml.rels':rels([...sheets.map((s,i)=>['rId'+(i+1),'worksheet','worksheets/sheet'+(i+1)+'.xml']),['rId'+(sheets.length+1),'styles','styles.xml']]),
      'xl/styles.xml':`<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0"/><numFmt numFmtId="165" formatCode="#,##0.##"/><numFmt numFmtId="166" formatCode="dd/mm/yyyy"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF064E3B"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><i/><sz val="10"/><color rgb="FF4C5B66"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B6B4F"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8">${[[0,0,0],[0,1,0],[0,2,2],[165,0,0],[164,0,0],[165,0,0],[166,0,0],[0,3,0]].map(([n,f,b])=>`<xf numFmtId="${n}" fontId="${f}" fillId="${b}" borderId="0" xfId="0"${n?' applyNumberFormat="1"':''}${f?' applyFont="1"':''}${b?' applyFill="1"':''}/>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
    }
    sheets.forEach((s,i)=>{files['xl/worksheets/sheet'+(i+1)+'.xml']=sheetXml(s)})
    return pack(files)
  }

  // --- Présentation 16:9 · diapositives : {title,note?} avec cards [[valeur,nom]], bars [[nom,valeur,texte]] ou table {heads,rows,right:[]} ---
  const NS='xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="'+REL+'" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"',cm=n=>Math.round(n*360000),INK='14342C',GREEN='0B6B4F',MUTE='4C5B66'
  function slideXml(s,{agency,date,no,of}){
    let id=2
    const fill=c=>`<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`,run=(t,size,{b,c=INK}={})=>`<a:r><a:rPr lang="fr-FR" sz="${size*100}"${b?' b="1"':''} dirty="0">${fill(c)}</a:rPr><a:t>${x(t)}</a:t></a:r>`
    const box=(l,t,w,h,t_,size,o={})=>`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Texte ${id++}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${cm(l)}" y="${cm(t)}"/><a:ext cx="${cm(w)}" cy="${cm(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${o.anchor||'t'}"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="${o.align||'l'}"/>${run(t_,size,o)}</a:p></p:txBody></p:sp>`
    const rect=(l,t,w,h,c)=>`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Barre ${id++}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${cm(l)}" y="${cm(t)}"/><a:ext cx="${cm(Math.max(.05,w))}" cy="${cm(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill(c)}<a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="fr-FR"/></a:p></p:txBody></p:sp>`
    let body=box(1.6,s.cover?6:1.1,30.6,s.cover?3:1.7,s.title,s.cover?38:26,{b:1,c:GREEN,anchor:'ctr'})
    if(s.cover)body+=box(1.6,9.4,30.6,2,s.subtitle||'',18,{c:MUTE})
    if(s.cards)s.cards.slice(0,6).forEach(([v,n],i)=>{const l=1.6+(i%3)*10.4,t=4+Math.floor(i/3)*6;body+=rect(l,t,9.6,.12,GREEN)+box(l,t+.7,9.6,2,v,28,{b:1})+box(l,t+2.8,9.6,1.8,n,14,{c:MUTE})})
    if(s.bars){const list=s.bars.slice(0,10),top=Math.max(1,...list.map(b=>Math.abs(b[1]))),h=Math.min(1.3,13/Math.max(1,list.length));list.forEach(([n,v,t],i)=>{const y=3.7+i*h;body+=box(1.6,y,9.4,h*.8,n,13,{anchor:'ctr'})+rect(11.4,y+h*.14,Math.abs(v)/top*14.4,h*.55,v<0?'B42318':GREEN)+box(26.4,y,5.8,h*.8,t,13,{b:1,align:'r',anchor:'ctr'})})}
    if(s.table){
      const {heads,rows,right=[]}=s.table,w=30.6/(heads.length+.8),col=i=>i?w:w*1.8,cell=(t,i,head)=>`<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="${right.includes(i)?'r':'l'}"/>${run(t,heads.length>6?10:12,head?{b:1,c:'FFFFFF'}:{})}</a:p></a:txBody><a:tcPr marL="72000" marR="72000" marT="36000" marB="36000" anchor="ctr">${head?fill(GREEN):'<a:noFill/>'}</a:tcPr></a:tc>`,line=(r,head)=>`<a:tr h="${cm(1.05)}">${heads.map((_,i)=>cell(r[i]??'',i,head)).join('')}</a:tr>`
      body+=`<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Tableau ${id++}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${cm(1.6)}" y="${cm(3.4)}"/><a:ext cx="${cm(30.6)}" cy="${cm(1.05*(rows.length+1))}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${heads.map((_,i)=>`<a:gridCol w="${cm(col(i))}"/>`).join('')}</a:tblGrid>${line(heads,true)}${rows.map(r=>line(r)).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`
    }
    if(s.note)body+=box(1.6,16.6,30.6,1.1,s.note,10,{c:MUTE})
    body+=box(1.6,17.9,24,.7,agency+' · '+date,10,{c:MUTE})+box(27.2,17.9,5,.7,no+' / '+of,10,{c:MUTE,align:'r'})
    return `<p:sld ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${body}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
  }
  function pptx({title,subtitle='',agency='',date='',author='',mark='',slides}){
    // Un long tableau se poursuit sur la diapositive suivante.
    const all=[{cover:true,title,subtitle}]
    for(const s of slides){if(!s.table||s.table.rows.length<=11){all.push(s);continue}const n=Math.ceil(s.table.rows.length/11);for(let i=0;i<n;i++)all.push({...s,title:s.title+' ('+(i+1)+'/'+n+')',table:{...s.table,rows:s.table.rows.slice(i*11,i*11+11)}})}
    const tree='<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>',three=c=>`<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>`
    const files={
      '[Content_Types].xml':`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${[['presentation','presentation.main'],['slideMasters/slideMaster1','slideMaster'],['slideLayouts/slideLayout1','slideLayout'],...all.map((_,i)=>['slides/slide'+(i+1),'slide'])].map(([p,t])=>`<Override PartName="/ppt/${p}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.${t}+xml"/>`).join('')}<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>`,
      '_rels/.rels':rels([['rId1','officeDocument','ppt/presentation.xml'],['rId2','http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties','docProps/core.xml']]),
      'docProps/core.xml':core(title,author,mark),
      'ppt/presentation.xml':`<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${all.map((_,i)=>`<p:sldId id="${256+i}" r:id="rId${i+2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
      'ppt/_rels/presentation.xml.rels':rels([['rId1','slideMaster','slideMasters/slideMaster1.xml'],...all.map((_,i)=>['rId'+(i+2),'slide','slides/slide'+(i+1)+'.xml']),['rId'+(all.length+2),'theme','theme/theme1.xml']]),
      'ppt/slideMasters/slideMaster1.xml':`<p:sldMaster ${NS}>${tree}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
      'ppt/slideMasters/_rels/slideMaster1.xml.rels':rels([['rId1','slideLayout','../slideLayouts/slideLayout1.xml'],['rId2','theme','../theme/theme1.xml']]),
      'ppt/slideLayouts/slideLayout1.xml':`<p:sldLayout ${NS} type="blank" preserve="1">${tree}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`,
      'ppt/slideLayouts/_rels/slideLayout1.xml.rels':rels([['rId1','slideMaster','../slideMasters/slideMaster1.xml']]),
      'ppt/theme/theme1.xml':`<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="LOGIS"><a:themeElements><a:clrScheme name="LOGIS">${[['dk1',INK],['lt1','FFFFFF'],['dk2','064E3B'],['lt2','EEF4F1'],['accent1',GREEN],['accent2','4F7FE0'],['accent3','D08A1C'],['accent4','B42318'],['accent5','6B4FA0'],['accent6','4C5B66'],['hlink',GREEN],['folHlink',MUTE]].map(([k,c])=>`<a:${k}><a:srgbClr val="${c}"/></a:${k}>`).join('')}</a:clrScheme><a:fontScheme name="LOGIS"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="LOGIS"><a:fillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${three().repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`
    }
    all.forEach((s,i)=>{files['ppt/slides/slide'+(i+1)+'.xml']=slideXml(s,{agency,date,no:i+1,of:all.length});files['ppt/slides/_rels/slide'+(i+1)+'.xml.rels']=rels([['rId1','slideLayout','../slideLayouts/slideLayout1.xml']])})
    return pack(files)
  }
  // --- Marque de l’exportateur dans une image · commentaire prévu par les formats PNG et JPEG, l’image elle-même ne change pas ---
  const utf=s=>new TextEncoder().encode(s),join=list=>{const out=new Uint8Array(list.reduce((n,b)=>n+b.length,0));let at=0;for(const b of list){out.set(b,at);at+=b.length}return out}
  function crc(bytes){let c=-1;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=c>>>1^(c&1?0xedb88320:0)}return ~c>>>0}
  const u32=n=>new Uint8Array([n>>>24,n>>>16&255,n>>>8&255,n&255])
  function markImage(bytes,text){
    if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)){const chunk=join([utf('iTXtComment'),new Uint8Array(5),utf(text)]);return join([bytes.subarray(0,33),u32(chunk.length-4),chunk,u32(crc(chunk)),bytes.subarray(33)])}
    if(bytes[0]===255&&bytes[1]===216){const t=utf(text).subarray(0,60000),n=t.length+2;let at=2;while(bytes[at]===255&&bytes[at+1]>=0xe0&&bytes[at+1]<=0xef)at+=2+bytes[at+2]*256+bytes[at+3];return join([bytes.subarray(0,at),new Uint8Array([255,254,n>>8,n&255]),t,bytes.subarray(at)])}
    return bytes
  }
  globalThis.landXport=Object.freeze({markImage,xlsx,pptx,XLSX:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',PPTX:'application/vnd.openxmlformats-officedocument.presentationml.presentation'})
})()
