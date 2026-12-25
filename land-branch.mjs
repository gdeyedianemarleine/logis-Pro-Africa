// Cloisonnement par succursale · la direction voit tout, chaque autre compte voit sa succursale et les fiches communes.
import './public/land-schema.js'

const {sheets,branchOf,sameBranch,EVERYWHERE}=globalThis.landSheets
const LEADS=['manager','superadmin']
const deny=(message,status=403)=>{throw Object.assign(Error(message),{status})}

export function landBranch({list,read,on}){
  const people=()=>list('landRows').filter(r=>r.sheet==='personnel'&&r.cells.compte)
  // null : aucune limite. Sinon {nom} ; un nom vide n’ouvre que les fiches communes.
  function of(user){
    // Les clés d’API et les tâches du serveur n’ont pas de numéro de compte : la direction les a réglées.
    if(!on()||!user||!Number.isSafeInteger(user.id)||LEADS.includes(user.role))return null
    const login=String(user.login||'').trim().toLowerCase(),mine=people().filter(r=>r.cells.actif&&String(r.cells.compte).trim().toLowerCase()===login)
    // Deux fiches pour un même identifiant : rien ne dit laquelle est la bonne.
    if(mine.length!==1)return {nom:''}
    const nom=String(mine[0].cells.agence||'').trim()
    return sameBranch(nom,EVERYWHERE)?null:{nom}
  }
  const allowed=(limit,record,get)=>{if(!limit)return true;const at=branchOf(record,get);return !at||!!limit.nom&&sameBranch(at,limit.nom)}
  function filter(rows,user){
    const limit=of(user);if(!limit)return rows
    const all=new Map(rows.map(r=>[r.id,r])),get=id=>all.get(id)
    return rows.filter(r=>allowed(limit,r,get))
  }
  const sees=(user,id)=>{const limit=of(user);if(!limit)return true;const r=read(id);return !!r&&allowed(limit,r,read)}
  // Contrôles d’une écriture : fiche visible, liens visibles, puis résultat toujours visible.
  function writer(user){
    const limit=of(user);if(!limit)return null
    return {
      before(sheet,old,cells){
        if(old&&!allowed(limit,old,read))deny('Cette ligne n’existe plus. Actualisez le registre.',404)
        if(sheet==='personnel'&&(!old||['agence','compte','actif'].some(k=>Object.hasOwn(cells||{},k)&&(cells[k]??null)!==(old.cells[k]??null))))deny('Avec le cloisonnement, la direction règle la succursale et le compte des personnes.')
        for(const c of sheets[sheet].inputs)if(c.type==='ref'&&cells?.[c.key]&&Object.hasOwn(sheets,c.ref)){const r=read(cells[c.key]);if(r&&!allowed(limit,r,read))deny(c.label+' · fiche introuvable.',422)}
      },
      // Une nouvelle fiche appartient à la succursale de son auteur, sauf indication contraire dans ses liens.
      stamp:record=>limit.nom?{...record,branch:limit.nom}:record,
      after(record){if(!allowed(limit,record,read))deny('Cette fiche passerait dans une autre succursale. Demandez à la direction.')}
    }
  }
  const strict=user=>!!of(user)
  // Pour l’écran de réglage : qui verra quoi.
  function overview(accounts){
    const rows=people()
    return accounts.map(a=>{const mine=rows.filter(r=>r.cells.actif&&String(r.cells.compte).trim().toLowerCase()===String(a.login).toLowerCase()),nom=mine.length===1?String(mine[0].cells.agence||'').trim():''
      return {name:a.name,login:a.login,lead:LEADS.includes(a.role),branch:LEADS.includes(a.role)?EVERYWHERE:nom&&sameBranch(nom,EVERYWHERE)?EVERYWHERE:nom,twice:mine.length>1}})
  }
  return {filter,sees,writer,strict,overview}
}
