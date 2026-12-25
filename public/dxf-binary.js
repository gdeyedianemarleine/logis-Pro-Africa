// DXF binaire d’AutoCAD · traduit en DXF texte, pour les lecteurs déjà en place. Aucun accès à l’écran ni au réseau.
// Référence : « Binary DXF Files » et « Group Code Value Types » de la documentation DXF d’Autodesk.
;(()=>{
  const fail=m=>{throw Error(m)},MARK='AutoCAD Binary DXF\r\n\x1a\0',BAD='Fichier DXF binaire tronqué ou abîmé. Exportez-le de nouveau, ou en DXF ASCII.'
  const is=bytes=>bytes.length>=18&&[...'AutoCAD Binary DXF'].every((c,i)=>bytes[i]===c.charCodeAt(0))
  // Nature de la valeur selon le code de groupe. Un code sans nature publiée arrête la lecture : la suite serait décalée.
  const between=(n,...l)=>l.some(([a,b])=>n>=a&&n<=b)
  function kind(c){
    if(c===1004||between(c,[310,319]))return 'octets'
    if(c===1071||between(c,[90,99],[420,429],[440,459]))return 'i32'
    if(between(c,[10,59],[110,149],[210,239],[460,469],[1010,1059]))return 'f64'
    if(between(c,[60,79],[170,179],[270,289],[370,389],[400,409],[1060,1070]))return 'i16'
    if(between(c,[160,169]))return 'i64'
    if(between(c,[290,299]))return 'bit'
    if(c===999||between(c,[0,9],[100,109],[300,309],[320,369],[390,399],[410,419],[430,439],[470,481],[1000,1009]))return 'texte'
    return null
  }
  const plain=new TextDecoder('windows-1252'),wide=new TextDecoder('utf-8',{fatal:true})
  const words=b=>{let t;try{t=wide.decode(b)}catch{t=plain.decode(b)}return t.replace(/[\r\n]+/g,' ')}
  function convert(bytes){
    if(!is(bytes))fail('Ce fichier n’est pas un DXF binaire.')
    if(bytes.length<24||[...MARK].some((c,i)=>bytes[i]!==c.charCodeAt(0)))fail(BAD)
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),n=bytes.length,out=[];let at=22,last=''
    // Avant la version 14, le code tient sur un octet, 255 annonçant un code long. Ensuite il en prend toujours deux.
    const short=bytes[22]===255||bytes[22]===0&&bytes[23]!==0
    const take=k=>{if(at+k>n)fail(BAD);const o=at;at+=k;return o}
    while(at<n){
      let code
      if(short){code=bytes[take(1)];if(code===255)code=v.getInt16(take(2),true)}else code=v.getInt16(take(2),true)
      const type=kind(code);if(!type)fail(BAD+' Code '+code+' inconnu.')
      let value
      if(type==='texte'){const end=bytes.indexOf(0,at);if(end<0)fail(BAD);value=words(bytes.subarray(at,end));at=end+1}
      else if(type==='f64'){const d=v.getFloat64(take(8),true);if(!Number.isFinite(d))fail(BAD);value=Number.isInteger(d)?d+'.0':String(d)}
      else if(type==='i16')value=String(v.getInt16(take(2),true))
      else if(type==='i32')value=String(v.getInt32(take(4),true))
      else if(type==='i64')value=String(v.getBigInt64(take(8),true))
      else if(type==='bit')value=String(bytes[take(1)])
      else{const size=bytes[take(1)],o=take(size);value='';for(let i=0;i<size;i++)value+=bytes[o+i].toString(16).toUpperCase().padStart(2,'0')}
      out.push(code,value);if(out.length>8e6)fail('Dessin trop volumineux. Séparez-le en plusieurs fichiers.')
      if(code===0){last=value.trim();if(last==='EOF')break}
    }
    if(last!=='EOF')fail(BAD)
    return out.join('\n')+'\n'
  }
  // Contenu d’un fichier DXF, binaire ou texte. Les anciens fichiers texte sont en Windows-1252.
  const text=bytes=>{if(is(bytes))return convert(bytes);try{return wide.decode(bytes)}catch{return plain.decode(bytes)}}
  globalThis.dxfBinary=Object.freeze({is,convert,text,kind})
})()
