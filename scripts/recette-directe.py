"""À exécuter depuis la racine du projet après les neuf scripts Playwright."""
from pathlib import Path
from collections import Counter
import sys, ast, csv, json, re, hashlib, subprocess
target=Path(sys.argv[1])
catalog=json.loads(Path('public/ex-catalog.js').read_text().split(' = ',1)[1].strip().rstrip(';'))
catalog={x['id']:x for x in catalog if not x['caseType']}
assert len(catalog)==71
source=Path('scripts/bilan-ex.py').read_text()
obs=ast.literal_eval(source.split('observations=',1)[1].split('\noperations=',1)[0].strip())
obs.update({
401:'Deux requêtes concurrentes pour le même guichet, en minuscules et majuscules. Un seul succès HTTP 201 et un refus 409. Une seule session en base.',
418:'Théorique de 105 000 FCFA et comptage de 100 000 FCFA. Écart de −5 000 FCFA enregistré et relu dans la cellule du tableau de caisse.',
474:'QR du reçu décodé à partir du SVG. La cible correspond au lien public de vérification. Seule la référence confirmée est renvoyée.',
500:'Ouverture de 41 destinations sur les deux largeurs. Contrôles de l’adresse, du titre, de la sélection, du contenu et des erreurs. Aide, compte et déconnexion vérifiés.'
})
assert len(obs)==71
modes={
'API HTTP locale':{10,11,19,141,223,228,244,245,255,260,401,415,421,422,432,468,469,470,471,472},
'Calcul dans Chromium':{224,226,227,232,280},
'Chromium et API HTTP locale':{21,32,243,258,400,416,418,474,483,489,491},
'Chromium et fichier téléchargé':{144,219,220,287,288,499},
'Chromium hors connexion':{218,488},
}
notes={
19:'Scan synthétique. Aucune pièce réelle.',
201:'Géolocalisation simulée. La valeur de précision est contrôlée, sans mesure physique du rayon.',
205:'Exemple GeoJSON en coordonnées géographiques.',
218:'Réouverture du panneau dans la session déjà chargée. Aucun démarrage à froid sans réseau.',
227:'Fonction de disponibilité commerciale sur deux lots, sans publication réelle.',
258:'Décodage logiciel, puis modification du numéro d’agence dans le lien. Pas de caméra physique.',
260:'Date du serveur de test déplacée au lendemain.',
280:'HTML de rapport généré dans le navigateur. Pas de vérification du rendu papier.',
287:'Filigrane sur une copie JPEG synthétique.',
288:'Un JPEG à métadonnées GPS synthétiques. Aucun autre format contrôlé.',
401:'Deux requêtes concurrentes vers une seule instance locale, sans test de charge distribué.',
415:'Rejeu de la même clé HTTP après réponse réussie. Pas de coupure réseau simulée ici.',
416:'Impression interceptée dans Chromium. Aucun pilote ni périphérique physique.',
469:'Refus d’accès côté serveur après révocation. Les fichiers déjà conservés par le destinataire ne sont pas retirés.',
474:'QR décodé par logiciel et vérification sur serveur local.',
475:'Une langue sans traduction comparée au français.',
476:'Presse-papiers du navigateur contrôlé, sans transmission.',
483:'Classeur minimal XLSX de lots avec cellules texte.',
488:'Relance du navigateur sur le même profil, avec chargement réseau avant retour hors connexion. Aucun redémarrage du système.',
489:'Navigateur reconnecté au serveur de test puis rejeu explicite de la même clé.',
491:'Intention locale simulée, sans validation ni mutation du stock.',
499:'Deux secteurs de démonstration et 25 modules. Pas de déclaration générale d’anonymisation.',
500:'Navigation vérifiée lors de la session de démonstration. Les actions internes ne sont pas toutes testées.'
}
scripts=['direct-'+k for k in ('agency','people','survey','sales','finance','offline','pilot')]+['test-offline-field-browser','test-historical-menus']
sha=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
found={};scriptsHash={}
for name in scripts:
    code=(target/(name+'.exit')).read_text().strip()
    assert code=='0',(name,code)
    path=target/(name+'.log')
    src=Path('scripts')/(name+'.cjs')
    scriptsHash[str(src)]=sha(src)
    log=path.read_text().splitlines()
    lines=src.read_text().splitlines()
    for i,s in enumerate(log,1):
        m=re.fullmatch(r'(EX\d{3}) OK',s)
        if m:
            k=m.group(1)
            if k=='EX473':continue
            assert k not in found,k
            n=int(k[2:])
            markers=[j for j,l in enumerate(lines,1) if k+' OK' in l or 'pass('+str(n)+')' in l or 'ok('+str(n)+')' in l or n in (287,288) and "console.log(code+' OK')" in l]
            assert len(markers)==1,(k,markers)
            found[k]=(str(src),markers[0],path.name,str(i),s)
    if name=='test-historical-menus':
        markers=[(i,l) for i,l in enumerate(log,1) if l.startswith('EX500 · ')]
        assert len(markers)==2
        for width in (390,1440):
            assert any(f'{width} px · 41 destinations' in l for _,l in markers)
            assert len(set(s.split(' ')[2] for s in log if s.startswith('✓ '+str(width)+' ')))==41
        found['EX500']=(str(src),next(i for i,l in enumerate(lines,1) if "console.log('EX500" in l),path.name,', '.join(str(i) for i,l in markers),' | '.join(l for i,l in markers))
