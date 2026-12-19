"""Génère la matrice par code à partir des preuves locales, sans compléter de visa d'agence."""
import csv
import json
import re
import sys
from pathlib import Path

run, proofs = map(Path, sys.argv[1:3])
def read(path):
    return path.read_text(encoding='utf-8-sig')
def table(path):
    with path.open(encoding='utf-8-sig',newline='') as f:
        return list(csv.reader(f,delimiter=';'))

catalog=json.loads(read(Path('public/ex-catalog.js')).split(' = ',1)[1].strip().rstrip(';'))
receipt={r[0]:r for r in table(run/'recette.csv')[1:]}
tracking={r[0]:r for r in table(proofs/'Suivi-560.csv')[1:]}
assert len(catalog)==len(receipt)==500 and len(tracking)==560
assert len({e['id'] for e in catalog})==500
assert len({e['module'] for e in catalog})==25
browser=read(run/'browser.log').splitlines()
assert all('OK scripts/test-'+name+'-browser.cjs' in browser for name in ['activities','offline-field','offline-devices'])
assert 'OK scripts/test-historical-menus.cjs' in browser
assert any('EX500 · 390 px' in s for s in browser)
assert any('EX500 · 1440 px' in s for s in browser)
forms={}
effects={}
direct={}
for group in ('agency','people','land','sales','finance','offline'):
    for prefix in ('','reprises/','effects/'):
        path=proofs/(prefix+group+'.json')
        if prefix and not path.exists():continue
        for r in json.loads(read(path)):
            code=r['id']
            if prefix=='effects/':
                assert r.get('executed') and r['ok'] and r['browser'],code
                effects[code]=(r,str(path.relative_to(proofs)))
            else:
                if prefix:assert code in forms and not forms[code][0]['ok'],code
                else:assert code not in forms,code
                forms[code]=(r,str(path.relative_to(proofs)))
assert set(effects)=={'EX013','EX014','EX138','EX179','EX252','EX373'}
assert len(forms)==429
for label in ('agency','people','survey','sales','finance','offline','pilot'):
    path=proofs/('direct-'+label+'.log')
    for i,line in enumerate(read(path).splitlines(),1):
        if not re.fullmatch(r'EX\d{3} OK',line):continue
        k=line.split()[0]
        assert k not in direct,k
        direct[k]=(f'scripts/direct-{label}.cjs',f'{path.name} L{i}')
for k in ['EX488','EX489','EX491']:
    direct[k]=('scripts/test-offline-field-browser.cjs',f"browser.log L{1+browser.index(k+' OK')}")
