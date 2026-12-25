# Installation et choix de service

Pour un nouveau dossier, choisir le service à l’inscription. À la première ouverture de l’espace en production, le responsable confirme la configuration de l’agence si la plateforme ne l’a pas encore attribuée. Le super administrateur peut ensuite la modifier dans Abonnements. Le poste de démonstration principal garde son fonctionnement sans assistant obligatoire.

| Volet | Fourchette annuelle en FCFA | Tableau de bord |
|---|---:|---|
| Gestion locative | 150 000 à 250 000 | Loyers et reversements |
| Gestion foncière | 150 000 à 350 000 | Lots, disponibilité, ventes et prospection |
| Locatif et foncier | 250 000 à 500 000 | Indicateurs fonciers et point locatif |

Le tarif annuel comprend installation, activation et service après-vente. Pour chaque volet, renseigner le montant convenu avant de valider la proforma. Aucun prélèvement automatique. Les documents et abonnements précédents gardent leur historique. Le volet personnalise l’interface. Les habilitations déterminent séparément les droits du compte.

## Choisir le menu de gestion

Dans une agence mixte, ouvrez **Menu** sur téléphone ou utilisez la barre latérale sur ordinateur. **Locatif** regroupe les baux, les loyers, les cautions et l’entretien. **Foncier** donne accès aux lotissements, aux lots et, selon les droits du compte, au registre cadastral, à la carte GPS et au bornage. Les clients, les biens, les mandats, la prospection et les outils communs restent accessibles dans les deux menus.

Le choix du menu est mémorisé pour ce compte et cette agence sur cet appareil. La recherche globale reste disponible pour passer directement à une rubrique autorisée. Une agence avec un seul service voit directement le menu correspondant.

## Installer et actualiser

Utiliser le bouton d’installation dans le navigateur HTTPS ou dans le compte. Sur iPhone, utiliser Safari puis Partager et Sur l’écran d’accueil. Ouvrir l’icône de l’application et terminer l’activation du poste. La configuration d’un nouveau poste web demande une installation lorsque le navigateur propose cette possibilité. L’autorisation du système reste nécessaire. L’application déjà installée et les navigateurs sans invite native restent utilisables.

Sur le web, le service worker vérifie les fichiers publics de la nouvelle interface avant de l’activer. Une actualisation reprend la version téléchargée. En cas de saisie, terminer l’opération puis actualiser. Hors connexion, conserver le profil du navigateur. Ne pas effacer le stockage tant que des opérations restent à synchroniser. Les APK et exécutables Windows nécessitent leurs propres mises à jour.

## Préproduction

Pour essayer une nouvelle version sans toucher aux vraies données, lancer un second service avec `docker-compose.preprod.yml`. Copier `.env` vers `.env.preprod`, puis changer `PORT`, `MFA_KEY`, `VAULT_KEY` et les accès. La commande complète figure en tête du fichier.

Un bandeau brun signale la préproduction sur chaque écran. Les courriels des clients, les avis sur téléphone et les appels vers d’autres logiciels ne partent pas. Seul le courriel d’essai part. Paystack n’accepte que sa clé de test.

## Exploitation

- Sur une fiche Studio, la pièce principale, la douche et la cuisine sont uniques. Pour un logement de plusieurs pièces, préciser les salons et les chambres. Les cours, garages, jardins et piscines sont des équipements.
- Les appels de loyer sont générés pour les échéances couvertes par mandat ou terme visé. Le registre hors charges reste indicatif. Un écart après modification du bail demande une revue. Contrôler le rapprochement avec le loyer contractuel avant d’encaisser une échéance avec avance, franchise ou prorata.
- Après rejet d’un chèque, vérifier chaque reçu ventilé avant d’encaisser le remplacement. Le visa conserve l’historique et ne provoque aucun virement.
- La division interne d’un lot conserve la filiation. Les nouvelles parcelles restent sous gel technique jusqu’à revue. Renseigner les identifiants, surfaces, plans et prix validés avant commercialisation.
- Dans Conformité, examiner les dossiers prioritaires et préparer les tâches. Faire vérifier titres, plans et pièces par les autorités et professionnels compétents. Le diagnostic est indicatif, les simulations de droits ne donnent aucun accès interagences.
