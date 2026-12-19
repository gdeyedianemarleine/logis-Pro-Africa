"""Lancer à la racine avec le chemin de la campagne et celui des sources du catalogue."""
import csv, json, re, sys, subprocess
from pathlib import Path

run, inputs = map(Path,sys.argv[1:3])
subprocess.run(['node','scripts/audit-ex560.mjs',str(run/'recette.csv'),str(inputs)],check=True)
text=lambda path:path.read_text(encoding='utf-8-sig')
catalog=list(csv.reader(text(inputs/'LOGIS_PRO_AFRICA_Suivi_560.csv').splitlines(keepends=True),delimiter=';'))
markdown=text(inputs/'LOGIS_PRO_AFRICA_Foncier_560.md')
reference={key:(title,criterion) for key,title,criterion in re.findall(r'^\| ((?:GEO|EX)\d{3}) \| (.*?) \| (.*?) \|$',markdown,re.M)}
proofs=json.loads(text(inputs/'ex.json'))
notes=json.loads(text(Path('docs/geo560-preuves.json')))
assert len(catalog)==561 and len({r[1] for r in catalog[1:]})==31
assert len(reference)==560 and len(notes)==60 and len(proofs)==500
tests=text(run/'tests.log').splitlines()
assert all(line.startswith('✔ ') for line in tests)
assert 'OK scripts/test-geo560-browser.cjs' in text(run/'browser.log').splitlines()
sources={f.name:text(f) for f in Path('.').glob('geo-*.test.mjs')}
assert 'OK scripts/test-activities-browser.cjs' in text(run/'browser.log').splitlines()
api=text(inputs/'api2.log')
assert '✔ Activités · rattachement et relecture' in api and 'ℹ fail 0' in api
access=json.loads(text(inputs/'access.json'))
entries={e['id']:e for e in json.loads(text(Path('public/ex-catalog.js')).split(' = ',1)[1].strip().rstrip(';'))}
assert len(access['checked'])==429 and len(access['opened'])==71
assert set(access['checked']+access['opened'])==set(entries)==set(proofs)
services={'rental':'Locatif','land':'Foncier','both':'Mixte'}
assert len({(r['service'],r['role']) for r in access['matrix']})==27
for key,meta in notes.items():
    lines=[(i,re.sub(r' \([\d.]+ms\)$','',s[2:])) for i,s in enumerate(tests,1) if s.startswith(('✔ '+key+' ','✔ Retraits '+key+' '))]
    assert lines,key
    mod=meta['module']
    filenames={n:next(f for f,source in sources.items() if n in source) for i,n in lines}
    target='geo-register.mjs et public/geo560.js' if mod=='register' else 'public/geo-'+mod+'.js'
    role='Direction habilitée'
    if mod in ('map','topo') or key=='GEO057':role+=' et profil foncier'
    if key in ('GEO051','GEO054'):role+=' · vérification serveur pour chaque transaction'
    proofs[key]=dict(meta,roles=role,service=target+' · /api/geo560',donnees='geo_register, lots, developments'+(', mandates, caseFiles' if mod=='register' else ''),
        migration='Création additive à l’ouverture de la base. Aucun visa importé automatiquement.',
        diagnostic='Extension du socle 3.0.17. Contrôle local sur données fictives.',
        preuve=' | '.join(f'{n} ({filenames[n]}, tests.log L{i})' for i,n in lines))
    if key in ('GEO047','GEO048'):
        proofs[key].update(service='geo-vault.mjs et public/geo-vault.js',donnees='geo_vault, lots',migration='Création additive du coffre. Dépôt explicite des originaux.')
    if key=='GEO057':proofs[key]['service']+=' + public/geo-conflict.js'
    if key=='GEO056':proofs[key]['service']+=' + public/geo-withdraw.js'
assert len(proofs)==560
out=[catalog[0]+['Validation en agence','Accès tableau de bord','Destination','Modes','Profils visibles par mode (simulation)','Preuve interface','Contrôle complémentaire']]
for row in catalog[1:]:
    key=row[0]
    assert reference[key]==tuple(row[2:4]),key
    p=proofs[key]
    test=p['preuve'].split(' · ',1)[-1] if key.startswith('EX') else p['preuve']
    values=[p[k] for k in ['statut','diagnostic','parcours','roles','service','donnees','migration']]
    if key in entries:
        e=entries[key]
        roles={label:[r['role'] for r in access['matrix'] if r['service']==mode and key in r['ids']] for mode,label in services.items()}
        extra=[f'tests.log L{i} '+s[2:].split(' · ')[0] for i,s in enumerate(tests,1) if key in s.split(' · ')[0] and s.startswith('✔ EX') and ',' in s.split(' · ')[0]]
        if e['caseType']:
            values[5]+=' · caseFiles.originEx'
            values[6]+=' Code EX facultatif sur les nouvelles fiches. Les dossiers antérieurs restent inchangés.'
            extra.append('scripts/activities-api.test.mjs · refus sans justificatif et sans détails, brouillon relu après redémarrage')
        fields=['Formulaire ouvert' if key in access['checked'] else 'Outil ou sélecteur ouvert',e['caseType'] or e['key'],
                ', '.join(k for k,v in roles.items() if v),' / '.join(k+' · '+', '.join(v) for k,v in roles.items() if v),
                'scripts/test-activities-browser.cjs · access.json '+key,', '.join(extra) if extra else 'Voir le test nommé']
    else:
        fields=['Registre cadastral',p['module'],'Foncier, Mixte',p['roles'],'scripts/test-geo560-browser.cjs · parcours commun','Voir les preuves GEO']
    out.append(row[:5]+values+[test.split(' (')[0],'Réussi sur le périmètre du test · '+p['preuve'],p['reserve'],'À recueillir']+fields)
assert all(len(r)==22 and all(r) for r in out)
with (inputs/'Suivi-560.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f,delimiter=';',quoting=csv.QUOTE_ALL).writerows(out)
print('560 lignes, 31 modules, 22 colonnes. Aucune recette en agence déduite des tests.')
