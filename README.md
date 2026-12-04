# BelgeFolio — Patrimoine & Fiscalité Belge (Mac & Windows)

Application desktop cross-platform (**macOS** & **Windows**) conçue pour le suivi complet d'un portefeuille boursier et d'épargne (**actions, ETF, obligations, livrets réglementés, liquidités**) avec intégration **Yahoo Finance**, import **Trade Republic (CSV/PDF)** et moteur fiscal belge **2025–2026**.

## Fonctionnalités clés

- **Fiscalité Belge 2025–2026** :
  - **Taxe sur les plus-values 2026 (10 %)** : franchise annuelle de **10 000 €** (reportable jusqu'à 15 000 €), valorisation « photo » au **31/12/2025** (ou PMP historique si plus favorable jusqu'en 2030), méthode **FIFO** stricte sur les lots post-2026, déduction des moins-values de la même année, non-déductibilité légale des frais/TOB.
  - **TOB automatique** : taux **0,12 %** (plafond 1 300 €), **0,35 %** (1 600 €), **1,32 %** (4 000 € pour ETF capitalisants enregistrés FSMA BE), avec gestion de la date de migration **IBAN DE → BE** (ex. Trade Republic le 15/09/2026) et échéances bimestrielles MyMinfin/DivTax.
  - **Taxe Reynders (30 %)** sur fonds/ETF obligataires (> 10 % créances), sans double imposition avec la taxe de 10 %.
  - **Dividendes & Épargne** : récupération précompte actions **833 €** (codes 1437/2437, ETF exclus), intérêts livrets réglementés (**1 020 €** en 2026 / **1 050 €** en 2025), intérêts cash non réglementés (30 %), suivi BNB PCC / Cadre XIII et taxe comptes-titres (> 1 M€).
- **Service de synchronisation Yahoo Finance configurable** :
  - Fréquence au choix : **1×/jour** (heure fixe configurable), **5m / 15m / 30m / 1h**, ou **Manuel**.
  - Granularité au choix : **1 point/jour (`1d`)** ou **intraday (`15m` / `1h`)**, avec maintien dans la barre système.
- **Répartition Pays & Secteurs (Look-Through)** : agrégation pondérée automatique via Yahoo Finance (`quoteSummary`) + préréglages UCITS + éditeur manuel par actif.
- **Comparateur S&P 500 & MSCI World** : comparaison base 100 (TWR) et simulation DCA équivalente depuis le 1er achat.
- **Simulateur de vente « What-If »** & **Export Rapport Fiscal PDF / CSV**.

## Démarrage rapide (Développement)

```bash
npm install
npm run dev
```

## Tests & Vérifications

```bash
npm test
npm run typecheck
npm run build
```

## Données de test (dev) vs données réelles (version installée)

Les deux versions ne partagent **jamais** la même base :

| Version | Lancement | Dossier de données |
|---|---|---|
| **Test / dev** | `npm run dev` (fenêtre « BelgeFolio (DEV) ») | macOS : `~/Library/Application Support/BelgeFolio-Dev`<br>Windows : `%APPDATA%\BelgeFolio-Dev` |
| **Prod / installée** | App installée via le `.dmg` ou le `Setup.exe` | macOS : `~/Library/Application Support/BelgeFolio`<br>Windows : `%APPDATA%\BelgeFolio` |

- La version dev charge le jeu de démo à la création de sa base ; la version installée démarre **vide** (démo disponible dans Paramètres si besoin).
- Désinstaller ou mettre à jour l'app installée **ne supprime pas** ses données.
- Pensez à sauvegarder la base de prod via *Paramètres → Sauvegarder la base SQLite*.

## Créer les installeurs Mac (.dmg) & Windows (.exe)

```bash
npm run package:mac   # → release/BelgeFolio-<version>-mac-arm64.dmg (Apple Silicon)
npm run package:win   # → release/BelgeFolio-Setup-<version>.exe (Windows x64)
```

Les deux commandes fonctionnent depuis un Mac (le build Windows est fait en cross-compilation).
Le workflow GitHub Actions *Build Mac & Windows Installers* produit aussi les deux installeurs
(lancement manuel ou tag `v*`).

## Installation

**macOS** : ouvrir le `.dmg`, glisser *BelgeFolio* dans *Applications*.
L'app n'est pas signée avec un certificat Apple : au premier lancement, faire clic droit → *Ouvrir*.
Si macOS indique que l'app est « endommagée » (fichier téléchargé), lancer une fois :

```bash
xattr -cr /Applications/BelgeFolio.app
```

**Windows** : lancer `BelgeFolio-Setup-<version>.exe`. L'installeur n'est pas signé :
si SmartScreen s'affiche, cliquer sur *Informations complémentaires* → *Exécuter quand même*.
