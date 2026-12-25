// Nettoyage des images et vidéos avant toute publication · la position GPS et les autres métadonnées sont retirées ici,
// sur le serveur, même si l’appareil les a laissées. Un fichier que ce module ne sait pas lire en entier est refusé.
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}

// JPEG · seuls les segments utiles au dessin sont recopiés ; EXIF, XMP, IPTC, commentaires et images cachées disparaissent.
export function cleanJpeg(b){
  const bad='Image JPEG illisible.'
  check(Buffer.isBuffer(b)&&b.length>200&&b[0]===0xff&&b[1]===0xd8,bad)
  const keep=[b.subarray(0,2)];let at=2,size=null,scans=0
  while(at<b.length){
    check(b[at]===0xff,bad);while(b[at+1]===0xff)at++
    const mark=b[at+1]
    if(mark===0xd9){check(size&&scans,bad);keep.push(Buffer.from([0xff,0xd9]));return {bytes:Buffer.concat(keep),...size}}
    check(mark>=0xc0&&mark!==0xd8&&!(mark>=0xd0&&mark<=0xd7),bad)
    check(at+4<=b.length,bad);const end=at+2+b.readUInt16BE(at+2);check(end>=at+4&&end<=b.length,bad)
    // Dimensions : tous les types de trame, sauf les tables qui partagent la même plage.
    if(mark>=0xc0&&mark<=0xcf&&![0xc4,0xc8,0xcc].includes(mark)){check(end-at>=10,bad);size={height:b.readUInt16BE(at+5),width:b.readUInt16BE(at+7)};check(size.width&&size.height,bad)}
    // JFIF (E0) et Adobe (EE) règlent les couleurs. Tout autre segment d’application ou commentaire est une métadonnée.
    const start=b.toString('latin1',at+4,Math.min(end,at+9)),app=mark>=0xe0&&mark<=0xef||mark===0xfe
    if(!app||mark===0xe0&&start==='JFIF\0'&&end-at===18||mark===0xee&&start==='Adobe')keep.push(b.subarray(at,end))
    at=end
    if(mark===0xda){scans++;let p=at;while(p+1<b.length&&!(b[p]===0xff&&b[p+1]!==0&&!(b[p+1]>=0xd0&&b[p+1]<=0xd7)&&b[p+1]!==0xff))p++;check(p+1<b.length,bad);keep.push(b.subarray(at,p));at=p}
  }
  check(false,bad)
}

// PNG · en-tête, palette, transparence et dessin seulement.
export function cleanPng(b){
  const bad='Image PNG illisible.',keep=[b.subarray(0,8)];let at=8,size=null
  check(Buffer.isBuffer(b)&&b.length>57&&b.toString('hex',0,8)==='89504e470d0a1a0a',bad)
  while(at+12<=b.length){
    const n=b.readUInt32BE(at),type=b.toString('latin1',at+4,at+8),end=at+12+n;check(end<=b.length,bad)
    if(type==='IHDR'){check(n===13&&!size,bad);size={width:b.readUInt32BE(at+8),height:b.readUInt32BE(at+12)}}
    if(['IHDR','PLTE','tRNS','IDAT','IEND'].includes(type))keep.push(b.subarray(at,end))
    if(type==='IEND'){check(size?.width&&size.height,bad);return {bytes:Buffer.concat(keep),...size}}
    at=end
  }
  check(false,bad)
}