direct['EX500']=('scripts/test-historical-menus.cjs','browser.log · 390 px et 1 440 px')
assert set(forms)&set(direct)=={'EX473'}
assert set(forms)|set(direct)==set(receipt)
# Portée des assertions de scripts/direct-*.cjs et des parcours navigateur historiques.
observations={
10:'Export refusé au commercial restreint et événement de refus retrouvé.',
11:'Quatre derniers caractères visibles. Valeur complète contrôlée sur le compte habilité.',
19:'Ouverture du scan synthétique et une trace de consultation sans image ni texte.',
21:'Rôles bailleur et acheteur sur un seul identifiant.',
22:'Recherche par nom de naissance et contrôle de l’identifiant retrouvé.',
31:'Numéro complet absent des résultats, suffixe 01 visible.',
32:'Date de naissance contradictoire. Fusion rejetée et absence de dossier de fusion.',
33:'Deux dates contradictoires sur une même ligne et identifiants privés masqués.',
38:'Paiement situé entre les deux visites datées dans la chronologie.',
141:'Vente refusée pour régime indéterminé. Lot relu disponible.',
144:'Référence 0000078 conservée dans le CSV téléchargé.',
201:'Position simulée. Précision de 6 m affichée dans le relevé.',
202:'Saisie projetée sans système de coordonnées refusée.',
203:'Import GeoJSON incomplet signalé comme non fermé.',
204:'Géométrie Point non compatible identifiée dans le rapport KML.',
205:'Coordonnées originales et distance de 110,77 m relues après projection.',
206:'Axes inversés. Avertissement de sortie de zone et aucun point importé après refus.',
207:'Doublon de code de borne refusé.',
209:'Rectangle 20 × 25 m, aire affichée de 500 m².',
210:'Tracé croisé rejeté. Aucun sommet retenu.',
211:'Frontière partagée sans conflit. Un tracé débordant est détecté séparément.',
212:'Saillie de 25 m² mesurée et dessinée hors de la parcelle mère.',
213:'Zone libre de 250 m² visible puis résorbée après classement.',
214:'Photographie de test retrouvée sur la borne B2 uniquement.',
215:'Tâche de réimplantation créée pour B2.',
216:'Déplacement de 1,11 m sur B2 dans la comparaison.',
218:'Quatre sommets affichés avec navigateur hors connexion.',
219:'SVG téléchargé avec échelle, nord, date et mention indicative.',
220:'SVG contrôlé sans détenteur, métadonnées, photo ni lien distant.',
223:'Doublon intertranche refusé et réaffectation de la fiche existante vérifiée.',
224:'Simulations de 12 et 20 lots comparées au stock inchangé.',
226:'6 000 m² vendables sur 10 000 m² après imputation des emprises.',
227:'Équipement scolaire exclu de la disponibilité commerciale.',
228:'Tarification de l’espace vert rejetée à la création et à la modification.',
232:'Écarts des deux partenaires de −7 500 000 et +7 500 000 F CFA.',
242:'Import avec surface invalide. Erreur localisée et bouton de confirmation bloqué.',
243:'Deux lignes affichées en aperçu et inventaire inchangé.',
244:'Deux lots numéro 12 conservés dans les îlots A et B.',
245:'12, 12 bis et 12 ter distincts dans un même îlot.',
246:'Filtre double façade contrôlé sur un inventaire de test.',
248:'Résultat commercial limité au lot attendu.',
251:'Ancienne désignation utilisée pour retrouver le lot attendu.',
255:'Vente du lot gelé techniquement refusée par le serveur.',
258:'QR du lot décodé. Ouverture autorisée puis contrôle d’accès entre agences.',
260:'Horloge de test avancée au lendemain. Disponibilité antérieure conservée après vente.',
280:'Rapport de travaux avec quantités mesurée et validée et paiement de 250 000 F CFA.',
286:'Coordonnées privées absentes du texte d’annonce.',
287:'Filigrane vérifié sur le JPEG exporté et fichier source inchangé.',
288:'Données EXIF GPS synthétiques et segment APP1 absents du JPEG téléchargé.',
400:'Plomberie présente dans le carnet, nom privé de l’occupant absent.',
401:'Seconde ouverture refusée et un seul guichet enregistré.',
415:'Même numéro de reçu après retransmission et une seule écriture de paiement.',
416:'Mention Duplicata dans la vue imprimable, journal inchangé. Impression physique non testée.',
418:'Théorique de 105 000 F CFA, écart enregistré de −5 000 F CFA.',
421:'Sur 300 000 F CFA, 30 000 de produits et 270 000 de fonds de tiers. Balance équilibrée.',
422:'Deux propriétaires homonymes présentent des soldes distincts de 90 000 et 180 000 F CFA.',
432:'90 001 refusés sur un disponible de 90 000. Le versement de 90 000 conserve le solde de l’autre mandant.',
468:'Contrôle de la copie destinée au partage et de ses champs privés.',
469:'Accès au lien révoqué refusé. La copie indépendante demeure disponible.',
470:'Accès du bailleur limité au périmètre de partage choisi.',
471:'Réservation enregistrée sans modification des formalités notariales.',
472:'Seconde location avec reçu distinct. Copie de la première location inchangée.',
474:'Réponse de vérification limitée à la référence confirmée, sans identité.',
475:'Modèle français retrouvé quand la traduction demandée manque.',
476:'Aperçus français et anglais sans numéro de pièce, nom sensible ni lien. Aucun envoi.',
483:'Import XLSX confirmé et relu après rechargement. Îlot 00045, lot 00078 et référence 000198. Périmètre limité aux lots.',
488:'Constat et image restaurés après fermeture complète et relance du navigateur sur le même profil.',
489:'Nouvelle tentative avec la même clé. Une seule visite supplémentaire enregistrée.',
491:'Intention restée locale après reconnexion et refus de relance. Inventaire serveur inchangé.',
499:'CSV de 25 modules limité au secteur choisi, sans nom ni téléphone des contacts.',
500:'Navigation de bureau et mobile à 1 440 et 390 px, aide, profil et déconnexion compris.'
}
operations={
 'EX013':'Réaffectation effective de la tâche ouverte et historique',
 'EX014':'Réaffectation avec conservation de la commission initiale',
 'EX138':'Fusion réelle, portes sources et ancien bail conservés',
 'EX179':'Mutation du lot, titulaire et date de prise d’effet relus',
 'EX252':'Division, parent inactif et conservation de la surface',
 'EX373':'Changement de bailleur, encaissement tardif et reçu antérieur intact'
}
output=[['Code','Priorité','Module','Fonctionnalité','Critère demandé','Résultat technique local','Parcours exécuté','Résultat observé sur la démo','Preuve du parcours','Test de la règle','Modes','Profils simulés','À vérifier en agence','Décision en agence','Appareil et version','Constat anonymisé']]
for e in catalog:
    k=e['id']
    r=receipt[k]
    t=tracking[k]
    assert (r[2],r[3])==(e['title'],e['criterion']) and t[2:4]==r[2:4],k
    tests=[]
    if k in forms:
        item,source=forms[k]
        assert item['ok'] and item['browser'] and item['revision']==(3 if k=='EX290' else 2) and item['caseType']==e['caseType'],k
        scope='Contrôle avec visa'
        action='Tableau de bord → '+e['caseType']+' → soumission → auto-visa refusé → second compte → rejeu refusé → redémarrage → réouverture'
        observed=' · '.join(str(a)+' = '+str(b) for a,b in item['metrics'].items()) or f"Révision {item['revision']} relue avec les détails enregistrés"
        tests.append(source+' · '+k)
        if k in effects:
            scope='Opération exécutée'
            action+=' → confirmation → rejeu sans double effet → redémarrage'
            effect,path=effects[k]
            observed=operations[k]+'. '+' · '.join(str(a)+' = '+str(b) for a,b in effect['metrics'].items())
            tests.append(path+' · '+k)
    else:
        scope='Parcours direct'
        action=t[7]
        observed=observations[int(k[2:])]
    if k in direct:
        tests.extend(direct[k])
    if k=='EX473':observed+=' · quarantaine contrôlée avant autorisation'
    output.append([k,r[1],f"{e['module']:02} · "+e['group'],e['title'],e['criterion'],scope,action,observed,' | '.join(tests),t[13],t[18],t[19],t[14],'À recueillir','',''])
