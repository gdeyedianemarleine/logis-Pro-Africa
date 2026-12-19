// Vérifie les références et la cohérence des registres, sans remplacer les essais.
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { criteria } from './check-criteria.mjs'

// Format du dépôt : CSV UTF-8 avec séparateur point-virgule, un critère par ligne.
function split(line) {
  const fields = []
  let index = 0
  const cell = /(?:"((?:""|[^"])*)"|([^";]*))(?:;|$)/y
  for (;;) {
    cell.lastIndex = index
    const match = cell.exec(line)
    assert.ok(match, 'Cellule CSV invalide à la colonne ' + (index + 1))
    fields.push(match[1]?.replaceAll('""', '"') ?? match[2])
    if (!match[0].endsWith(';')) return fields
    index = cell.lastIndex
  }
}

function register(file, count) {
  const data = readFileSync(file, 'utf8').replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/)
  const header = split(data.shift())
  assert.equal(new Set(header).size, header.length)
  assert.equal(data.length, count)
  const records = new Map()
  for (const line of data) {
    const values = split(line)
    assert.equal(values.length, header.length, file + ' · ' + values[0])
    const row = Object.fromEntries(header.map((key, i) => [key, values[i]]))
    assert.ok(!records.has(row.ID), 'Identifiant en double ' + row.ID)
    records.set(row.ID, row)
  }
  return records
}

const full = register('docs/couverture-560.csv', 560)
const followup = register('docs/recette-69.csv', 69)
const expected = new Set([...criteria.map(c => c.id),
  ...Array.from({ length: 60 }, (_, i) => 'GEO' + String(i + 1).padStart(3, '0'))])
assert.deepEqual(new Set(full.keys()), expected)
assert.equal(new Set([...full.values()].map(row => row.Module)).size, 31)
const files = new Set()
for (const [id, row] of full) {
  for (const key of ['Module', 'Fonctionnalité', 'Critère de recette', 'Test nommé', 'Résultat et preuve', 'Réserves']) {
    assert.ok(row[key]?.trim(), id + ' · champ absent ' + key)
  }
  assert.equal(row.Statut, 'vérifié', id + ' · critère à reprendre')
  const links = (row['Test nommé'] + ' ' + row['Résultat et preuve']).match(/[\w./-]+(?:\.test\.mjs|\.cjs)\b/g) || []
  assert.ok(links.length, id + ' · référence de test absente')
  for (const link of links) {
    assert.match(link, /^(?:[\w-]+\.test\.mjs|scripts\/[\w-]+\.cjs)$/)
    assert.ok(statSync(link, { throwIfNoEntry: false })?.isFile(), id + ' · fichier absent ' + link)
    files.add(link)
  }
}
for (const [id, row] of followup) {
  for (const [key, value] of Object.entries(row)) {
    assert.equal(full.get(id)?.[key], value, id + ' · divergence du registre complémentaire sur ' + key)
  }
}
console.log('560 critères uniques, 31 modules, 69 reprises cohérentes et %d fichiers de preuve présents.', files.size)