// MP4 ou MOV · seuls les octets d’image et de son restent. Les pistes de données (trajet du drone, capteurs du téléphone) et les
// fiches d’information sont remplacées par des zéros, sans déplacer un octet : la vidéo reste lisible.
export function cleanVideo(source){
  const bad='Vidéo illisible. Réexportez-la en MP4.';check(Buffer.isBuffer(source)&&source.length>64&&source.toString('latin1',4,8)==='ftyp',bad)
  const b=Buffer.from(source)
  function boxes(from,to){
    const out=[];let at=from
    while(at<to){
      check(at+8<=to,bad);let n=b.readUInt32BE(at),head=8;const type=b.toString('latin1',at+4,at+8)
      if(n===1){check(at+16<=to,bad);n=Number(b.readBigUInt64BE(at+8));head=16}else if(n===0)n=to-at
      check(n>=head&&at+n<=to,bad);out.push({type,at,body:at+head,end:at+n});at+=n;check(out.length<20000,bad)
    }
    return out
  }
  const blank=x=>{b.write('free',x.at+4,'latin1');b.fill(0,x.body,x.end)}
  const top=boxes(0,b.length),moov=top.filter(x=>x.type==='moov'),mdat=top.filter(x=>x.type==='mdat')
  check(!top.some(x=>x.type==='moof'),'Cette vidéo est enregistrée par fragments : ses données de position ne peuvent pas être retirées sûrement. Réexportez-la en MP4.')
  check(moov.length===1&&mdat.length,bad)
  const one=(list,type)=>{const f=list.filter(x=>x.type===type);check(f.length===1,bad);return f[0]},inside=x=>boxes(x.body,x.end),used=[];let pictures=0
  // Emplacement des blocs d’une piste · stsc, stsz et stco (ou co64).
  function spans(stbl){
    const all=inside(stbl),sc=one(all,'stsc'),sz=one(all,'stsz'),co=all.find(x=>['stco','co64'].includes(x.type));check(co,bad)
    const u=p=>{check(p+4<=b.length,bad);return b.readUInt32BE(p)},wide=co.type==='co64',chunks=u(co.body+4),fixed=u(sz.body+4),samples=u(sz.body+8),runs=u(sc.body+4)
    check(co.body+8+chunks*(wide?8:4)<=co.end&&sc.body+8+runs*12<=sc.end&&(fixed||sz.body+12+samples*4<=sz.end),bad)
    let run=0,sample=0
    for(let c=1;c<=chunks&&sample<samples;c++){
      while(run+1<runs&&u(sc.body+8+(run+1)*12)<=c)run++
      const per=u(sc.body+8+run*12+4),count=Math.min(per,samples-sample);let size=0;check(per,bad)
      if(fixed)size=fixed*count;else for(let i=0;i<count;i++)size+=u(sz.body+12+(sample+i)*4)
      sample+=count
      const p=co.body+8+(c-1)*(wide?8:4),from=wide?Number(b.readBigUInt64BE(p)):u(p);check(from+size<=b.length,bad);used.push([from,from+size])
    }
  }
  const SAFE={moov:['mvhd','trak','iods'],trak:['tkhd','edts','mdia','tapt'],mdia:['mdhd','hdlr','minf'],minf:['vmhd','smhd','hdlr','dinf','stbl','gmhd'],stbl:null}
  function tidy(box){for(const x of inside(box)){if(SAFE[box.type]&&!SAFE[box.type].includes(x.type))blank(x);else if(['mdia','minf'].includes(x.type))tidy(x)}}
  for(const x of inside(moov[0])){
    if(!SAFE.moov.includes(x.type)){blank(x);continue}
    if(x.type!=='trak')continue
    const mdia=one(inside(x),'mdia'),parts=inside(mdia),kind=b.toString('latin1',one(parts,'hdlr').body+8,one(parts,'hdlr').body+12)
    if(!['vide','soun'].includes(kind)){blank(x);continue}
    if(kind==='vide')pictures++
    spans(one(inside(one(parts,'minf')),'stbl'));tidy(x)
  }
  check(pictures,'Aucune image dans cette vidéo.')
  for(const x of top)if(!['ftyp','moov','mdat'].includes(x.type))blank(x)
  used.sort((a,c)=>a[0]-c[0])
  for(const x of mdat){let at=x.body;for(const [from,to] of used){if(to<=at||from>=x.end)continue;if(from>at)b.fill(0,at,from);at=Math.max(at,to)}if(at<x.end)b.fill(0,at,x.end)}
  return {bytes:b}
}
