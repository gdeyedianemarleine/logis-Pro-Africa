"""Enrichir les deux matrices d'une recette locale sans modifier les décisions d'agence."""
import csv
import json
import sys
from pathlib import Path
from collections import Counter

base, proof, target = map(Path, sys.argv[1:])
target.mkdir(parents=True, exist_ok=True)

def load(name):
    with (base/name).open(encoding='utf-8-sig', newline='') as f:
        return list(csv.reader(f,delimiter=';'))

def save(name, data):
    with (target/name).open('w',encoding='utf-8-sig',newline='') as f:
        csv.writer(f,delimiter=';',quoting=csv.QUOTE_ALL).writerows(data)

header,*rows=load('Recette-500.csv')
expected={r[0] for r in rows if r[5]=='Contrôle avec visa'}
assert len(rows)==500 and len(expected)==423
def gather(folder):
    evidence={}
    for group in ['agency','people','land','sales','finance','offline']:
        for obj in json.loads((proof/folder/(group+'.json')).read_text()):
            code=obj['id']
            assert code not in evidence and code in expected,code
            assert obj['ok'] and obj['applied'] and obj['revision']==(4 if code=='EX290' else 3) and obj['browser']==(folder=='web'),code
            evidence[code]=(group,obj)
    assert set(evidence)==expected
    return evidence

api,web=gather('api'),gather('web')
names={'lots':'lot','contacts':'contact','tickets':'intervention','properties':'bien'}
bycode={}
for row in rows:
    code=row[0]
    if code not in expected:
        continue
    group,obj=web[code]
    outcome=obj['outcome']
    a=api[code][1]
    assert a['caseType']==obj['caseType'] and a['changes']==obj['changes'] and a['outcome']['title']==outcome['title'],code
    changes=obj['changes']
    row[5]='Écriture sur fiche liée' if changes else 'Suivi avec échéance' if outcome.get('due') else 'Résultat au dossier'
    row[6]='Tableau de bord → double contrôle → aperçu → confirmation → redémarrage → relecture → clôture par API'
    change=', '.join(names[c['kind']]+' n° '+str(c['id']) for c in changes)
    row[7]=outcome['title']+' · '+outcome['summary']+' '+('Fiches modifiées ou créées · '+change if change else 'Résultat enregistré dans le dossier.')+(' Échéance '+outcome['due'] if outcome.get('due') else '')
    row[8]=f'api/{group}.json et web/{group}.json · {code} · scripts/assert-{group}.mjs'
    row[12]='Vérifier la suite effective sur les données de l’agence. '+row[12]
    bycode[code]=row
save('Recette-500.csv',[header,*rows])
all_rows=load('Suivi-560-actualise.csv')
assert len(all_rows)==561
for r in all_rows[1:]:
    if r[0] not in bycode:
        continue
    row=bycode[r[0]]
    r[6]=row[1]+' · '+row[5]+' · Recette métier à confirmer'
    r[22:25]=[row[5],row[6]+' · '+row[8],row[7]]
save('Suivi-560-actualise.csv',all_rows)
print(Counter(r[5] for r in rows))
