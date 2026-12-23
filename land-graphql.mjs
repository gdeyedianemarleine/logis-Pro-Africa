// GraphQL en lecture seule sur les registres ouverts · mêmes clés, mêmes droits et même quota que /api/v1.
// Sous-ensemble volontaire de la norme : requêtes, alias, arguments, variables, fragments. Pas de mutation, ni d’introspection : le schéma est publié en texte.
import './public/land-core.js'
import './public/land-schema.js'
import {OPEN} from './land-open.mjs'

const {sheets}=globalThis.landSheets
export const LIMITS={size:10000,depth:4,fields:200,cost:20000}
const stop=(text,status=400)=>{throw Object.assign(Error(text),{status,graphql:true})}

// --- Lecture de la requête --------------------------------------------------------------------------
function tokens(text){
  const out=[],re=/[\s,\uFEFF]+|#[^\n\r]*|(\.\.\.|[{}()[\]:!=$@|&])|([A-Za-z_]\w*)|(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)(?![\w.])|("(?:[^"\\\n\r]|\\.)*")/gy
  let at=0,m
  while(at<text.length){
    re.lastIndex=at;m=re.exec(text);if(!m)stop('Caractère inattendu à la position '+at+'.');at=re.lastIndex
    if(m[1])out.push({t:m[1]});else if(m[2])out.push({t:'nom',v:m[2]});else if(m[3])out.push({t:'nombre',v:Number(m[3])});else if(m[4]){let v;try{v=JSON.parse(m[4])}catch{stop('Texte mal écrit.')}out.push({t:'texte',v})}
    if(out.length>4000)stop('Requête trop longue.')
  }
  return out
}
function parse(text){
  const list=tokens(text);let i=0,count=0
  const peek=()=>list[i]?.t,next=t=>{const k=list[i++];if(!k||t&&k.t!==t)stop(k?'« '+(k.v??k.t)+' » inattendu.':'Requête incomplète.');return k},eat=t=>peek()===t&&!!++i,word=()=>next('nom').v
  function value(){
    const k=next();if(k.t==='$')return {ref:word()}
    if(k.t==='nombre'||k.t==='texte')return {is:k.v}
    if(k.t==='nom')return {is:k.v==='true'?true:k.v==='false'?false:k.v==='null'?null:stop('Valeur « '+k.v+' » inconnue.')}
    stop('Valeur inattendue.')
  }
  function type(){if(eat('[')){type();next(']')}else word();eat('!')}
  function fields(level){
    if(level>LIMITS.depth+4)stop('Requête trop imbriquée.')
    next('{');const out=[]
    while(!eat('}')){
      if(++count>LIMITS.fields)stop('Plus de '+LIMITS.fields+' champs demandés.')
      if(eat('...')){if(peek()==='{')out.push({inline:fields(level+1)});else{const n=word();if(n==='on'){const on=word();out.push({inline:fields(level+1),on})}else out.push({spread:n})}continue}
      let name=word(),alias=name;if(eat(':'))name=word()
      if(peek()==='@')stop('Directives non prises en charge.')
      const args={};if(eat('('))while(!eat(')')){const k=word();next(':');if(Object.hasOwn(args,k))stop('Argument répété.');args[k]=value()}
      out.push({name,alias,args,sub:peek()==='{'?fields(level+1):null})
    }
    if(!out.length)stop('Sélection vide.');return out
  }
  const ops=[],parts=new Map()
  while(i<list.length){
    if(peek()==='{'){ops.push({name:null,vars:{},sub:fields(1)});continue}
    const w=word()
    if(w==='fragment'){const n=word();if(word()!=='on')stop('Fragment mal écrit.');const on=word();if(parts.has(n))stop('Fragment répété.');parts.set(n,{on,sub:fields(1)});continue}
    if(w!=='query')stop('Lecture seule : « '+w+' » refusé.')
    const name=peek()==='nom'?word():null,vars={}
    if(eat('('))while(!eat(')')){next('$');const n=word();next(':');type();vars[n]=eat('=')?value().is:undefined}
    ops.push({name,vars,sub:fields(1)})
  }
  return {ops,parts}
}

