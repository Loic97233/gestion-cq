# Guide de configuration — Département Contrôle Qualité

## Vue d'ensemble

Cette app utilise **Google Apps Script** comme backend (aucun serveur ni Google Cloud Console requis).
Toutes les données sont stockées dans **Google Sheets**.

---

## ÉTAPE 1 — Créer le Google Sheet

1. Allez sur [sheets.google.com](https://sheets.google.com) et créez une **nouvelle feuille de calcul**.
2. Donnez-lui un nom, par exemple : `CQ - Département Contrôle Qualité`.
3. Copiez l'**ID du Sheet** depuis l'URL :
   ```
   https://docs.google.com/spreadsheets/d/  ← VOTRE_ID_ICI  /edit
   ```
   L'ID est la longue chaîne de caractères entre `/d/` et `/edit`.
4. Gardez cet ID sous la main.

> Les onglets (`Membres`, `Prospects`, `Config`) seront créés **automatiquement** au premier usage.

---

## ÉTAPE 2 — Créer le Google Apps Script

1. Dans votre Google Sheet, cliquez sur le menu **Extensions → Apps Script**.
2. Un éditeur de code s'ouvre. Supprimez le contenu par défaut.
3. Copiez **intégralement** le contenu du fichier `Code.gs` (fourni avec cette app).
4. Collez-le dans l'éditeur.
5. **Modifiez les deux lignes de configuration en haut du fichier** :

```javascript
const ADMIN_PASSWORD = 'ChangezmoidPassword123'; // ← Choisissez votre mot de passe
const SPREADSHEET_ID  = 'VOTRE_SHEET_ID_ICI';    // ← Collez l'ID du Step 1
```

6. Cliquez sur **💾 Enregistrer** (Ctrl+S) et nommez le projet, par ex. `CQ-Backend`.

---

## ÉTAPE 3 — Déployer le script comme Web App

1. Dans l'éditeur Apps Script, cliquez sur le bouton **Déployer** (en haut à droite).
2. Choisissez **Nouveau déploiement**.
3. Cliquez sur l'icône ⚙️ à côté de "Type" et sélectionnez **Application Web**.
4. Configurez ainsi :
   - **Description** : `CQ App v1`
   - **Exécuter en tant que** : `Moi` (votre compte Google)
   - **Personnes ayant accès** : `Tout le monde`
5. Cliquez sur **Déployer**.
6. Google vous demande d'**autoriser l'accès** — cliquez sur **Autoriser** et suivez les étapes.
   - Si un avertissement "Cette application n'est pas vérifiée" apparaît, cliquez sur **Avancé → Accéder à CQ-Backend**.
7. Une fois déployé, copiez l'**URL de l'application Web** — elle ressemble à :
   ```
   https://script.google.com/macros/s/AKfycb.../exec
   ```

---

## ÉTAPE 4 — Configurer le frontend

1. Ouvrez le fichier `config.js` dans un éditeur de texte (Notepad, VS Code…).
2. Remplacez la valeur de `SCRIPT_URL` par l'URL copiée à l'étape 3 :

```javascript
const APP_CONFIG = {
  SCRIPT_URL: 'https://script.google.com/macros/s/AKfycb.../exec',
  // ... reste inchangé
};
```

3. Sauvegardez le fichier.

---

## ÉTAPE 5 — Lancer l'application

Ouvrez simplement le fichier `index.html` dans un navigateur (double-clic), ou déployez-le sur :
- **GitHub Pages** (gratuit) : parfait pour y accéder depuis n'importe quel appareil
- Un simple serveur web local

> **Pour GitHub Pages** : committez les fichiers du dossier `gestion-cq/` dans un repo GitHub,
> activez GitHub Pages dans les paramètres du repo (Settings → Pages → Deploy from branch: main).
> Votre URL sera `https://votre-pseudo.github.io/votre-repo/gestion-cq/`.

---

## ÉTAPE 6 — Premier test

1. Ouvrez l'app dans le navigateur.
2. Cliquez sur **Nouveau membre** et remplissez le formulaire → vérifiez dans votre Google Sheet.
3. Cliquez sur **🔒 Admin**, entrez votre mot de passe → vérifiez l'accès au dashboard.

---

## En cas de problème

| Problème | Solution |
|---|---|
| "Erreur de connexion" sur le login | Vérifiez `SCRIPT_URL` dans `config.js` |
| "Accès non autorisé" | Vérifiez que le mot de passe dans `Code.gs` correspond |
| "Exception: Unexpected error" | Vérifiez `SPREADSHEET_ID` dans `Code.gs` |
| Le sheet ne se remplit pas | Re-déployez le script avec un **nouveau déploiement** (pas "Mettre à jour") après chaque modification |
| CORS error dans la console | Assurez-vous que l'accès est bien "Tout le monde" dans les paramètres de déploiement |

> ⚠️ **Important** : Après chaque modification de `Code.gs`, vous devez créer un **nouveau déploiement**
> (pas juste "Mettre à jour") pour que les changements soient pris en compte.

---

## Structure du Google Sheet créée automatiquement

| Onglet | Contenu |
|---|---|
| `Membres` | Fiche de chaque membre du département |
| `Prospects` | Fiches prospects des sessions de recrutement |
| `Config` | Objectif annuel de recrutement et autres paramètres |

---

## Sécurité

- Le mot de passe admin est stocké dans `Code.gs` (côté serveur Google) — il n'est **jamais exposé** dans le code frontend.
- Les formulaires publics (Nouveau membre, Prospect) ne nécessitent aucun mot de passe.
- La session admin est conservée dans `sessionStorage` (effacée à la fermeture du navigateur).
- Pour changer le mot de passe : modifiez `ADMIN_PASSWORD` dans `Code.gs` et re-déployez.
