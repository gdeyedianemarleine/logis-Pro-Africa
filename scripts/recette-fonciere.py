"""Consolider les preuves de recette locale. Usage : python3 scripts/recette-fonciere.py dossier-preuves dossier-sortie"""
from pathlib import Path
import csv, json, re, sys, subprocess

proof,target=map(Path,sys.argv[1:])
def read(file):
    return list(csv.reader((target/file).open(encoding='utf-8-sig',newline=''),delimiter=';'))
def write(file,rows):
    with (target/file).open('w',encoding='utf-8-sig',newline='') as f:
        csv.writer(f,delimiter=';',quoting=csv.QUOTE_ALL,lineterminator='\n').writerows(rows)
def load(path):
    return json.loads(path.read_text(encoding='utf8'))

subprocess.run([sys.executable,Path(__file__).with_name('matrice-369.py'),proof,target],check=True)
book=read('Recette-500.csv')
full=read('Suivi-560-actualise.csv')
rows={r[0]:r for r in book[1:]}
expanded={r[0]:r for r in full[1:]}
seen={r[0] for r in read('Automatisations-411.csv')[1:]}
def update(code,level,route,obs,evidence):
    assert code not in seen and rows[code][5]==level,(code,rows[code][5])
    seen.add(code)
    rows[code][6:9]=[route,obs,evidence]
    expanded[code][22:25]=[level,route+' · '+evidence,obs]
    expanded[code][6]=rows[code][1]+' · '+level+' · Validation terrain à recueillir'

for name,count in [('applied',12),('special',6)]:
    n=0
    for path in sorted((proof/name).glob('*.json')):
        for r in load(path):
            code=r['id']
            assert r['ok'] and r['browser'] and r.get('applied' if name=='applied' else 'executed'),code
            if name=='applied':
                assert r['changes'],code
                obs=r['outcome']['title']+' · '+r['outcome']['summary']+' · '+', '.join(v['kind'] for v in r['changes'])
                level='Écriture sur fiche liée'
            else:
                level='Opération exécutée'
                obs=rows[code][7]+' · '+ ' · '.join(f'{k} = {v}' for k,v in list(r['metrics'].items())[:2])
            update(code,level,rows[code][6],obs,str(path.relative_to(proof))+' · '+code)
            n+=1
    assert n==count
ui={}
for path in proof.glob('*-direct-ui.log'):
    for line in path.read_text().splitlines():
        m=re.fullmatch(r'(EX\d{3}) OK (.+)',line)
        if m:
            assert m[1] not in ui
            ui[m[1]]=(path.name,m[2])
direct=load(proof/'direct-final/direct.json')
required_ui={d['id'] for d in direct if d['mode'] in ('API HTTP locale','Calcul dans Chromium')}
assert required_ui==ui.keys() and len(ui)==25,required_ui^ui.keys()
for r in direct:
    code=r['id']
    assert r['ok'] and r['title']==rows[code][3],code
    log=proof/'direct-final'/r['log']
    assert all(log.read_text().splitlines()[int(i)-1] in r['marker'] for i in r['logLine'].split(',')),code
    evidence=f"{r['script']}:{r['line']} · direct-final/{r['log']}:{r['logLine']}"
    route=r['mode']+' · '+r['limit']
    observed=r['observed']
    if code in ui:
        path,detail=ui.pop(code)
        evidence+=' · '+path
        route=r['mode']+' et parcours complémentaire dans Chromium'
        if not r['limit'].startswith(('Route HTTP','Calcul appelé')):
            route+=' · '+r['limit']
        observed+=' '+detail
    update(code,'Parcours direct',route,observed,evidence)
assert not ui and seen==rows.keys() and len(seen)==500
audit=load(proof/'dashboard.json')
assert [(d['service'],d['user']) for d in audit]==[('land','superadmin'),('land','foncier'),('land','manager'),('both','manager'),('both','foncier')]
codes=set(audit[0]['codes'])
assert len(codes)==312 and codes==set(audit[0]['available'])
for d in audit:
    assert codes==set(d['available']+d['reserved']) and not d['broken'] and d['overflow']<=1
    if d['service']=='land' and d['user']!='superadmin':
        assert len(set(d['opened']))==209 and set(d['opened'])<=set(d['available'])
sent=load(proof/'drafts.json')
assert len(sent)==209 and {r['code'] for r in sent}==set(audit[1]['opened'])==set(audit[2]['opened'])
for entry in sent:
    code=entry['code']
    row=rows[code]
    row[6]+=' · Brouillon terrain transmis et relu en direction, champ '+entry['key']+'.'
    row[8]+=' · drafts.json'
    expanded[code][23]+=' · Transmission et relecture du brouillon, voir drafts.json.'
board=[['Code','Module','Fonctionnalité','Administration · foncier','Terrain · foncier','Direction · foncier','Direction · mixte','Terrain · mixte','Preuve']]
for code in sorted(codes):
    row=expanded[code]
    def label(d):
        if code in d['reserved']:return 'Accès réservé'
        if code in d.get('opened',[]):return 'Formulaire ouvert' if d['user']=='manager' else 'Brouillon transmis et relu'
        return 'Commande accessible'
    board.append([code,row[1],row[2],*[label(d) for d in audit],'dashboard.json · '+code+(' · drafts.json' if code in audit[1]['opened'] else '')])
    row[16]='Accueil → Gestion foncière → '+code+' · '+row[16]
    row[20]='dashboard.json · '+code+' · '+row[20]
write('Tableau-foncier.csv',board)
write('Recette-500.csv',book)
write('Suivi-560-actualise.csv',full)
subprocess.run([sys.executable,Path(__file__).with_name('classeur-ex.py'),target],check=True)
