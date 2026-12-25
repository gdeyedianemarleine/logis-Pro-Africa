// Préproduction : mêmes contrôles qu’en production, mais aucun message, avis ou paiement réel ne sort.
const STAGES=['','production','preproduction']
export function stage(env=process.env){
  const value=String(env.APP_STAGE||'').trim().toLowerCase()
  // Une faute de frappe ne doit pas laisser partir de vrais messages.
  if(!STAGES.includes(value))throw Error('APP_STAGE accepte « production » ou « preproduction ».')
  return value
}
export const staging=()=>stage()==='preproduction'
export const HELD='Préproduction : non envoyé'
// Seule une vraie production encaisse de l’argent réel.
export const liveMoney=()=>process.env.NODE_ENV==='production'&&!staging()
