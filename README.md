# FABRICE AI PRONOSTICS — version 1

Application web mobile-first avec serveur Node.js. Elle récupère les matchs via API-Football, puis permet d'ouvrir une analyse individuelle avec les prédictions et cotes disponibles chez le fournisseur.

## Important : ce que cette version fait et ne fait pas

- Affiche les rencontres disponibles pour une date.
- Recherche par équipe ou compétition.
- Charge les prédictions et cotes d'un match à la demande.
- Affiche les pourcentages 1X2 fournis par l'API, sans les inventer.
- Affiche les marchés retournés par le fournisseur.
- N'affirme PAS que les cotes sont celles de 1xBet.
- Ne promet aucun taux de réussite et ne garantit aucun gain.
- Ne couvre pas encore automatiquement tous les marchés de tous les bookmakers.
- Ne fait pas encore de pronostics IA personnalisés ni de suivi historique des résultats.

## Prérequis

- Compte GitHub.
- Compte Render.
- Clé API-Football depuis https://www.api-football.com/
- Un navigateur récent.

La couverture et les limites dépendent de l'abonnement API-Football. Vérifier les compétitions et la disponibilité des cotes avant de payer.

## Déploiement depuis un téléphone Android

### A. Mettre le code sur GitHub

1. Télécharger et décompresser le ZIP.
2. Ouvrir https://github.com/ dans Chrome.
3. Créer un dépôt nommé `fabrice-ai-pronostics`.
4. Ajouter les fichiers et dossiers du projet à la racine du dépôt (pas le ZIP lui-même).
5. Vérifier que `package.json`, `server.js`, `render.yaml`, `README.md` et le dossier `public` apparaissent à la racine.

### B. Déployer sur Render

1. Ouvrir https://render.com/ et se connecter.
2. Choisir **New +** puis **Web Service**.
3. Connecter GitHub et sélectionner `fabrice-ai-pronostics`.
4. Vérifier :
   - Runtime : Node
   - Build Command : `npm install`
   - Start Command : `npm start`
5. Choisir le plan adapté, puis créer le service.
6. Dans **Environment**, ajouter :
   - Key : `API_FOOTBALL_KEY`
   - Value : ta vraie clé API-Football
   - Key : `APP_TIMEZONE`
   - Value : `Africa/Ouagadougou`
7. Enregistrer puis redéployer.
8. Ouvrir l'adresse `https://...onrender.com`.

Ne mets jamais ta clé API dans un fichier HTML, JavaScript du navigateur, capture d'écran ou dépôt GitHub.

### C. Vérifier le serveur

Ouvrir `https://TON-SERVICE.onrender.com/api/health`.
Le résultat doit contenir `"status":"ok"` et `"providerConfigured":true`.

Choisir une date dans l'application. Si aucun match n'apparaît, vérifier la date, la couverture de l'API et les journaux Render.

## Installer comme application sur Android

1. Ouvrir l'adresse Render de l'application dans Chrome.
2. Ouvrir le menu ⋮ de Chrome.
3. Choisir **Installer l'application** ou **Ajouter à l'écran d'accueil** si cette option est proposée.
4. Suivre les instructions Android.

Cela installe la version web progressive (PWA). Un véritable APK autonome pourra être préparé ensuite avec une solution Android/TWA après que le site HTTPS sera opérationnel. Ne pas télécharger d'APK depuis un site inconnu.

## Routes du serveur

- `GET /api/health`
- `GET /api/matches?date=AAAA-MM-JJ`
- `GET /api/analyze/ID_DU_MATCH`

## Prochaine version à construire

1. Tester la disponibilité réelle des marchés 1xBet ou d'un fournisseur de cotes autorisé.
2. Ajouter un moteur probabiliste documenté et calibré par marché.
3. Enregistrer les prédictions avant les matchs et les résultats après les matchs.
4. Mesurer le taux de réussite, le rendement (ROI), la calibration et la taille des échantillons.
5. Ajouter les comptes utilisateurs, les rôles et la protection des données avant l'ouverture publique.

## Sécurité et responsabilité

Cette base est un prototype public, pas encore une plateforme de pronostics commerciaux prête à accueillir des abonnés. Avant ouverture publique : ajouter authentification, limitation renforcée, journalisation, politique de confidentialité, conditions d'utilisation, sauvegardes et conformité aux lois applicables. Les paris comportent un risque de perte financière.
