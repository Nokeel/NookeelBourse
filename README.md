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

## Empaquetage Mac (.dmg) & Windows (.exe)

```bash
# Sur macOS :
npm run package:mac

# Sur Windows :
npm run package:win
```
