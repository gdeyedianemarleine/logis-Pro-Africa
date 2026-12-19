// Les calculs se font en centièmes de m², les prix arrondis au franc par lot.
;(() => {
  function hundredths(value) {
    const n=Math.round(value*100)
    if(!Number.isFinite(value)||value<0||!Number.isSafeInteger(n)||Math.abs(value*100-n)>1e-6)
      throw Error('Utilisez des valeurs positives ou nulles avec deux décimales au maximum.')
    return n
  }
  const prorata=(value,rate,base)=>Number((BigInt(value)*BigInt(rate)+BigInt(base)/2n)/BigInt(base))
  function simulate(available,{road,facilities,green,area,price,share,assigned}) {
    const total=hundredths(available), unit=hundredths(area)
    const rest=total-hundredths(road)-hundredths(facilities)-hundredths(green)
    if(!total||!unit)throw Error('Indiquez une superficie de lot supérieure à zéro.')
    if(rest<0)throw Error('Les réserves dépassent la surface disponible.')
    if(!Number.isSafeInteger(price)||price<0)throw Error('Le prix au m² doit être un nombre entier de FCFA.')
    const quota=hundredths(share)
    if(quota>10000)throw Error('La part doit être comprise entre 0 et 100 %.')
    const count=Number(BigInt(rest)/BigInt(unit))
    const first=assigned===null?prorata(count,quota,10000):assigned
    if(!Number.isSafeInteger(first)||first<0||first>count)throw Error('Attribuez entre 0 et '+count+' lots au premier partenaire.')
    const perLot=prorata(unit,price,100), value=perLot*count
    if(!Number.isSafeInteger(value)||!Number.isSafeInteger(perLot))throw Error('Montant trop élevé pour une estimation fiable.')
    const target=prorata(value,quota,10000)
    const partner=(lots,expected)=>({lots,expected,value:lots*perLot,delta:lots*perLot-expected})
    return {count,area,perLot,value,sellable:count*unit/100,remainder:(rest%unit)/100,
      yieldPercent:prorata(count*unit,10000,total)/100,
      partners:[partner(first,target),partner(count-first,value-target)]}
  }
  function preview(plan,start=0) {
    const rows=[]
    for(let i=start;i<Math.min(plan.count,start+10);i++)
      rows.push({number:i+1,partner:i<plan.partners[0].lots?0:1,area:plan.area,value:plan.perLot})
    return rows
  }
  window.landSimulation={simulate,preview}
  window.openLandSimulation=(project,remainingArea)=>{
    if(!(remainingArea>0))return toast('Aucune surface à découper.','error')
    const m2=n=>n.toLocaleString('fr-FR')+' m²'
    const input=(name,label,value,step='0.01')=>`<label>${label}<input type="number" name="${name}" min="0" step="${step}" value="${value}"></label>`
    const scenario=(letter,size)=>`<section style="min-width:0" data-scenario="${letter}">
      <h3>Scénario ${letter}</h3>
      <div class="g-form">
        ${input('area','Surface par lot (m²)',Math.min(size,remainingArea))}
        ${input('price','Prix au m² (FCFA)',0,1)}
        ${input('road','Voirie (m²)',0)}
        ${input('facilities','Équipements (m²)',0)}
        ${input('green','Espaces verts (m²)',0)}
        ${input('assigned','Lots A · vide = auto','',1)}
      </div>
      <div data-result aria-live="polite"></div>
    </section>`
    const box=modal('Simuler un découpage · '+project.name,`
      <p>Simulation sur les <strong>${m2(remainingArea)}</strong> non découpés. Les lots existants sont exclus. Aucune création ni réservation ne sera enregistrée.</p>
      <div class="g-form">
        <label>Partenaire A<input name="first" maxlength="70" placeholder="Partenaire A"></label>
        <label>Partenaire B<input name="second" maxlength="70" placeholder="Partenaire B"></label>
        ${input('share','Part de A (%)',50)}
        <p data-share></p>
      </div>
      <div style="display:grid;gap:22px;grid-template-columns:repeat(auto-fit,minmax(min(100%,350px),1fr))">
        ${scenario('A',300)}${scenario('B',500)}
      </div>
      <p class="g-hint">Le rendement est la part de la surface non découpée transformée en lots entiers. L’écart mesure la valeur attribuée moins la part prévue. Le calcul ne vérifie ni la géométrie ni les règles d’urbanisme.</p>
      <div class="g-actions"><button type="button" class="g-btn" data-back>Retour au lotissement</button></div>`,930)
    const field=(root,key)=>root.querySelector('[name="'+key+'"]')
    const draw=()=>{
      const names=['first','second'].map((k,i)=>esc(field(box,k).value.trim()||'Partenaire '+(i?'B':'A')))
      const share=field(box,'share').valueAsNumber
      box.querySelector('[data-share]').textContent=share>=0&&share<=100?'Part de B · '+(100-share).toLocaleString('fr-FR',{maximumFractionDigits:2})+' %':''
      for(const section of box.querySelectorAll('[data-scenario]')){
        const result=section.querySelector('[data-result]')
        const options={share}
        for(const input of section.querySelectorAll('input'))
          options[input.name]=input.name==='assigned'&&!input.value&&!input.validity.badInput?null:input.valueAsNumber
        let plan
        try{plan=simulate(remainingArea,options)}
        catch(err){result.innerHTML='<p class="g-error">'+esc(err.message)+'</p>';continue}
        const {count,sellable,yieldPercent,remainder,value,partners}=plan
        result.innerHTML=`<p><strong>${count} lots · ${m2(sellable)} vendables</strong><br>
          Rendement · ${yieldPercent.toLocaleString('fr-FR')} %<br>
          Surface non affectée · ${m2(remainder)}<br>Valeur estimée · ${money(value)}</p>
          ${partners.map((p,i)=>`<p style="overflow-wrap:anywhere"><strong>${names[i]}</strong> · ${p.lots} lots<br>
            Prévu · ${money(p.expected)}<br>Attribué · ${money(p.value)}<br>Écart · ${p.delta>0?'+':''}${money(p.delta)}</p>`).join('')}
          ${count?'<details><summary>Aperçu des lots simulés</summary><div data-preview></div></details>':''}`
        if(!count)continue
        const slot=result.querySelector('[data-preview]')
        const renderPage=start=>{
          slot.innerHTML=preview(plan,start).map(l=>`<p style="overflow-wrap:anywhere">Lot fictif ${l.number} · ${names[l.partner]} · ${m2(l.area)} · ${money(l.value)}</p>`).join('')+
            `<div class="g-actions"><button type="button" class="g-btn" ${start?'':'disabled'}>Précédent</button>
              <button type="button" class="g-btn" ${start+10<count?'':'disabled'}>Suivant</button></div>`
          const [prev,next]=slot.querySelectorAll('button')
          prev.onclick=()=>renderPage(start-10)
          next.onclick=()=>renderPage(start+10)
        }
        renderPage(0)
      }
    }
    box.querySelectorAll('input').forEach(input=>input.oninput=draw)
    box.querySelector('[data-back]').onclick=()=>showRecord('developments',project.id)
    draw()
  }
})()
