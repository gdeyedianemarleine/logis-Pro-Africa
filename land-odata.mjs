// Lecture OData 4.0 des registres ouverts, pour les outils d’analyse. Mêmes clés, mêmes droits et même quota que /api/v1.
// Sous-ensemble en lecture seule, annoncé dans $metadata : $select, $filter simple, $orderby id, $top, $skip, $count et pages liées.
import './public/land-core.js'
import './public/land-schema.js'
import {OPEN} from './land-open.mjs'

const {sheets}=globalThis.landSheets,PAGE=1000,MAX=200000
const fail=(status,text)=>{throw Object.assign(Error(text),{status,odata:true})}
const type=c=>c.key==='id'?'Edm.Int64':c.type==='bool'?'Edm.Boolean':c.type==='ref'?'Edm.Int64':['num','money','coord'].includes(c.type)?'Edm.Double':c.type==='date'?'Edm.Date':'Edm.String'
const fields=s=>[{key:'id',is:'Edm.Int64'},{key:'modifie',is:'Edm.DateTimeOffset'},...sheets[s].columns.map(c=>({key:c.key,label:c.label,is:type(c)}))]
// Une valeur calculée d’un autre type que sa colonne est rendue vide plutôt que fausse : l’outil refuserait toute la page.
const day=/^\d{4}-\d\d-\d\d$/,cast={
  'Edm.Int64':v=>Number.isSafeInteger(v)?v:null,'Edm.Double':v=>typeof v==='number'&&Number.isFinite(v)?v:null,'Edm.Boolean':v=>typeof v==='boolean'?v:null,
  'Edm.Date':v=>typeof v==='string'&&day.test(v)?v:null,'Edm.DateTimeOffset':v=>Number.isFinite(Date.parse(v))?new Date(v).toISOString():null,'Edm.String':v=>v===null||v===undefined?null:typeof v==='object'?JSON.stringify(v):String(v)}
const xml=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])

