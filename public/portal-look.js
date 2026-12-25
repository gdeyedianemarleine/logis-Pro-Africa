// Identité visuelle des pages externes · contraste mesuré selon les WCAG, même calcul à l’écran et sur le serveur.
;(()=>{
  const HEX=/^#[0-9a-f]{6}$/i
  const light=hex=>{const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b}
  const contrast=(a,b='#ffffff')=>{const [x,y]=[light(a),light(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05)}
  // Le texte des boutons et du bandeau est blanc : 4,5 pour 1 au minimum.
  const readable=hex=>HEX.test(hex||'')&&contrast(hex)>=4.5
  // Même teinte, assombrie juste assez pour rester lisible.
  function nearest(hex){
    let [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),out=hex
    for(let i=0;i<60&&!readable(out);i++){[r,g,b]=[r,g,b].map(v=>v*.95);out='#'+[r,g,b].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('')}
    return out
  }
  // Applique le logo et la couleur reçus du serveur. Le logo est une image, jamais du SVG ni du code.
  function apply(look,name){
    const root=document.documentElement,top=document.querySelector('.top');if(!top)return
    if(look?.couleur&&readable(look.couleur)){root.style.setProperty('--brand',look.couleur);top.style.background=look.couleur}
    let img=top.querySelector('img')
    if(look?.logo&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(look.logo)){if(!img){img=new Image();img.className='logo';top.prepend(img)}img.src=look.logo;img.alt=name?'Logo '+name:''}
    else img?.remove()
  }
  globalThis.portalLook=Object.freeze({contrast,readable,nearest,apply,HEX})
})()
