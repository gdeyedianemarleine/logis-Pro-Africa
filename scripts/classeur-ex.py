"""Usage après bilan-ex.py, avec XlsxWriter installé."""
import csv
import sys
from pathlib import Path
import xlsxwriter

folder=Path(sys.argv[1])
with (folder/'Recette-500.csv').open(encoding='utf-8-sig',newline='') as f:
    header,*data=csv.reader(f,delimiter=';')
assert len(data)==500 and all(len(row)==16 and row[0]==f'EX{i:03}' for i,row in enumerate(data,1))
automation=(folder/'Automatisations-411.csv').exists()
controlled=(folder/'Effets-369.csv').exists()
land=(folder/"Tableau-foncier.csv").exists()
updated=automation or any(r[5]=='Résultat au dossier' for r in data)
book=xlsxwriter.Workbook(folder/'Recette-500.xlsx',{'strings_to_formulas':False,'strings_to_urls':False})
home=book.add_worksheet('Vue agence')
tests=book.add_worksheet('Essais')
def style(bg,fg='#153A4C',size=10,bold=False,center=False):
    return book.add_format({'font_name':'Calibri','bg_color':bg,'font_color':fg,'font_size':size,'bold':bold,
        'align':'center' if center else 'left','valign':'vcenter','text_wrap':True,'indent':0 if center else 1})
navy=style('#10314C','white',17,True)
teal=style('#096B67','white',10,True,True)
gold=style('#FFF0C5')
link=style('#C5EFE8','#065555',10,True,True)
rows=[style(c) for c in ['#EDF4F8','#FFFFFF']]
nums=[style(c,center=True,bold=True) for c in ['#EDF4F8','#FFFFFF']]
for page in [home,tests]:
    page.hide_gridlines(2)
    page.set_landscape()
    page.fit_to_pages(1,0)
    page.set_row(0,40)
home.set_column('A:A',35)
home.set_column('B:I',13)
home.merge_range('A1:I1','LOGIS PRO AFRICA    /    Recette des 500 exigences historiques',navy)
for i,s in enumerate([
 '500 parcours locaux sur données fictives. 429 dossiers avec visa et 71 parcours directs. Six procédures spécialisées sont comprises dans les 429.',
 'Un visa confirme le contrôle interne. Les colonnes G à J indiquent le traitement réellement testé et les preuves. Les limites à reprendre figurent dans la colonne M.',
 'Sélectionnez Ouvrir, puis filtrez par code ou priorité. Après essai en agence, renseignez les colonnes jaunes N à P sans identité, mot de passe ou document personnel.'
],1):
    if controlled and i==1:
        s='369 activités reprises sur les 411 avec registre. Les essais comparent une opération avec activation et avec visa seul. Les 89 autres résultats historiques sont conservés.'
    if land and i==1:
        s='500 contrôles locaux sur données fictives. 411 comparaisons avec et sans activation, 18 opérations liées et 71 parcours directs. Voir Tableau foncier pour les accès selon le profil.'
    home.merge_range(i,0,i,8,s,rows[i%2])
    home.set_row(i,32)
home.write_row(5,0,['Module','P1','P2','Registres 411' if automation else 'Résultat interne','Fiche modifiée ou opération','Directs','Validés en agence','À corriger','Détail'] if updated else ['Module','P1','P2','Visas seuls','Effets testés après visa','Directs','Validés en agence','À corriger','Détail'],teal)
home.set_row(5,37)
for i in range(25):
    block=data[i*20:i*20+20]
    assert len({r[2] for r in block})==1
    x=i+6
    first=i*20+3
    home.set_row(x,26)
    home.write(x,0,block[0][2],rows[i%2])
    for j,(key,label) in enumerate([('B','P1'),('B','P2'),('F','Contrôle avec visa'),('F','Opération exécutée'),('F','Parcours direct'),('N','Validé'),('N','À corriger')],1):
        categories=[label]
        if updated and j==3:
            categories=['Refus vérifié','Enrichissement vérifié','Refus et enrichissement'] if controlled else ['Contrôle en écriture testé','Registre calculé'] if automation else ['Résultat au dossier','Suivi avec échéance']
        elif updated and j==4:
            categories.append('Écriture sur fiche liée')
        count=sum(r[ord(key)-65] in categories for r in block)
        home.write_formula(x,j,'='+'+'.join(f'COUNTIF(Essais!{key}{first}:{key}{first+19},"{category}")' for category in categories),nums[i%2],count)
    home.write_url(x,8,f'internal:Essais!A{first}',link,'Ouvrir')
home.write('A32','Total',teal)
home.set_row(31,32)
internal=sum(r[5] in ['Refus vérifié','Enrichissement vérifié','Refus et enrichissement','Résultat au dossier','Suivi avec échéance','Contrôle avec visa','Registre calculé','Contrôle en écriture testé'] for r in data)
for c,n in zip('BCDEFGH',[340,160,internal,429-internal,71,sum(r[13]=='Validé' for r in data),sum(r[13]=='À corriger' for r in data)]):
    home.write_formula(c+'32',f'=SUM({c}7:{c}31)',teal,n)
