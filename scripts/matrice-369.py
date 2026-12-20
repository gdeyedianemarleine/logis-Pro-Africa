"""Rapproche deux essais indépendants d'une opération avec et sans activation."""
import csv
import json
import sys
from collections import Counter
from pathlib import Path
from datetime import datetime, timezone
from copy import deepcopy

proof, target = map(Path, sys.argv[1:])
base = Path(__file__).resolve().parents[1] / 'docs' / 'automatisation-411'
target.mkdir(exist_ok=True, parents=True)

def read(filename):
    with (base / filename).open(encoding='utf-8-sig', newline='') as f:
        return list(csv.reader(f, delimiter=';'))

def write(filename, rows):
    with (target / filename).open('w', encoding='utf-8-sig', newline='') as f:
        csv.writer(f, delimiter=';', quoting=csv.QUOTE_ALL, lineterminator='\n').writerows(rows)

def collect(folder):
    results = {}
    for group in ('agency', 'people', 'land', 'sales', 'finance', 'offline'):
        for r in json.loads((proof / folder / (group+'.json')).read_text(encoding='utf8')):
            code = r['id']
            assert r['ok'] and code not in results and r['automation']['entries'], code
            if folder == 'web':
                assert r['browser'] and r['instant'], code
            else:
                assert not r['browser'] and r['applied'] and r['resolved'] and 'successors' in r, code
            results[code] = (group, r)
    return results

def comparable(code, book):
    if code not in ['EX303','EX306']:
        return book
    copy = deepcopy(book)
    field = 'horodatage' if code == 'EX303' else 'inscription'
    for entry in copy['entries']:
        stamp = datetime.fromisoformat(entry[field].replace('Z','+00:00'))
        assert stamp.tzinfo == timezone.utc, code
        entry[field] = stamp.date().isoformat()
    return copy

def effects(r):
    results = []
    for op in r['operations']:
        if op['resource'] == 'case-applications' or not op.get('effect'):
            continue
        if r['browser']:
            assert op['browser'], r['id']
        before, after = op['withoutActivation'], op['status']
        if op['effect'] == 'refus':
            assert 200 <= before < 300 and 400 <= after < 500 and op['rollback'] and op['reason'], r['id']
            detail = op['reason']
        else:
            assert op['effect']=='enrichissement' and op['persisted'] and 200 <= before < 300 and 200 <= after < 300, r['id']
            fields = [k for k in op['fields'] if k not in ('application','derivedMetrics','verificationToken','closedAt','openedAt')]
            if not fields:
                continue
            if r['browser'] and any(k.startswith('metrics.') for k in fields):
                assert op['displayed'], r['id']
            detail = ', '.join(k.removeprefix('metrics.') for k in fields)
        results.append((op['effect'], op['method']+' '+op['resource'], before, after, detail))
    return results

book = read('Recette-500.csv')
full = read('Suivi-560-actualise.csv')
controls = read('Automatisations-411.csv')
scope = {row[0] for row in controls[1:] if row[9]=='Aucune mutation métier supplémentaire testée'}
assert len(scope)==369 and len(book)==501 and len(full)==561 and len(controls)==412
api, web = collect('chain'), collect('web')
assert {row[0] for row in controls[1:]} == api.keys() == web.keys()
by_code = {row[0]:row for row in book[1:]}
expanded = {row[0]:row for row in full[1:]}
out = [['Code','Priorité','Module','Exigence','Critère demandé','Effet différentiel','Opération HTTP','Sans activation','Avec activation','Champs inscrits ou motif du refus','Vérification complémentaire','Preuves']]
for record in controls[1:]:
    code = record[0]
    group, a = api[code]
    group2, w = web[code]
    assert group == group2 and a['caseType'] == w['caseType'], code
    assert comparable(code,a['automation']) == comparable(code,w['automation']), code
    actual, replay = effects(a), effects(w)
    assert actual and actual == replay, (code,actual,replay)
    kinds={op[0] for op in actual}
    label='Refus et enrichissement' if len(kinds)>1 else 'Refus vérifié' if 'refus' in kinds else 'Enrichissement vérifié'
    summary=' · '.join(dict.fromkeys(f'{route} ({before} → {after}) {detail}' for _,route,before,after,detail in actual))
    follow=[]
    if 'refus' in kinds:
        follow.append('Fiches inchangées après refus')
    if 'enrichissement' in kinds:
        follow.append('Écriture relue dans SQLite')
    if any(op.get('displayed') for op in w['operations']):
        follow.append('Calcul affiché sur écran de 360 px')
    if any(x.get('refusal') for x in a['successors']):
        follow.append('Visa suivant bloqué et fiche inchangée')
    if any(x.get('stage')=='approved' for x in a['successors']):
        follow.append('Visa distinct de la fiche suivante et relecture')
    further=' · '.join(follow)
    evidence=f'chain/{group}.json et web/{group}.json · {code} · scripts/check-{group}.mjs'
    row=by_code[code]
    if code=='EX479':
        for line in (row,expanded[code]):
            for i,v in enumerate(line):
                line[i]=v.replace('document-purge.test.mjs:16','document-purge.test.mjs:17').replace('document-purge.test.mjs:50','document-purge.test.mjs:71')
    row[5:9]=[label,'Deux comptes, visa, activation, réouverture et opération suivante. Même opération sur copie avec visa seul. '+further,summary,evidence]
    record[4:6]=[a['automation']['register'],len(a['automation']['entries'])]
    record[9:11]=[summary,evidence]
    geo=expanded[code]
    geo[6]=row[1]+' · '+label+' · Validation terrain à recueillir'
    geo[22:25]=[label,row[6]+' · '+evidence,summary]
    if code in scope:
        fields=['\n'.join(str(op[n]) for op in actual) for n in range(1,5)]
        out.append(row[:5]+[label]+fields+[further,evidence])
assert len(out)==370
write('Recette-500.csv',book)
write('Suivi-560-actualise.csv',full)
write('Automatisations-411.csv',controls)
write('Effets-369.csv',out)
print(Counter(r[5] for r in out[1:]),Counter(r[1] for r in out[1:]))
print('Décisions de suite', Counter(s['stage'] for k in scope for s in api[k][1]['successors']))