// --- Exécution ------------------------------------------------------------------------------------------
export function graphql({read,get},key,input){
  if(typeof input?.query!=='string'||!input.query.trim())stop('Champ « query » requis.')
  if(input.query.length>LIMITS.size)stop('Requête de plus de '+LIMITS.size+' caractères.')
  const {ops,parts}=parse(input.query),op=input.operationName?ops.find(o=>o.name===input.operationName):ops.length===1?ops[0]:null
  if(!op)stop('Indiquez l’opération à exécuter.')
  const given=input.variables??{};if(typeof given!=='object'||Array.isArray(given))stop('Variables invalides.')
  const val=v=>{if(!v||!('ref' in v))return v?.is;if(!Object.hasOwn(op.vars,v.ref))stop('Variable $'+v.ref+' non déclarée.');return Object.hasOwn(given,v.ref)?given[v.ref]:op.vars[v.ref]}
  const allowed=s=>key.scope.includes(s)&&OPEN.includes(s)
  let spent=0,lines={},visits=0
  // Fragments remis à plat ; une boucle entre fragments est refusée.
  function flat(sub,on,seen=[]){
    return sub.flatMap(f=>{
      if(++visits>2000)stop('Trop de fragments.')
      if(!f.spread&&!f.inline)return [f]
      const p=f.spread?parts.get(f.spread):{on:f.on||on,sub:f.inline};if(!p)stop('Fragment « '+f.spread+' » absent.');if(p.on!==on)stop('Fragment prévu pour « '+p.on+' ».')
      if(f.spread&&seen.includes(f.spread))stop('Fragments en boucle.')
      return flat(p.sub,on,f.spread?[...seen,f.spread]:seen)
    })
  }
  const unique=list=>{const seen=new Map();for(const f of list){const old=seen.get(f.alias);if(old&&JSON.stringify(old)!==JSON.stringify(f))stop('« '+f.alias+' » demandé deux fois : utilisez un alias.');seen.set(f.alias,f)}return [...seen.values()]}
  // Contrôle complet et coût calculé avant toute lecture.
  function plan(sub,sheet,depth,rows){
    if(depth>LIMITS.depth)stop('Profondeur limitée à '+LIMITS.depth+' niveaux.')
    return unique(flat(sub,sheet)).map(f=>{
      if((spent+=rows)>LIMITS.cost)stop('Requête trop coûteuse : plus de '+LIMITS.cost+' valeurs. Réduisez « limite » ou le nombre de champs.')
      if(Object.keys(f.args).length)stop('« '+f.name+' » ne prend pas d’argument.')
      if(['id','modifie','__typename'].includes(f.name)){if(f.sub)stop('« '+f.name+' » n’a pas de sous-champ.');return {...f,kind:f.name}}
      const col=sheets[sheet].columns.find(c=>c.key===f.name);if(!col)stop('Champ « '+f.name+' » inconnu dans « '+sheet+' ».')
      if(!f.sub)return {...f,kind:'value'}
      if(col.type!=='ref'||!Object.hasOwn(sheets,col.ref)||!OPEN.includes(col.ref))stop('« '+f.name+' » n’a pas de sous-champ.')
      if(!allowed(col.ref))stop('Registre « '+col.ref+' » non autorisé pour cette clé.',403)
      return {...f,kind:'ref',sheet:col.ref,sub:plan(f.sub,col.ref,depth+1,rows)}
    })
  }
  const roots=unique(flat(op.sub,'Query')).map(f=>{
    if(f.name==='__typename')return {...f,kind:'type'}
    if(f.name.startsWith('__'))stop('Introspection fermée : lisez le schéma à /api/v1/graphql-schema.')
    if(!Object.hasOwn(sheets,f.name)||!OPEN.includes(f.name))stop('Registre « '+f.name+' » inconnu.');if(!allowed(f.name))stop('Registre « '+f.name+' » non autorisé pour cette clé.',403)
    if(!f.sub)stop('Choisissez des champs pour « '+f.name+' ».')
    for(const k of Object.keys(f.args))if(!['limite','apres','depuis','id'].includes(k))stop('Argument « '+k+' » inconnu.')
    const limite=val(f.args.limite)??50,apres=val(f.args.apres)??0,depuis=val(f.args.depuis)??null,id=val(f.args.id)??null
    if(!Number.isInteger(limite)||limite<1||limite>500)stop('« limite » de 1 à 500.');if(!Number.isSafeInteger(apres)||apres<0)stop('« apres » invalide.');if(depuis!==null&&(typeof depuis!=='string'||!Number.isFinite(Date.parse(depuis))))stop('« depuis » invalide.');if(id!==null&&(!Number.isSafeInteger(id)||id<1))stop('« id » invalide.')
    const n=id?1:limite;return {...f,kind:'rows',id,query:{limit:id?1:limite,after:id?id-1:apres,since:depuis},sub:plan(f.sub,f.name,2,n)}
  })
  function shape(row,sheet,sub){
    return Object.fromEntries(sub.map(f=>{
      if(f.kind==='__typename')return [f.alias,sheet]
      if(f.kind!=='ref')return [f.alias,row[f.name]??null]
      const target=row[f.name]?get(f.sheet,row[f.name]):null;if(target)lines[f.sheet]=(lines[f.sheet]||0)+1
      return [f.alias,target?shape(target,f.sheet,f.sub):null]
    }))
  }
  const data=Object.fromEntries(roots.map(f=>{
    if(f.kind==='type')return [f.alias,'Query']
    const rows=read(key,f.name,f.query).donnees.filter(r=>!f.id||r.id===f.id);lines[f.name]=(lines[f.name]||0)+rows.length
    return [f.alias,rows.map(r=>shape(r,f.name,f.sub))]
  }))
  return {data,lines,cost:spent}
}

export function schemaText(key){
  const mine=OPEN.filter(k=>key.scope.includes(k)),type=c=>c.type==='bool'?'Boolean':c.type==='ref'?mine.includes(c.ref)?c.ref:'Int':['num','money','coord'].includes(c.type)?'Float':'String'
  return ['# Lecture seule. Profondeur : '+LIMITS.depth+' niveaux. Coût : '+LIMITS.cost+' valeurs par requête. 120 appels par minute et par clé.','# Un lien vers un autre registre se lit aussi sans sous-champ : il rend alors son numéro.','# limite : 1 à 500, 50 par défaut. apres : dernier numéro reçu. depuis : date de modification ISO 8601.','type Query {',...mine.map(k=>'  "'+sheets[k].title.replaceAll('"','')+'"\n  '+k+'(limite: Int = 50, apres: Int = 0, depuis: String, id: Int): ['+k+'!]!'),'}',
    ...mine.map(k=>'type '+k+' {\n  id: Int!\n  modifie: String!\n'+sheets[k].columns.map(c=>'  "'+c.label.replaceAll('"','')+(c.calc?' (calculé)':'')+'"\n  '+c.key+': '+type(c)).join('\n')+'\n}')].join('\n')+'\n'
}
