import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { parseMrz, parseIdText, normalizeFrDate } from './scanner-service.mjs'

test('CNI bilingue recto et verso : étiquettes sur la même ligne ou la ligne suivante', () => {
  const text = `CARTE NATIONALE D’IDENTITÉ
  Nom / Surname
  N’GUESSAN
  Prénom(s) / Given names : JEAN-PAUL ÉMILE
  Né(e) le 7 février 1990 à Bouaké  Sexe : M
  Nationalité : Ivoirienne
  Numéro national d’identification : 1234567890
  N° de la pièce d’identité : AB 345 6789
  Délivrée le 01/05/2022  Date d’expiration : 2032-05-01`
  const expected = {
    lastName:'N’GUESSAN', firstName:'Jean-Paul Émile', gender:'M', civilite:'M.',
    birthDate:'1990-02-07', birthPlace:'Bouaké', nationality:'Ivoirienne',
    issueDate:'2022-05-01', expiryDate:'2032-05-01', idNumber:'AB3456789', idType:'CNI'
  }
  assert.deepEqual(parseIdText(text),expected)
  const sandbox = {}
  vm.runInNewContext(readFileSync(new URL('./public/identity-parser.js',import.meta.url),'utf8'), sandbox)
  assert.deepEqual(JSON.parse(JSON.stringify(sandbox.LogisIdentity.parseIdText(text))),expected)
})

test('CNI : noms composés, lettres accentuées, dates valides, aucune invention de civilité', () => {
  const result=parseIdText('Nom et prénoms : KOUAMÉ MARIE LOUISE\nLieu de naissance: Grand-Bassam\nNationalité: CIV\nSexe: X\nDate de naissance: 31/02/2000')
  assert.deepEqual(result,{lastName:'KOUAMÉ',firstName:'Marie Louise',birthPlace:'Grand-Bassam',nationality:'Côte d’Ivoire'})
  assert.equal(normalizeFrDate('2025-02-29'),'')
  assert.equal(normalizeFrDate('29 févr. 2024'),'2024-02-29')
  assert.equal(normalizeFrDate('1 JUL 1991'),'1991-07-01')
  assert.deepEqual(parseIdText('Nom :\nPrénoms :\nSexe : '),{})
})

test('MRZ : contrôle des chiffres TD1 et TD3, avertissement possible sur une erreur de lecture', () => {
  const td1 = 'I<UTOD231458907<<<<<<<<<<<<<<<\n7408122F1204159UTO<<<<<<<<<<<6\nERIKSSON<<ANNA<MARIA<<<<<<<<<<'
  const td3 = 'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C36UTO7408122F1204159ZE184226B<<<<<10'
  for(const sample of [td1,td3]){
    assert.equal(parseMrz(sample).mrzChecksValid,true)
    assert.equal(parseMrz(sample.replace('740812','740813')).mrzChecksValid,false)
    assert.equal(parseMrz(sample.replace('740812','74O812')).birthDate,'1974-08-12')
    assert.equal(parseMrz(sample.replace('2F12','2<12')).civilite,undefined)
  }
})
