// Signature des documents émis · une clé ECDSA P-256 par agence, gardée chiffrée ; la clé publique accompagne chaque document.
// Le QR porte la signature : une donnée changée ensuite sur le serveur ne correspond plus au papier.
import {createPrivateKey,createPublicKey,generateKeyPairSync,sign,verify} from 'node:crypto'

export function docSigner(db,{secrets}){
  db.exec('CREATE TABLE IF NOT EXISTS open_signer(id INTEGER PRIMARY KEY AUTOINCREMENT,pub TEXT NOT NULL,sealed TEXT NOT NULL,created TEXT NOT NULL)')
  let ready
  function key(){
    if(ready)return ready
    const row=db.prepare('SELECT * FROM open_signer ORDER BY id DESC LIMIT 1').get()
    if(row)try{return ready={pub:row.pub,key:createPrivateKey(secrets.open('signature',row.sealed))}}catch{}
    // Première utilisation, ou clé de chiffrement changée : une nouvelle paire. Les anciens documents gardent leur clé publique.
    const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),pub=pair.publicKey.export({type:'spki',format:'der'}).toString('base64')
    db.prepare('INSERT INTO open_signer(pub,sealed,created) VALUES(?,?,?)').run(pub,secrets.seal('signature',pair.privateKey.export({type:'pkcs8',format:'pem'})),new Date().toISOString())
    return ready={pub,key:pair.privateKey}
  }
  return {
    // Sans clé de chiffrement chez l’hébergeur, le document reste vérifiable en ligne mais n’est pas signé.
    sign(text){let k;try{k=key()}catch(e){if(e.status===503)return {sig:null,pub:null};throw e}return {sig:sign('sha256',Buffer.from(text),{key:k.key,dsaEncoding:'ieee-p1363'}).toString('base64url'),pub:k.pub}}
  }
}
export function checkSignature(text,sig,pub){
  try{return verify('sha256',Buffer.from(text),{key:createPublicKey({key:Buffer.from(pub,'base64'),type:'spki',format:'der'}),dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64url'))}catch{return false}
}
