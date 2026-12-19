// Vue en lecture seule. Ne superpose jamais des repères locaux sans origine commune.
;(()=>{
 function collect(report,project){
   const layers=new Map()
   let excluded=0
   for(const kind of ['approved','indicative'])for(const {lot,file} of report.groups[kind]){
     if(lot.developmentId!==project.id)continue
     const d=file.details
     if(!project.planVersion||d.plan!==project.planVersion){excluded++;continue}
     let parsed
     try{parsed=surveyTools.parseMetric(d.crs,d.points)}catch{excluded++;continue}
     if(parsed.crs==='LOCAL M'){excluded++;continue}
     const crs=parsed.crs.replace(/^UTM (\d+)N$/,'EPSG:326$1')
     if(!layers.has(crs))layers.set(crs,[])
     layers.get(crs).push({lot,ring:parsed.ring,kind})
   }
   return {layers,excluded}
 }
 function mount(root,report,project){
   root.replaceChildren()
   if(!project)return
   const box=document.createElement('details')
   box.innerHTML='<summary>Plan des lots enregistrés</summary><div class="parcel-body"></div>'
   root.append(box)
   box.ontoggle=()=>{
     if(!box.open||box.dataset.ready)return
     box.dataset.ready='1'
     const body=box.querySelector('.parcel-body')
     const {layers,excluded}=collect(report,project)
     const note=document.createElement('p')
     note.textContent='Plan '+(project.planVersion||'non renseigné')+' · '+excluded+' tracé(s) écarté(s) pour version ou projection incompatible. '+(layers.size?'Affichage indicatif des relevés du registre.':'Aucun tracé compatible. Utilisez un plan actif avec des bornes UTM en mètres.')
     body.append(note)
     if(!layers.size)return
     const select=document.createElement('select')
     select.setAttribute('aria-label','Système de coordonnées du plan')
     for(const crs of layers.keys())select.add(new Option(crs,crs))
     const search=document.createElement('input')
     search.type='search'
     search.placeholder='Numéro de lot ou îlot'
     search.setAttribute('aria-label',search.placeholder)
     const canvas=document.createElement('div'),list=document.createElement('div')
     list.setAttribute('aria-live','polite')
     body.append(select,search,canvas,list)
     function draw(){
       const q=search.value.toLocaleLowerCase('fr').trim()
       const rows=layers.get(select.value).filter(({lot})=>[lot.number,lot.blockCode].some(v=>String(v??'').toLocaleLowerCase('fr').includes(q)))
       list.replaceChildren()
       if(!rows.length||rows.length>500){
         canvas.textContent=rows.length?'Plus de 500 contours. Précisez le lot ou l’îlot pour afficher le plan.':'Aucun lot correspondant.'
         return
       }
       let left=Infinity,top=-Infinity,right=-Infinity,bottom=Infinity
       for(const {ring} of rows)for(const [x,y] of ring){
         left=Math.min(left,x);right=Math.max(right,x);top=Math.max(top,y);bottom=Math.min(bottom,y)
       }
       const scale=Math.min(660/(right-left),320/(top-bottom))
       const x0=(700-(right-left)*scale)/2,y0=(360-(top-bottom)*scale)/2
       canvas.innerHTML='<svg viewBox="0 0 700 360" aria-label="Contours des lots, nord en haut" role="img">'+
         rows.map(({ring,kind})=>'<polygon class="parcel-'+kind+'" points="'+ring.map(([x,y])=>[x0+(x-left)*scale,y0+(top-y)*scale].join(',')).join(' ')+'"/>').join('')+
         '</svg><small>Nord en haut · Vert plein pour les tracés visés, ocre pointillé pour les tracés indicatifs. Cliquez sur une limite pour afficher les lots voisins.</small>'
       // N’afficher un numéro qu’à l’intérieur d’un lot suffisamment large.
       const occupied=[]
       for(const {lot,ring} of rows){
         const vertices=ring.slice(0,-1)
         const center=[0,1].map(k=>vertices.reduce((n,v)=>n+v[k],0)/vertices.length)
         const x=x0+(center[0]-left)*scale,y=y0+(top-center[1])*scale
         const label='Lot '+lot.number,half=label.length*4.8
         if(label.length>18||occupied.some(o=>Math.abs(o.x-x)<half+o.half&&Math.abs(o.y-y)<22))continue
         if([0,-half,half].some(dx=>surveyTools.proximity([center[0]+dx/scale,center[1]],ring)>0))continue
         const text=document.createElementNS('http://www.w3.org/2000/svg','text')
         text.setAttribute('x',x);text.setAttribute('y',y+5);text.setAttribute('text-anchor','middle')
         text.textContent=label
         canvas.querySelector('svg').append(text)
         occupied.push({x,y,half})
       }
       function present(matches){
         list.replaceChildren()
         const info=document.createElement('p')
         info.textContent=matches.length+' lot(s) sélectionné(s)'
         list.append(info)
         for(const {lot,kind} of matches){
           const button=document.createElement('button')
           button.type='button';button.className='btn'
           button.textContent=(lot.blockCode?'Îlot '+lot.blockCode+' · ':'')+'Lot '+lot.number+' · '+(kind==='approved'?'Visé':'Indicatif')
           button.dataset.lot=lot.id
           list.append(button)
         }
       }
       const svg=canvas.querySelector('svg')
       svg.onclick=event=>{
         const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse())
         const coord=[left+(point.x-x0)/scale,top-(point.y-y0)/scale]
         present(rows.filter(({ring})=>surveyTools.proximity(coord,ring)<=2/scale))
       }
       present(rows)
     }
     search.oninput=select.onchange=draw
     draw()
   }
 }
 globalThis.parcelView={mount,collect}
})()