assert len(output)==501 and sum(row[1]=='P1' for row in output)==340
with (proofs/'Recette-500.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f,delimiter=';',quoting=csv.QUOTE_ALL).writerows(output)
print('500 résultats individuels reliés. 429 contrôles, dont 6 opérations exécutées, et 71 parcours directs.')

# Conserver les 60 scénarios géographiques et les intitulés d'origine dans l'export étendu.
base=table(proofs/'Suivi-560.csv')
index={row[0]:row for row in output[1:]}
extended=[base[0]+['Résultat technique local','Scénario et preuve','Observation']]
for old in base[1:]:
    item=index.get(old[0])
    if item:
        row=old.copy()
        row[5]='Testé localement'
        row[6]=item[1]+' · '+item[5]+' · Avis en agence à recueillir'
        row[16]=item[5]
        row[20]=item[8]
        extended.append(row+[item[5],item[6]+' · '+item[8],item[7]])
    else:
        extended.append(old+['Scénario GEO',old[13],old[14]])
assert len(extended)==561 and len({r[1] for r in extended[1:]})==31
with (proofs/'Suivi-560-actualise.csv').open('w',encoding='utf-8-sig',newline='') as f:
    csv.writer(f,delimiter=';',quoting=csv.QUOTE_ALL).writerows(extended)
