"""Rapprochement de deux campagnes locales sur les mêmes jeux de données fictifs."""
from pathlib import Path
from collections import Counter
from datetime import datetime, timezone
from copy import deepcopy
import csv
import json
import sys

proof,target=map(Path,sys.argv[1:])
base=Path(__file__).resolve().parents[1]/'docs'/'recette-apres-visa'
target.mkdir(exist_ok=True,parents=True)

def read(name):
    with (base/name).open(encoding='utf-8-sig', newline='') as stream:
        return list(csv.reader(stream,delimiter=';'))

def write(name,rows):
    with (target/name).open('w',encoding='utf-8-sig',newline='') as stream:
        csv.writer(stream,delimiter=';',quoting=csv.QUOTE_ALL,lineterminator='\n').writerows(rows)

def collect(name):
    by_id={}
    for group in ['agency','people','land','sales','finance','offline']:
        for case in json.loads((proof/name/(group+'.json')).read_text(encoding='utf8')):
            code=case['id']
            assert code not in by_id and case['ok'] and case['automation']['entries'],code
            if name=='web':
                assert case['instant'] and case['browser'],code
            else:
                assert case['resolved'] and case['applied'] and not case['browser'],code
            by_id[code]=(group,case)
    return by_id

matrix=read('Recette-500.csv')
geo=read('Suivi-560-actualise.csv')
codes={r[0] for r in matrix[1:] if r[5] in ('Résultat au dossier','Suivi avec échéance')}
assert len(codes)==411 and len(matrix)==501 and len(geo)==561
api,web=collect('api'),collect('web')
assert codes==set(api)==set(web)
control=[['Code','Module','Priorité','Fonctionnalité','Registre interne','Lignes','Aperçu et application API','Visa et activation Chromium','Écart et résolution API','Opérations métier testées après activation','Preuve','À contrôler en agence']]
summary={}
for row in matrix[1:]:
    code=row[0]
    if code not in codes:
        continue
    group,a=api[code]
    book=a['automation']
    assert group==web[code][0] and a['caseType']==web[code][1]['caseType'],code
    def comparable(register):
        if code not in ('EX303','EX306'):
            return register
        copy=deepcopy(register)
        field='horodatage' if code=='EX303' else 'inscription'
        for line in copy['entries']:
            # Deux créations distinctes. Contrôler le format UTC et rapprocher le jour.
            instant=datetime.fromisoformat(line[field].replace('Z','+00:00'))
            assert instant.tzinfo==timezone.utc,code
            line[field]=instant.date().isoformat()
        return copy
    assert comparable(book)==comparable(web[code][1]['automation']),code
    size=len(book['entries'])
    calls=[c for c in a['operations'] if c['resource']!='case-applications']
    denied=[c for c in calls if c['status']>=400]
    steps=' · '.join(dict.fromkeys(f"{c['method']} {c['resource']} ({c['status']})" for c in calls))
    row[5]='Contrôle en écriture testé' if denied else 'Registre calculé'
    row[6]='Deux comptes → visa et activation → réouverture. API → aperçu → confirmation → écart → clôture refusée → résolution → clôture.'
    row[7]=book['register']+f' · {size} ligne(s). '+(steps or 'Calcul et persistance vérifiés. Aucune écriture ultérieure testée sur une autre fiche.')
    row[8]=f'api/{group}.json et web/{group}.json · {code} · scripts/check-{group}.mjs'
    control.append([code,row[2],row[1],row[3],book['register'],size,'Réussi','Réussi','Réussi',steps or 'Aucune mutation métier supplémentaire testée',row[8],row[12]])
    summary[code]=row
for row in geo[1:]:
    if row[0] not in codes:
        continue
    r=summary[row[0]]
    row[6]=r[1]+' · '+r[5]+' · Validation terrain à recueillir'
    row[22:25]=[r[5],r[6]+' · '+r[8],r[7]]
write('Recette-500.csv',matrix)
write('Suivi-560-actualise.csv',geo)
write('Automatisations-411.csv',control)
print(Counter(r[5] for r in matrix[1:]),sum(r[5] for r in control[1:]),'lignes')
