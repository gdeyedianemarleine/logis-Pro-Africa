// Petits documents PDF produits par le serveur : une police standard, du texte et des filets. Aucune dépendance.
const WIN={'€':128,'‚':130,'„':132,'…':133,'Š':138,'Œ':140,'Ž':142,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,'—':151,'™':153,'š':154,'œ':156,'ž':158,'Ÿ':159,'\u202f':160}
// Largeurs Helvetica des caractères 32 à 126, en millièmes de corps.
const W=[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584]
const bytes=s=>[...String(s??'').normalize('NFC')].map(c=>{const n=c.codePointAt(0);return WIN[c]??(n<256&&n>=32&&!(n>126&&n<160)?n:63)})
const wide=(s,size)=>bytes(s).reduce((n,b)=>n+(W[b-32]??(b===160?278:b>191&&b<223?700:556)),0)*size/1000*1.02
const raw=s=>'('+bytes(s).map(b=>b===40||b===41||b===92?'\\'+String.fromCharCode(b):String.fromCharCode(b)).join('')+')'
function wrap(s,size,max){
  const out=[]
  for(const para of String(s??'').split('\n')){
    let line=''
    for(let word of para.split(' ')){
      while(wide(word,size)>max){let n=word.length;while(n>1&&wide(word.slice(0,n),size)>max)n--;if(line){out.push(line);line=''}out.push(word.slice(0,n));word=word.slice(n)}
      const next=line?line+' '+word:word
      if(wide(next,size)>max){out.push(line);line=word}else line=next
    }
    out.push(line)
  }
  return out
}
// blocks : {h1}, {h2}, {p}, {small}, {facts:[[nom,valeur]]}, {table:{head,rows,widths}}, {gap}
export function pdf(title,blocks){
  const L=50,R=545,pages=[];let cur,y
  const page=()=>{cur=[];pages.push(cur);y=790},need=h=>{if(y-h<50)page()}
  const put=(s,x,size,bold,right)=>cur.push(`BT /${bold?'B':'F'} ${size} Tf 1 0 0 1 ${(right?x-wide(s,size)*(bold?1.05:1):x).toFixed(2)} ${y.toFixed(2)} Tm ${raw(s)} Tj ET`)
  const rule=()=>cur.push(`0.75 G 0.6 w ${L} ${(y-4).toFixed(2)} m ${R} ${(y-4).toFixed(2)} l S 0 G`)
  const para=(s,size,bold,lead=1.4)=>{for(const l of wrap(s,size,(R-L)/(bold?1.05:1))){need(size*lead);y-=size*lead;put(l,L,size,bold)}}
  page()
  for(const b of blocks){
    if(b.h1){para(b.h1,18,true);y-=6}
    else if(b.h2){need(44);y-=10;para(b.h2,12,true);y-=2}
    else if(b.p!==undefined)para(b.p,10.5)
    else if(b.small!==undefined)para(b.small,8.5)
    else if(b.gap)y-=b.gap
    else if(b.facts)for(const [k,v] of b.facts){
      const lines=wrap(v,10.5,300);need(lines.length*15+6)
      lines.forEach((l,i)=>{y-=15;if(!i)put(k,L,10.5);put(l,R,10.5,true,true)});rule();y-=3
    }
    else if(b.table){
      const {head,rows,widths}=b.table,N=/^-?[\d\s\u00a0\u202f]+( FCFA)?$/,numeric=head.map((_,i)=>i>0&&rows.length>0&&rows.every(r=>N.test(r[i]))),total=widths.reduce((a,c)=>a+c,0),xs=[];let at=L;for(const w of widths){xs.push(at);at+=w/total*(R-L)}
      const row=(cells,bold)=>{
        const cols=cells.map((c,i)=>wrap(c,9,((widths[i]/total*(R-L))-8)/(bold?1.05:1))),h=Math.max(...cols.map(c=>c.length))*12+6
        if(y-h<50){page();if(!bold)row(head,true)}
        const top=y;cols.forEach((lines,i)=>{y=top;for(const l of lines){y-=12;put(l,numeric[i]?(xs[i+1]??R)-8:xs[i],9,bold,numeric[i])}});y=top-h+3;rule();y-=3
      }
      row(head,true);for(const r of rows)row(r)
    }
  }
  const n=pages.length,objects=['<</Type/Catalog/Pages 2 0 R/Lang(fr)>>','<</Type/Pages/Count '+n+'/Kids['+pages.map((_,i)=>(5+i*2)+' 0 R').join(' ')+']>>',
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>','<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>']
  pages.forEach((p,i)=>{
    const s=p.join('\n')+`\nBT /F 8 Tf 1 0 0 1 ${L} 28 Tm ${raw(title+' · page '+(i+1)+' sur '+n)} Tj ET`
    objects.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F 3 0 R/B 4 0 R>>>>/Contents ${6+i*2} 0 R>>`,`<</Length ${s.length}>>\nstream\n${s}\nendstream`)
  })
  objects.push('<</Title '+raw(title)+'/Producer(LOGIS PRO AFRICA)>>')
  let out='%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';const at=[]
  objects.forEach((o,i)=>{at.push(out.length);out+=(i+1)+' 0 obj\n'+o+'\nendobj\n'})
  const x=out.length
  return Buffer.from(out+`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${at.map(a=>String(a).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<</Size ${objects.length+1}/Root 1 0 R/Info ${objects.length} 0 R>>\nstartxref\n${x}\n%%EOF`,'latin1')
}