assert set(found)==set(catalog),set(found)^set(catalog)
rows=[]
for k,e in catalog.items():
    n=int(k[2:])
    src,line,log,ln,marker=found[k]
    mode=next((m for m,ids in modes.items() if n in ids),'Interface Chromium')
    note=notes.get(n,{'API HTTP locale':'Route HTTP du serveur local, sans saisie dans l’interface.','Calcul dans Chromium':'Calcul appelé depuis le navigateur. Les commandes de saisie ne sont pas rejouées.'}.get(mode,'Données synthétiques. Test local dans Chromium uniquement.'))
    if n in (488,489,491) and (target/"initial/test-offline-field-browser.log").exists():note+=" Premier essai interrompu après 45 s d’attente du service worker. Rejoué séparément."
    rows.append(dict(id=k,module=e['module'],group=e['group'],title=e['title'],criterion=e['criterion'],ok=True,mode=mode,observed=obs[n],limit=note,script=src,line=line,log=log,logLine=ln,marker=marker))
(target/'direct.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
with (target/'direct.csv').open('w',encoding='utf-8-sig',newline='') as out:
    writer=csv.writer(out,delimiter=';',quoting=csv.QUOTE_ALL)
    writer.writerow(['Code','Module','Domaine','Fonctionnalité','Critère','Résultat local','Niveau testé','Constat','Limite','Script','Ligne de validation','Journal','Ligne du journal','Marqueur'])
    for r in rows:writer.writerow(['Réussi' if k=='ok' else v for k,v in r.items()])
overview=dict(count=len(rows),levels=Counter(r['mode'] for r in rows),node=subprocess.check_output(['node','--version'],text=True).strip(),chromium=subprocess.check_output(['chromium','--version'],text=True).strip(),playwright=subprocess.check_output(['node','-p',"require('playwright/package.json').version"],text=True).strip(),scope='Neuf scripts sur données synthétiques locales. Chaque code a sa propre assertion. Des scénarios partagent un serveur et une session. EX473 fait partie des 429 contrôles avec fiche. Hors appareils physiques, production, envois et visas réels.',scripts=scriptsHash,logs={name+'.log':sha(target/(name+'.log')) for name in scripts})
if (target/"initial/test-offline-field-browser.log").exists():overview["retry"]={'script':'scripts/test-offline-field-browser.cjs','initialLog':'initial/test-offline-field-browser.log','reason':'Délai de 45 s dépassé avant activation du service worker pendant les essais concurrents. Rejeu isolé sans modification des assertions.'}
(target/'summary.json').write_text(json.dumps(overview,ensure_ascii=False,indent=2)+'\n')
print(overview['levels'])
