import test from 'node:test'

test('Matrice de recette · un test par critère ajouté, effectifs P1 et P2 et liens à jour',async()=>{
  await import('./scripts/check-criteria.mjs')
})
