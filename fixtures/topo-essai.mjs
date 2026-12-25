// Fichiers d’essai construits par programme : ils ne viennent ni d’AutoCAD, ni d’un drone, ni d’un vrai levé.
import '../public/dxf-binary.js'
// DXF texte réécrit en binaire. « old » : codes sur un octet, comme avant la version 14.
export function binaryDxf(text,{old=false,latin=false}={}){
  const l=text.replace(/\r/g,'').replace(/\n$/,'').split('\n'),out=[Buffer.from('AutoCAD Binary DXF\r\n\x1a\0','latin1')]
  for(let i=0;i+1<l.length;i+=2){
    const c=+l[i].trim(),v=l[i+1],k=dxfBinary.kind(c),two=n=>{const b=Buffer.alloc(2);b.writeInt16LE(n);return b}
    out.push(!old?two(c):c<255?Buffer.from([c]):Buffer.concat([Buffer.from([255]),two(c)]))
    if(k==='texte')out.push(Buffer.from(v,latin?'latin1':'utf8'),Buffer.from([0]))
    else if(k==='f64'){const b=Buffer.alloc(8);b.writeDoubleLE(+v);out.push(b)}
    else if(k==='i16')out.push(two(+v))
    else if(k==='i32'){const b=Buffer.alloc(4);b.writeInt32LE(+v);out.push(b)}
    else if(k==='i64'){const b=Buffer.alloc(8);b.writeBigInt64LE(BigInt(v));out.push(b)}
    else if(k==='bit')out.push(Buffer.from([+v]))
    else if(k==='octets')out.push(Buffer.from([v.length/2]),Buffer.from(v,'hex'))
    else throw Error('Code '+c)
  }
  return Buffer.concat(out)
}
// Maison à toit pentu sur un sol vallonné, en coordonnées UTM.
export function houseObj(n=24){
  const o=['# Modèle construit pour l’essai','o sol'],X=395800,Y=593600
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)o.push(`v ${X+i} ${Y+j} ${(10+Math.sin(i/5)+Math.cos(j/6)).toFixed(3)}`)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i+1;o.push(`f ${a}/1 ${a+1}/1 ${a+n+2}/1 ${a+n+1}/1`)}
  for(const [x,y,z] of [[8,8,11],[16,8,11],[16,16,11],[8,16,11],[8,8,16],[16,8,16],[16,16,16],[8,16,16],[8,12,20],[16,12,20]])o.push(`v ${X+x} ${Y+y} ${z}`)
  o.push('f -10 -9 -5 -6','f -9 -8 -4 -5','f -8 -7 -3 -4','f -7 -10 -6 -3','f -6 -5 -1 -2','f -4 -3 -2 -1','f -6 -2 -3','f -5 -4 -1')
  return o.join('\n')+'\n'
}
