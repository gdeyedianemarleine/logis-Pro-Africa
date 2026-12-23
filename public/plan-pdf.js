// PDF vectoriel d’une feuille de plan · dimensions exactes du A4 au A0, sans réglage d’imprimante.
;(()=>{
  const MM=72/25.4,f=n=>(Math.round(n*1e4)/1e4).toString().replace(/e-\d+$/,'')
  // Caractères de Windows-1252 au-delà du latin de base.
  const EXTRA={'€':128,'‚':130,'„':132,'…':133,'‰':137,'Š':138,'‹':139,'Œ':140,'Ž':142,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,'—':151,'™':153,'š':154,'›':155,'œ':156,'ž':158,'Ÿ':159,'\u202f':32,'\u00a0':32,'−':45,'≈':126}
  const bytes=s=>Array.from(String(s).normalize('NFC'),c=>{const n=c.codePointAt(0);return EXTRA[c]||(n>=32&&n<256&&!(n>126&&n<160)?n:63)})
  const hex=s=>'<'+bytes(s).map(b=>b.toString(16).padStart(2,'0')).join('')+'>'
  const rgb=c=>{const m=/rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?\)/.exec(c||'');return !m||m[4]==='0'?null:m.slice(1,4).map(n=>f(n/255)).join(' ')}
  // Tracés utilisés par la feuille : M, L, H, V, Z, absolus ou relatifs.
  function trace(d){
    let x=0,y=0,sx=0,sy=0,out='',cmd=''
    const t=d.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi)||[]
    for(let i=0;i<t.length;){
      if(/[a-z]/i.test(t[i])){cmd=t[i++];if(/z/i.test(cmd)){out+='h ';x=sx;y=sy;continue}}
      const rel=cmd===cmd.toLowerCase(),k=cmd.toUpperCase(),n=()=>{const v=Number(t[i++]);if(!Number.isFinite(v))throw Error('Tracé non pris en charge dans le PDF.');return v}
      if(k==='M'||k==='L'){const a=n(),b=n();x=rel?x+a:a;y=rel?y+b:b;out+=f(x)+' '+f(y)+(k==='M'?' m ':' l ');if(k==='M'){sx=x;sy=y;cmd=rel?'l':'L'}}
      else if(k==='H'){const a=n();x=rel?x+a:a;out+=f(x)+' '+f(y)+' l '}
      else if(k==='V'){const a=n();y=rel?y+a:a;out+=f(x)+' '+f(y)+' l '}
      else throw Error('Tracé non pris en charge dans le PDF.')
    }
    return out
  }
  const circle=(x,y,r)=>{const k=.5522848*r,p=(...a)=>a.map(f).join(' ');return `${p(x+r,y)} m ${p(x+r,y+k,x+k,y+r,x,y+r)} c ${p(x-k,y+r,x-r,y+k,x-r,y)} c ${p(x-r,y-k,x-k,y-r,x,y-r)} c ${p(x+k,y-r,x+r,y-k,x+r,y)} c h `}
  // Une image est aplatie sur fond blanc puis placée en JPEG.
  async function picture(href){
    const img=new Image();img.src=href;await img.decode()
    const k=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k))
    const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height)
    return {w:c.width,h:c.height,data:atob(c.toDataURL('image/jpeg',.92).split(',')[1])}
  }
  async function page(svg,W,H,images,states){
    const root=svg.getScreenCTM().inverse(),out=[f(MM)+' 0 0 '+f(-MM)+' 0 '+f(H*MM)+' cm','1 J 1 j']
    for(const el of svg.querySelectorAll('path,rect,circle,text,image')){
      if(el.closest('clipPath,defs'))continue
      const css=getComputedStyle(el);if(css.display==='none'||css.visibility==='hidden')continue
      const m=root.multiply(el.getScreenCTM()),n=k=>+el.getAttribute(k)||0,at=['a','b','c','d','e','f'].map(k=>f(m[k])).join(' ')
      const fill=css.fill==='none'?null:rgb(css.fill),stroke=css.stroke==='none'?null:rgb(css.stroke),alpha=Math.round(+css.fillOpacity*100)/100
      out.push('q',at+' cm');if(alpha<1){states.add(alpha);out.push('/A'+Math.round(alpha*100)+' gs')}
      if(el.tagName==='image'){
        const p=await picture(el.getAttribute('href')),k=Math.min(n('width')/p.w,n('height')/p.h),w=p.w*k,h=p.h*k;images.push(p)
        out.push(`${f(w)} 0 0 ${f(-h)} ${f(n('x')+(n('width')-w)/2)} ${f(n('y')+(n('height')+h)/2)} cm /I${images.length} Do`)
      }else if(el.tagName==='text'){
        const size=parseFloat(css.fontSize),text=el.textContent;if(text.trim()){
          // La police du PDF est mise à la largeur mesurée à l’écran : aucun texte ne déborde de sa case.
          const box=el.getComputedTextLength(),x=n('x')-({middle:box/2,end:box}[css.textAnchor]||0),y=n('y')+(css.dominantBaseline==='middle'?size*.32:0),bold=+css.fontWeight>=600,style=(bold?'B':'')+(css.fontStyle==='italic'&&!bold?'O':'')||'R',c=measure(text,bold,size),z=c?box/c*100:100
          const put=mode=>`BT /${style} ${f(size)} Tf ${f(z)} Tz ${mode} Tr 1 0 0 -1 ${f(x)} ${f(y)} Tm ${hex(text)} Tj ET`
          if(stroke&&parseFloat(css.strokeWidth)>0)out.push(stroke+' RG '+f(parseFloat(css.strokeWidth))+' w '+put(1))
          if(fill)out.push(fill+' rg '+put(0))
        }
      }else{
        const d=el.tagName==='path'?trace(el.getAttribute('d')||''):el.tagName==='rect'?`${f(n('x'))} ${f(n('y'))} ${f(n('width'))} ${f(n('height'))} re `:circle(n('cx'),n('cy'),n('r'))
        const dash=css.strokeDasharray==='none'?[]:css.strokeDasharray.split(/[ ,]+/).map(parseFloat)
        if(fill||stroke)out.push((fill?fill+' rg ':'')+(stroke?stroke+' RG '+f(parseFloat(css.strokeWidth))+' w ['+dash.map(f).join(' ')+'] 0 d ':'')+d+(fill&&stroke?'B':fill?'f':'S'))
      }
      out.push('Q')
    }
    return out.join('\n')
  }
  let pen=null
  const measure=(text,bold,size)=>{pen??=document.createElement('canvas').getContext('2d');pen.font=(bold?'700 ':'400 ')+'100px Helvetica,Arial,"Liberation Sans",sans-serif';return pen.measureText(text).width*size/100}
  const raw=s=>Uint8Array.from(s,c=>c.charCodeAt(0))
  async function make(svg,W,H,title='Plan'){
    if(!svg?.isConnected)throw Error('Affichez d’abord le plan.')
    const images=[],states=new Set(),body=await page(svg,W,H,images,states),packed=fflate.zlibSync(fflate.strToU8(body),{level:6}),parts=[],offsets=[];let size=0
    const add=x=>{const b=typeof x==='string'?raw(x):x;parts.push(b);size+=b.length},obj=(n,head,data)=>{offsets[n]=size;add(n+' 0 obj\n'+head);if(data){add('\nstream\n');add(data);add('\nendstream')}add('\nendobj\n')}
    const name='<FEFF'+Array.from({length:title.length},(_,i)=>title.charCodeAt(i).toString(16).padStart(4,'0')).join('')+'>',font=(n,b)=>obj(n,`<</Type/Font/Subtype/Type1/BaseFont/${b}/Encoding/WinAnsiEncoding>>`),first=9
    add('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')
    obj(1,'<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>');obj(2,'<</Type/Pages/Kids[3 0 R]/Count 1>>')
    obj(3,`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${f(W*MM)} ${f(H*MM)}]/Contents 4 0 R/Resources<</Font<</R 5 0 R/B 6 0 R/O 7 0 R>>/ExtGState<<${[...states].map(a=>`/A${Math.round(a*100)}<</ca ${a}>>`).join('')}>>/XObject<<${images.map((_,i)=>`/I${i+1} ${first+i} 0 R`).join('')}>>>>>>`)
    obj(4,`<</Length ${packed.length}/Filter/FlateDecode>>`,packed);font(5,'Helvetica');font(6,'Helvetica-Bold');font(7,'Helvetica-Oblique');obj(8,`<</Title ${name}/Producer(LOGIS PRO AFRICA)>>`)
    images.forEach((p,i)=>obj(first+i,`<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.data.length}>>`,raw(p.data)))
    const count=first+images.length,start=size
    add(`xref\n0 ${count}\n0000000000 65535 f \n`+Array.from({length:count-1},(_,i)=>String(offsets[i+1]).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<</Size ${count}/Root 1 0 R/Info 8 0 R>>\nstartxref\n${start}\n%%EOF\n`)
    const all=new Uint8Array(size);let at=0;for(const p of parts){all.set(p,at);at+=p.length}
    return all
  }
  globalThis.planPdf=Object.freeze({make})
})()