function metadata(mine){
  const no=(term,prop,v)=>`<Annotation Term="Org.OData.Capabilities.V1.${term}"><Record><PropertyValue Property="${prop}" Bool="${v}"/></Record></Annotation>`
  return `<?xml version="1.0" encoding="utf-8"?><edmx:Edmx Version="4.0" xmlns:edmx="http://docs.oasis-open.org/odata/ns/edmx"><edmx:Reference Uri="https://oasis-tcs.github.io/odata-vocabularies/vocabularies/Org.OData.Capabilities.V1.xml"><edmx:Include Namespace="Org.OData.Capabilities.V1"/></edmx:Reference><edmx:Reference Uri="https://oasis-tcs.github.io/odata-vocabularies/vocabularies/Org.OData.Core.V1.xml"><edmx:Include Namespace="Org.OData.Core.V1"/></edmx:Reference><edmx:DataServices><Schema Namespace="LogisPro" xmlns="http://docs.oasis-open.org/odata/ns/edm">${
    mine.map(s=>`<EntityType Name="${s}"><Key><PropertyRef Name="id"/></Key>${fields(s).map(f=>`<Property Name="${f.key}" Type="${f.is}"${['id','modifie'].includes(f.key)?' Nullable="false"':''}${f.is==='Edm.DateTimeOffset'?' Precision="3"':''}>${f.label?`<Annotation Term="Org.OData.Core.V1.Description" String="${xml(f.label)}"/>`:''}</Property>`).join('')}</EntityType>`).join('')
  }<EntityContainer Name="Registres">${mine.map(s=>`<EntitySet Name="${s}" EntityType="LogisPro.${s}">${no('InsertRestrictions','Insertable',false)}${no('UpdateRestrictions','Updatable',false)}${no('DeleteRestrictions','Deletable',false)}${no('ExpandRestrictions','Expandable',false)}${no('SearchRestrictions','Searchable',false)}</EntitySet>`).join('')}</EntityContainer></Schema></edmx:DataServices></edmx:Edmx>`
}
// $filter : comparaisons reliées par « and » ou « or », parenthèses admises. Toute autre fonction est refusée, jamais ignorée.
function filter(text,known){
  if(text.length>4000)fail(400,'$filter trop long.')
  const list=[],re=/\s*(?:([(),])|('(?:[^']|'')*')|(\d{4}-\d\d-\d\dT[\d:.]+(?:Z|[+-]\d\d:\d\d))|(\d{4}-\d\d-\d\d)|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([A-Za-z_]\w*))/gy;let at=0,m
  while(text.slice(at).trim()){re.lastIndex=at;m=re.exec(text);if(!m)fail(400,'$filter illisible.');at=re.lastIndex;list.push(m[1]?{t:m[1]}:m[2]?{t:'v',k:'Edm.String',v:m[2].slice(1,-1).replaceAll("''","'")}:m[3]?{t:'v',k:'Edm.DateTimeOffset',v:Date.parse(m[3])}:m[4]?{t:'v',k:'Edm.Date',v:m[4]}:m[5]?{t:'v',k:'nombre',v:Number(m[5])}:['true','false'].includes(m[6])?{t:'v',k:'Edm.Boolean',v:m[6]==='true'}:m[6]==='null'?{t:'v',k:'null',v:null}:{t:'mot',v:m[6]})}
  let i=0,depth=0;const word=w=>list[i]?.t==='mot'&&list[i].v===w&&!!++i
  const either=()=>{let a=both();while(word('or')){const x=a,y=both();a=r=>x(r)||y(r)}return a},both=()=>{let a=term();while(word('and')){const x=a,y=term();a=r=>x(r)&&y(r)}return a}
  function term(){
    if(++depth>50)fail(400,'$filter trop imbriqué.')
    if(list[i]?.t==='('){i++;const a=either();if(list[i++]?.t!==')')fail(400,'Parenthèse manquante dans $filter.');depth--;return a}
    if(list[i]?.t==='mot'&&list[i+1]?.t==='(')fail(501,'Fonction « '+list[i].v+' » non prise en charge dans $filter.')
    const f=known.get(list[i]?.v),op=list[i+1]?.v,x=list[i+2];if(list[i]?.t!=='mot'||!f)fail(400,'Champ inconnu dans $filter.');if(!['eq','ne','gt','ge','lt','le'].includes(op)||x?.t!=='v')fail(400,'Comparaison attendue dans $filter.')
    const number=['Edm.Int64','Edm.Double'].includes(f.is);if(x.k!=='null'&&!(number?x.k==='nombre':x.k===f.is))fail(400,'Type de valeur incorrect pour « '+f.key+' ».')
    i+=3;depth--;const left=r=>f.is==='Edm.DateTimeOffset'&&r[f.key]!==null?Date.parse(r[f.key]):r[f.key]
    return r=>{const a=left(r);if(op==='eq')return a===x.v;if(op==='ne')return a!==x.v;if(a===null||x.v===null)return false;return op==='gt'?a>x.v:op==='ge'?a>=x.v:op==='lt'?a<x.v:a<=x.v}
  }
  const test=either();if(i!==list.length)fail(400,'$filter illisible.');return test
}
const OPTIONS=['$select','$filter','$orderby','$top','$skip','$count','$skiptoken','$format']
export function odata({key,path,query,base,all}){
  const mine=OPEN.filter(k=>key.scope.includes(k)),head={'OData-Version':'4.0','Cache-Control':'no-store'},root=base+'/api/v1/odata'
  const json=(data,lines=0,sheet='')=>({status:200,headers:{...head,'Content-Type':'application/json;odata.metadata=minimal;charset=utf-8'},body:JSON.stringify(data),lines,sheet})
  if(path.length>2)fail(404,'Ressource introuvable.')
  const at=path[0]||'',format=query.get('$format');if(format&&at!=='$metadata'&&!/^(application\/)?json(;.*)?$/.test(format))fail(406,'Seul le format JSON est rendu.')
  if(!at)return json({'@odata.context':root+'/$metadata',value:mine.map(name=>({name,kind:'EntitySet',url:name}))})
  if(at==='$metadata'&&path.length===1)return {status:200,headers:{...head,'Content-Type':'application/xml;charset=utf-8'},body:metadata(mine),lines:0,sheet:''}
  const one=/^([a-zA-Z0-9_]+)\((?:id=)?(\d{1,15})\)$/.exec(at),name=one?one[1]:at;if(!mine.includes(name))fail(Object.hasOwn(sheets,name)&&OPEN.includes(name)?403:404,'Registre « '+name.slice(0,40)+' » introuvable ou non autorisé pour cette clé.')
  for(const k of query.keys())if(k.startsWith('$')&&!OPTIONS.includes(k))fail(501,'Option « '+k+' » non prise en charge.');else if(k.startsWith('$')&&query.getAll(k).length>1)fail(400,'Option répétée.')
  const list=fields(name),known=new Map(list.map(f=>[f.key,f])),asked=query.get('$select')?.split(',').map(s=>s.trim()).filter(Boolean),pick=!asked||asked.includes('*')?list:asked.map(k=>known.get(k)||fail(400,'Champ « '+k.slice(0,40)+' » inconnu.'))
  const whole=(k,top)=>{const v=query.get(k);if(v===null)return null;if(!/^\d{1,9}$/.test(v)||+v>top)fail(400,'Valeur de '+k+' invalide.');return +v}
  const shape=(r,cols)=>Object.fromEntries(cols.map(f=>[f.key,cast[f.is](r[f.key])]))
  let rows=all(name);if(rows.length>MAX)fail(413,'Registre trop volumineux.')
  const context=root+'/$metadata#'+name+(pick===list?'':'('+pick.map(f=>f.key).join(',')+')')
  if(one){const r=rows.find(x=>x.id===+one[2]);if(!r||path.length>1)fail(404,'Fiche introuvable.');return json({'@odata.context':context+'/$entity',...shape(r,pick)},1,name)}
  rows=rows.map(r=>shape(r,list))
  const f=query.get('$filter');if(f?.trim())rows=rows.filter(filter(f,known))
  if(path.length===2){if(path[1]!=='$count')fail(404,'Ressource introuvable.');return {status:200,headers:{...head,'Content-Type':'text/plain;charset=utf-8'},body:String(rows.length),lines:0,sheet:name}}
  const total=rows.length,order=query.get('$orderby')?.trim(),sort=order?/^(\w+)(?:\s+(asc|desc))?$/.exec(order):null;if(order&&(!sort||sort[1]!=='id'))fail(501,'Seul le tri par « id » est pris en charge.')
  const down=sort?.[2]==='desc';rows.sort((a,b)=>down?b.id-a.id:a.id-b.id)
  if(query.has('$count')&&!['true','false'].includes(query.get('$count')))fail(400,'Valeur de $count invalide.')
  // Le lien de suite retient le dernier numéro reçu : une fiche ajoutée entre deux pages ne décale rien.
  const token=query.get('$skiptoken'),m=token===null?null:/^(\d{1,15})(?:-(\d{1,9}))?$/.exec(token);if(token!==null&&!m)fail(400,'Lien de suite invalide.')
  const top=m?m[2]===undefined?null:+m[2]:whole('$top',999999999),skip=m?0:whole('$skip',999999999)||0
  if(m)rows=rows.filter(r=>down?r.id<+m[1]:r.id>+m[1])
  const left=rows.slice(skip,top===null?undefined:skip+top),page=left.slice(0,PAGE),out={'@odata.context':context}
  if(query.get('$count')==='true')out['@odata.count']=total
  out.value=page.map(r=>Object.fromEntries(pick.map(f=>[f.key,r[f.key]])))
  if(left.length>PAGE){const next=new URLSearchParams();for(const k of ['$select','$filter','$orderby','$count'])if(query.has(k))next.set(k,query.get(k));next.set('$skiptoken',page.at(-1).id+(top===null?'':'-'+(top-PAGE)));out['@odata.nextLink']=root+'/'+name+'?'+next.toString().replaceAll('%24','$').replaceAll('+','%20')}
  return json(out,page.length,name)
}
export const odataError=e=>JSON.stringify({error:{code:String(e.status),message:e.message}})
