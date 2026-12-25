// Chiffrement de bout en bout du coffre · tout se passe dans le navigateur, avec une phrase que le serveur ne reçoit jamais.
// Clé : PBKDF2-HMAC-SHA-256, 600 000 tours (réglage conseillé par l’OWASP), sel tiré au hasard pour chaque élément.
// Contenu : AES-GCM 256 bits. Le nom et le type du fichier sont dans la partie chiffrée ; les réglages sont authentifiés.
;(()=>{
  const ROUNDS=600000,TOP=5000000,MIN=12
  const utf8=t=>new TextEncoder().encode(t),pack=b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)},unpack=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0))
  const need=()=>{if(!globalThis.crypto?.subtle)throw Error('Ouvrez l’application en HTTPS : ce navigateur ne peut pas chiffrer ici.')}
  const bound=e=>utf8(JSON.stringify(['logis-coffre',e.v,e.alg,e.kdf,e.hash,e.rounds,e.salt]))
  // Une même phrase peut être codée de deux façons selon le clavier : la forme NFKC les réunit.
  async function derive(phrase,e){
    const raw=await crypto.subtle.importKey('raw',utf8(phrase.normalize('NFKC')),'PBKDF2',false,['deriveKey'])
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:unpack(e.salt),iterations:e.rounds},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  }
  function weak(phrase){
    const p=String(phrase||'').normalize('NFKC');if([...p].length<MIN)return 'La phrase secrète doit avoir au moins '+MIN+' caractères.'
    return new Set(p).size<6?'Cette phrase est trop simple : utilisez plusieurs mots.':''
  }
  async function lock(phrase,{name,mime,bytes}){
    need();const bad=weak(phrase);if(bad)throw Error(bad)
    const head=utf8(JSON.stringify({name:name||null,mime:mime||null})),plain=new Uint8Array(4+head.length+bytes.length)
    new DataView(plain.buffer).setUint32(0,head.length);plain.set(head,4);plain.set(bytes,4+head.length)
    const e={v:1,alg:'AES-256-GCM',kdf:'PBKDF2',hash:'SHA-256',rounds:ROUNDS,salt:pack(crypto.getRandomValues(new Uint8Array(16))),iv:pack(crypto.getRandomValues(new Uint8Array(12)))}
    const key=await derive(phrase,e),how={name:'AES-GCM',iv:unpack(e.iv),additionalData:bound(e)},box=new Uint8Array(await crypto.subtle.encrypt(how,key,plain))
    // Relu avant l’envoi : un élément impossible à rouvrir n’est jamais rangé.
    const again=new Uint8Array(await crypto.subtle.decrypt(how,key,box));if(again.length!==plain.length||again.some((x,i)=>x!==plain[i]))throw Error('Le chiffrement a échoué. Rien n’a été envoyé.')
    return {e2e:e,file:pack(box)}
  }
  async function open(phrase,{e2e:e,file}){
    need();if(e?.v!==1||e.alg!=='AES-256-GCM'||e.kdf!=='PBKDF2'||e.hash!=='SHA-256'||!(e.rounds>=1&&e.rounds<=TOP))throw Error('Ce chiffrement n’est pas reconnu par cette version.')
    let plain;try{plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(e.iv),additionalData:bound(e)},await derive(phrase,e),unpack(file)))}catch{throw Error('Phrase secrète incorrecte, ou contenu modifié.')}
    const n=new DataView(plain.buffer).getUint32(0),head=JSON.parse(new TextDecoder().decode(plain.subarray(4,4+n)));return {name:head.name,mime:head.mime,bytes:plain.subarray(4+n)}
  }
  globalThis.landE2e={lock,open,weak,ROUNDS,MIN}
})()
