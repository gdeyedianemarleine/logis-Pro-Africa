// Modèle commun au formulaire, à l’API et à la préparation des fusions.
// Les équipements et les pièces de service ne comptent pas comme pièces principales.
;(() => {
  const types=['Appartement','Villa','Studio','Chambre salon','Chambre','Commerce','Maison','Immeuble','Villa duplex','Villa triplex','Duplex','Triplex']
  // Même classification que les contrats et le simulateur des frais d’entrée.
  const residential=types.filter(x=>x!=='Commerce')
  const labels={
    rooms:'Pièces principales',salons:'Salons',bedrooms:'Chambres',kitchens:'Cuisines',bathrooms:'Douches / salles d’eau',
    toilets:'WC séparés',terraces:'Terrasses',frontYards:'Cours avant',backYards:'Cours arrière',garages:'Garages',gardens:'Jardins',pools:'Piscines'
  }
  const exteriors=['frontYards','backYards','garages','gardens','pools']
  const fixed={
    Studio:{rooms:1,bedrooms:0,salons:0,kitchens:1,bathrooms:1},
    Chambre:{rooms:1,bedrooms:1,salons:0},
    'Chambre salon':{rooms:2,bedrooms:1,salons:1}
  }
  const preset=type=>Object.hasOwn(fixed,type)?{...fixed[type]}:{}
  const multiple=type=>types.includes(type)&&!Object.hasOwn(fixed,type)&&type!=='Commerce'
  const minimum=type=>multiple(type)||type==='Chambre salon'?2:1
  const empty=n=>n==null||typeof n==='string'&&!n.trim()
  function prepare(source){
    const row={...source},errors=[]
    const {type}=row
    if(!types.includes(type))errors.push('Sélectionnez un type de bien reconnu.')
    for(const [name,label] of Object.entries(labels)){
      const value=row[name]
      if(empty(value)){delete row[name];continue}
      if(typeof value==='string'&&/^\d+$/.test(value.trim()))row[name]=Number(value)
      if(!Number.isSafeInteger(row[name])||row[name]<0)errors.push(label+' · saisissez un nombre entier positif ou nul.')
    }
    if(errors.length)return {row,errors}
    // Des clients antérieurs envoyaient le cumul des pièces pour une série de studios.
    if(type==='Studio'&&Number(row.unitCount)>1&&row.rooms===Number(row.unitCount)&&row.bedrooms==null&&row.salons==null)row.rooms=1
    for(const [name,n] of Object.entries(preset(type))){
      if(row[name]!=null&&row[name]!==n)errors.push(type+' · '+labels[name]+' · nombre attendu '+n+'.')
      row[name]=n
    }
    if(type==='Studio'&&row.terraces>1)errors.push('Un studio peut avoir au maximum une terrasse.')
    if(multiple(type)){
      row.rooms??=(row.salons??1)+(row.bedrooms??1)
      row.salons??=row.bedrooms==null?1:row.rooms-row.bedrooms
      row.bedrooms??=row.rooms-row.salons
      if(!Number.isSafeInteger(row.rooms)||row.bedrooms<1||row.salons<1||row.bedrooms+row.salons!==row.rooms)
        errors.push('Le total des pièces doit correspondre aux chambres et salons, avec au moins un de chaque.')
    }
    row.rooms??=minimum(type)
    if(row.rooms<minimum(type))errors.push('Ce type de bien requiert au moins '+minimum(type)+' pièce(s).')
    return {row,errors}
  }
  function normalize(source){return prepare(source).row}
  function validate(source){return prepare(source).errors}
  function summary(source){
    const {type,rooms,bedrooms,salons}=normalize(source)
    const total=rooms+' pièce'+(rooms===1?'':'s')
    if(type==='Studio'||type==='Chambre')return type+' · '+total
    if(type==='Commerce'||!types.includes(type))return total
    const name=bedrooms===1?'Chambre':bedrooms+' chambres'
    return total+' · '+name+(salons===1?' salon':' et '+salons+' salons')
  }
  function mergeType(a,b,explicit){
    if(explicit)return explicit
    return a.type===b.type&&Object.hasOwn(fixed,a.type)?'Appartement':a.type
  }
  globalThis.propertyLayout={types,residential,labels,exteriors,preset,multiple,minimum,prepare,normalize,validate,summary,mergeType}
})()