home.freeze_panes(6,1)
tests.merge_range('A1:P1','Essais locaux    /    Les colonnes jaunes sont réservées à la recette en agence',navy)
tests.write_row(1,0,header,teal)
tests.set_row(1,36)
for j,width in enumerate([12,10,24,34,40,23,44,62,35,72,23,54,46,22,22,50]):
    tests.set_column(j,j,width)
for i,row in enumerate(data,2):
    tests.set_row(i,140)
    for j,val in enumerate(row):
        tests.write(i,j,val,gold if j>=13 else nums[i%2] if j in [0,1,5] else rows[i%2])
tests.data_validation('N3:N502',{'validate':'list','source':['À recueillir','Validé','À corriger','Bloqué','Sans objet']})
tests.freeze_panes(2,2)
tests.autofilter('A2:P502')
tests.repeat_rows(0,1)
if automation:
    details=book.add_worksheet('Automatisations')
    with (folder/'Automatisations-411.csv').open(encoding='utf-8-sig',newline='') as f:
        heads,*cases=csv.reader(f,delimiter=';')
    assert len(cases)==411 and len(heads)==12
    details.hide_gridlines(2)
    details.merge_range('A1:L1','Automatisations · 411 scénarios de démonstration',navy)
    details.set_row(0,36)
    details.write_row(1,0,heads,teal)
    details.set_row(1,56)
    for j,w in enumerate([12,24,10,34,40,10,20,21,19,45,42,50]):
        details.set_column(j,j,w)
    for i,r in enumerate(cases,2):
        r[5]=int(r[5])
        details.write_row(i,0,r,rows[i%2])
        details.set_row(i,110)
    details.freeze_panes(2,1)
    details.autofilter('A2:L413')
    home.write_url('A34','internal:Automatisations!A1',link,'Voir les 411 scénarios')
    home.set_row(33,32)
if controlled:
    with (folder/'Effets-369.csv').open(encoding='utf-8-sig',newline='') as f:
        headers,*effects=csv.reader(f,delimiter=';')
    assert len(effects)==369 and all(len(r)==12 for r in effects)
    follow=book.add_worksheet('Effets 369')
    follow.hide_gridlines(2)
    follow.set_landscape()
    follow.fit_to_pages(1,0)
    follow.merge_range('A1:L1','Effets vérifiés · 369 parcours avec une base témoin',navy)
    follow.set_row(0,40)
    follow.write_row(1,0,headers,teal)
    follow.set_row(1,38)
    for j,w in enumerate([12,10,24,34,42,25,27,15,15,68,41,36]):
        follow.set_column(j,j,w)
    for i,r in enumerate(effects,2):
        follow.write_row(i,0,r,rows[i%2])
        follow.set_row(i,min(400,max(110,18*(r[9].count(chr(10))+len(r[9])//55+2))))
    follow.freeze_panes(2,2)
    follow.autofilter('A2:L371')
    follow.repeat_rows(0,1)
    home.write_url('A35',"internal:'Effets 369'!A1",link,'Ouvrir les 369 comparaisons')
    home.set_row(34,34)
    for i,value in enumerate(['Refus vérifié','Enrichissement vérifié','Refus et enrichissement'],36):
        home.write(i,0,value,rows[i%2])
        home.write_formula(i,1,f"=COUNTIF('Effets 369'!F3:F371,\"{value}\")",nums[i%2],sum(r[5]==value for r in effects))
        home.set_row(i,26)
if land:
    with (folder/'Tableau-foncier.csv').open(encoding='utf-8-sig',newline='') as f:
        headings,*access=csv.reader(f,delimiter=';')
    assert len(access)==312 and all(len(r)==9 for r in access)
    page=book.add_worksheet('Tableau foncier')
    page.hide_gridlines(2)
    page.freeze_panes(2,1)
    page.set_landscape()
    page.fit_to_pages(1,0)
    page.set_row(0,40)
    page.merge_range('A1:H1','Gestion foncière · disponibilité par profil et par service',navy)
    page.write_url('I1',"internal:'Vue agence'!A1",link,'Retour au bilan')
    page.set_row(1,44)
    page.write_row(1,0,headings,teal)
    page.autofilter(1,0,len(access)+1,8)
    for j,width in enumerate([12,26,48,21,21,21,21,21,27]):
        page.set_column(j,j,width)
    for i,row in enumerate(access,2):
        page.set_row(i,58)
        for j,value in enumerate(row):
            page.write(i,j,value,gold if value=='Accès réservé' else rows[i%2])
    home.write_url('A36',"internal:'Tableau foncier'!A1",link,'312 entrées foncières')
    home.set_row(35,26)
book.close()
