import {
  Account,
  Asset,
  BelgianTaxReport,
  CapitalGainSaleDetail,
  FifoLotBreakdown,
  SimulationInput,
  SimulationResult,
  TaxYearSettings,
  TobPeriodSummary,
  Transaction
} from '../types';

const EEA_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU',
  'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES',
  'SE', 'IS', 'LI', 'NO'
]);

export function getDefaultTaxSettings(year: number): TaxYearSettings {
  if (year <= 2025) {
    return {
      year,
      cgt_rate: 0,
      cgt_annual_exemption_eur: 0,
      cgt_carryforward_eur: 0,
      dividend_exemption_eur: 833,
      is_couple: false,
      regulated_savings_exemption_eur: 1050,
      reynders_rate: 0.3,
      securities_account_tax_threshold_eur: 1000000,
      securities_account_tax_rate: 0.003
    };
  }
  return {
    year,
    cgt_rate: 0.1,
    cgt_annual_exemption_eur: 10000,
    cgt_carryforward_eur: 0,
    dividend_exemption_eur: 833,
    is_couple: false,
    regulated_savings_exemption_eur: 1020,
    reynders_rate: 0.3,
    securities_account_tax_threshold_eur: 1000000,
    securities_account_tax_rate: 0.003
  };
}

export function determineTobRate(asset: Asset): { rate: number; cap: number; reason: string } {
  if (asset.tob_rate_override != null && asset.tob_rate_override >= 0) {
    const r = asset.tob_rate_override;
    const cap = r >= 0.01 ? 4000 : r >= 0.003 ? 1600 : r > 0 ? 1300 : 0;
    return { rate: r, cap, reason: 'Taux TOB personnalisé' };
  }

  if (asset.asset_class === 'savings' || asset.asset_class === 'cash') {
    return { rate: 0, cap: 0, reason: 'Épargne / liquidités exonérées de TOB' };
  }

  if (asset.asset_class === 'bond') {
    return { rate: 0.0012, cap: 1300, reason: 'Obligation (0,12 % — plafond 1 300 €)' };
  }

  if (asset.asset_class === 'stock') {
    return { rate: 0.0035, cap: 1600, reason: 'Action individuelle (0,35 % — plafond 1 600 €)' };
  }

  // ETF / Fonds
  const domicile = (asset.domicile_country || '').toUpperCase();
  const isEea = EEA_COUNTRIES.has(domicile);

  if (!isEea && domicile.length === 2) {
    return { rate: 0.0035, cap: 1600, reason: `Fonds/ETF hors EEE (${domicile}) — 0,35 %` };
  }

  if (asset.distribution_policy === 'acc' && asset.is_fsma_registered_be) {
    return {
      rate: 0.0132,
      cap: 4000,
      reason: 'ETF capitalisant enregistré en Belgique (FSMA) — 1,32 % (plafond 4 000 €)'
    };
  }

  if (asset.distribution_policy === 'acc') {
    return {
      rate: 0.0012,
      cap: 1300,
      reason: 'ETF capitalisant EEE non enregistré en Belgique — 0,12 % (plafond 1 300 €)'
    };
  }

  return {
    rate: 0.0012,
    cap: 1300,
    reason: 'ETF distribuant EEE — 0,12 % (plafond 1 300 €)'
  };
}

export function computeTobEur(grossAmountEur: number, rate: number, cap: number): number {
  if (grossAmountEur <= 0 || rate <= 0) return 0;
  return Math.min(Math.round(grossAmountEur * rate * 100) / 100, cap);
}

export function getLastWorkingDayOfMonth(year: number, month1to12: number): string {
  const d = new Date(Date.UTC(year, month1to12, 0)); // Dernier jour du mois
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) {
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return d.toISOString().slice(0, 10);
}

const BI_MONTHLY_LABELS = [
  'Janvier – Février',
  'Mars – Avril',
  'Mai – Juin',
  'Juillet – Août',
  'Septembre – Octobre',
  'Novembre – Décembre'
];

export function getTobPeriodInfo(dateStr: string): {
  period_key: string;
  period_label: string;
  deadline_date: string;
} {
  const year = Number(dateStr.slice(0, 4));
  const month = Number(dateStr.slice(5, 7)); // 1..12
  const biIndex = Math.floor((month - 1) / 2); // 0..5
  const startMonth = String(biIndex * 2 + 1).padStart(2, '0');
  const endMonth = String(biIndex * 2 + 2).padStart(2, '0');
  const periodEndMonth = biIndex * 2 + 2;

  let deadlineYear = year;
  let deadlineMonth = periodEndMonth + 2;
  if (deadlineMonth > 12) {
    deadlineMonth -= 12;
    deadlineYear += 1;
  }

  return {
    period_key: `${year}-${startMonth}_${endMonth}`,
    period_label: `${BI_MONTHLY_LABELS[biIndex]} ${year}`,
    deadline_date: getLastWorkingDayOfMonth(deadlineYear, deadlineMonth)
  };
}

export function isAccountBelgianAtDate(account: Account | undefined, dateStr: string): boolean {
  if (!account) return false;
  if (account.iban_type === 'BE') {
    if (!account.be_migration_date) return true;
    return dateStr >= account.be_migration_date;
  }
  if (account.be_migration_date && dateStr >= account.be_migration_date) {
    return true;
  }
  return false;
}

interface Post2026Lot {
  date: string;
  qtyRemaining: number;
  fiscalUnitBasisEur: number;
  economicUnitBasisEur: number;
}

interface AssetTaxState {
  pre2026Qty: number;
  pre2026GrossCostEur: number;
  pre2026EconomicCostEur: number;
  post2026Lots: Post2026Lot[];
}

export interface AssetPoolSnapshot {
  pre2026Qty: number;
  pre2026FiscalUnitBasisEur: number;
  pre2026EconomicUnitBasisEur: number;
  post2026Lots: Post2026Lot[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeCapitalGainsForYear(
  transactions: Transaction[],
  assetsMap: Map<string, Asset>,
  accountsMap: Map<string, Account>,
  year: number,
  settings: TaxYearSettings
): {
  sales: CapitalGainSaleDetail[];
  assetSnapshots: Map<string, AssetPoolSnapshot>;
  reyndersBaseTotal: number;
  reyndersTaxTotal: number;
  totalGrossGains: number;
  totalGrossLosses: number;
  netCgtBase: number;
  exemptionAvailable: number;
  exemptionUsed: number;
  exemptionRemaining: number;
  carryforwardNextYear: number;
  taxableAfterExemption: number;
  estimatedCgtTax: number;
  alreadyWithheldCgt: number;
} {
  const sorted = [...transactions]
    .filter((t) => (t.type === 'BUY' || t.type === 'SELL') && t.asset_id)
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      if (a.type === b.type) return (a.created_at || '').localeCompare(b.created_at || '');
      return a.type === 'BUY' ? -1 : 1; // Achat avant vente le même jour
    });

  const states = new Map<string, AssetTaxState>();
  const sales: CapitalGainSaleDetail[] = [];

  for (const tx of sorted) {
    const assetId = tx.asset_id!;
    const asset = assetsMap.get(assetId);
    if (!asset) continue;
    if (asset.asset_class === 'savings' || asset.asset_class === 'cash') continue;

    let state = states.get(assetId);
    if (!state) {
      state = {
        pre2026Qty: 0,
        pre2026GrossCostEur: 0,
        pre2026EconomicCostEur: 0,
        post2026Lots: []
      };
      states.set(assetId, state);
    }

    const txYear = Number(tx.date.slice(0, 4));
    const grossEur =
      tx.gross_amount_eur > 0
        ? tx.gross_amount_eur
        : tx.quantity * tx.unit_price * (tx.fx_rate_to_eur || 1);

    if (tx.type === 'BUY') {
      if (tx.date < '2026-01-01') {
        state.pre2026Qty += tx.quantity;
        state.pre2026GrossCostEur += grossEur;
        state.pre2026EconomicCostEur += grossEur + tx.fee_eur + tx.tob_eur;
      } else {
        const qty = tx.quantity > 0 ? tx.quantity : 1;
        state.post2026Lots.push({
          date: tx.date,
          qtyRemaining: tx.quantity,
          fiscalUnitBasisEur: grossEur / qty,
          economicUnitBasisEur: (grossEur + tx.fee_eur + tx.tob_eur) / qty
        });
      }
      continue;
    }

    // SELL
    let remainingToSell = tx.quantity;
    let fiscalCostBasisEur = 0;
    let economicCostBasisEur = 0;
    const lotsUsed: FifoLotBreakdown[] = [];

    // 1. Consommer le pool pré-2026 en premier
    if (state.pre2026Qty > 1e-9 && remainingToSell > 1e-9) {
      const qtyFromPre = Math.min(state.pre2026Qty, remainingToSell);
      const historicalPmp = state.pre2026GrossCostEur / state.pre2026Qty;
      const economicPmp = state.pre2026EconomicCostEur / state.pre2026Qty;

      let unitFiscalBasis = historicalPmp;
      let photoUsed = false;

      if (tx.date >= '2026-01-01') {
        const photo2025 = asset.price_2025_12_31_eur;
        if (photo2025 != null && photo2025 > 0) {
          if (txYear <= 2030) {
            // Option jusqu'au 31/12/2030 : max(photo 31/12/2025, prix d'achat historique)
            if (photo2025 >= historicalPmp) {
              unitFiscalBasis = photo2025;
              photoUsed = true;
            }
          } else {
            unitFiscalBasis = photo2025;
            photoUsed = true;
          }
        }
      }

      const preFiscalCost = qtyFromPre * unitFiscalBasis;
      const preEconomicCost = qtyFromPre * economicPmp;
      fiscalCostBasisEur += preFiscalCost;
      economicCostBasisEur += preEconomicCost;

      // Diminuer le stock pré-2026 proportionnellement au coût historique
      state.pre2026GrossCostEur -= qtyFromPre * historicalPmp;
      state.pre2026EconomicCostEur -= preEconomicCost;
      state.pre2026Qty -= qtyFromPre;
      if (state.pre2026Qty < 1e-9) {
        state.pre2026Qty = 0;
        state.pre2026GrossCostEur = 0;
        state.pre2026EconomicCostEur = 0;
      }

      remainingToSell -= qtyFromPre;
      lotsUsed.push({
        source: 'PRE_2026_POOL',
        acquisition_date: 'Avant 2026',
        quantity_used: qtyFromPre,
        unit_basis_eur: round2(unitFiscalBasis),
        photo_2025_used: photoUsed,
        cost_basis_eur: round2(preFiscalCost)
      });
    }

    // 2. Consommer les lots post-2026 en strict FIFO
    while (remainingToSell > 1e-9 && state.post2026Lots.length > 0) {
      const lot = state.post2026Lots[0];
      const qtyFromLot = Math.min(lot.qtyRemaining, remainingToSell);
      const lotFiscalCost = qtyFromLot * lot.fiscalUnitBasisEur;
      const lotEconomicCost = qtyFromLot * lot.economicUnitBasisEur;

      fiscalCostBasisEur += lotFiscalCost;
      economicCostBasisEur += lotEconomicCost;
      lot.qtyRemaining -= qtyFromLot;
      remainingToSell -= qtyFromLot;

      lotsUsed.push({
        source: 'POST_2026_FIFO',
        acquisition_date: lot.date,
        quantity_used: qtyFromLot,
        unit_basis_eur: round2(lot.fiscalUnitBasisEur),
        cost_basis_eur: round2(lotFiscalCost)
      });

      if (lot.qtyRemaining <= 1e-9) {
        state.post2026Lots.shift();
      }
    }

    if (txYear === year) {
      const grossGain = grossEur - fiscalCostBasisEur;
      const economicGain = grossEur - tx.fee_eur - tx.tob_eur - economicCostBasisEur;

      let reyndersBase = 0;
      let reyndersTax = 0;
      if (
        (asset.asset_class === 'etf' || asset.asset_class === 'bond') &&
        asset.bond_ratio_pct > 10 &&
        grossGain > 0
      ) {
        reyndersBase =
          tx.reynders_gain_eur != null
            ? Math.min(grossGain, Math.max(0, tx.reynders_gain_eur))
            : grossGain * (asset.bond_ratio_pct / 100);
        reyndersTax = reyndersBase * settings.reynders_rate;
      }

      // Éviter la double imposition : la part soumise à Reynders (30%) est soustraite de l'assiette CGT (10%)
      const cgtBase = tx.date >= '2026-01-01' ? Math.max(0, grossGain - reyndersBase) : 0;
      const finalCgtBase = tx.date >= '2026-01-01' && grossGain < 0 ? grossGain : cgtBase;

      const account = accountsMap.get(tx.account_id);
      const isBel = isAccountBelgianAtDate(account, tx.date);
      const isAutoWithheld =
        tx.date >= '2026-01-01' &&
        (tx.is_tax_auto_withheld || (isBel && account?.cgt_regime === 'opt_in'));

      sales.push({
        transaction_id: tx.id,
        date: tx.date,
        asset_id: asset.id,
        asset_name: asset.name,
        ticker: asset.yahoo_ticker,
        quantity_sold: tx.quantity,
        gross_proceeds_eur: round2(grossEur),
        fiscal_cost_basis_eur: round2(fiscalCostBasisEur),
        economic_cost_basis_eur: round2(economicCostBasisEur),
        fees_and_tob_eur: round2(tx.fee_eur + tx.tob_eur),
        gross_capital_gain_eur: round2(grossGain),
        economic_capital_gain_eur: round2(economicGain),
        reynders_taxable_base_eur: round2(reyndersBase),
        reynders_tax_eur: round2(reyndersTax),
        cgt_taxable_base_eur: round2(finalCgtBase),
        lots_used: lotsUsed,
        is_auto_withheld: isAutoWithheld
      });
    }
  }

  // Snapshot final des lots pour affichage / simulation
  const assetSnapshots = new Map<string, AssetPoolSnapshot>();
  for (const [assetId, st] of states.entries()) {
    const asset = assetsMap.get(assetId);
    let preFiscal = 0;
    let preEcon = 0;
    if (st.pre2026Qty > 1e-9) {
      const pmp = st.pre2026GrossCostEur / st.pre2026Qty;
      const photo = asset?.price_2025_12_31_eur;
      preFiscal = photo != null && photo > 0 && year <= 2030 ? Math.max(photo, pmp) : pmp;
      preEcon = st.pre2026EconomicCostEur / st.pre2026Qty;
    }
    assetSnapshots.set(assetId, {
      pre2026Qty: st.pre2026Qty,
      pre2026FiscalUnitBasisEur: preFiscal,
      pre2026EconomicUnitBasisEur: preEcon,
      post2026Lots: st.post2026Lots.map((l) => ({ ...l }))
    });
  }

  const totalGrossGains = round2(
    sales.reduce((s, x) => s + (x.cgt_taxable_base_eur > 0 ? x.cgt_taxable_base_eur : 0), 0)
  );
  const totalGrossLosses = round2(
    sales.reduce((s, x) => s + (x.cgt_taxable_base_eur < 0 ? Math.abs(x.cgt_taxable_base_eur) : 0), 0)
  );
  const netCgtBase = year >= 2026 ? round2(Math.max(0, totalGrossGains - totalGrossLosses)) : 0;

  const coupleFactor = settings.is_couple ? 2 : 1;
  const exemptionAvailable =
    year >= 2026
      ? round2((settings.cgt_annual_exemption_eur + settings.cgt_carryforward_eur) * coupleFactor)
      : 0;
  const exemptionUsed = round2(Math.min(exemptionAvailable, netCgtBase));
  const exemptionRemaining = round2(Math.max(0, exemptionAvailable - exemptionUsed));
  const taxableAfterExemption = round2(Math.max(0, netCgtBase - exemptionUsed));
  const estimatedCgtTax = round2(taxableAfterExemption * settings.cgt_rate);

  const unusedAnnualBase =
    year >= 2026
      ? Math.max(0, settings.cgt_annual_exemption_eur * coupleFactor - netCgtBase)
      : 0;
  const carryforwardNextYear =
    year >= 2026
      ? round2(
          Math.min(
            5000 * coupleFactor,
            settings.cgt_carryforward_eur * coupleFactor + Math.min(1000 * coupleFactor, unusedAnnualBase)
          )
        )
      : 0;

  const alreadyWithheldCgt = round2(
    sales
      .filter((s) => s.is_auto_withheld && s.cgt_taxable_base_eur > 0)
      .reduce((sum, s) => sum + s.cgt_taxable_base_eur * settings.cgt_rate, 0)
  );

  const reyndersBaseTotal = round2(sales.reduce((s, x) => s + x.reynders_taxable_base_eur, 0));
  const reyndersTaxTotal = round2(sales.reduce((s, x) => s + x.reynders_tax_eur, 0));

  return {
    sales,
    assetSnapshots,
    reyndersBaseTotal,
    reyndersTaxTotal,
    totalGrossGains,
    totalGrossLosses,
    netCgtBase,
    exemptionAvailable,
    exemptionUsed,
    exemptionRemaining,
    carryforwardNextYear,
    taxableAfterExemption,
    estimatedCgtTax,
    alreadyWithheldCgt
  };
}

export function computeBelgianTaxReport(
  transactions: Transaction[],
  assets: Asset[],
  accounts: Account[],
  year: number,
  settings: TaxYearSettings,
  currentPortfolioValueEur = 0
): BelgianTaxReport {
  const assetsMap = new Map(assets.map((a) => [a.id, a]));
  const accountsMap = new Map(accounts.map((a) => [a.id, a]));

  const cgt = computeCapitalGainsForYear(transactions, assetsMap, accountsMap, year, settings);

  // TOB par période bimestrielle pour l'année sélectionnée
  const yearTx = transactions.filter((t) => Number(t.date.slice(0, 4)) === year);
  const tobPeriodsMap = new Map<string, TobPeriodSummary>();

  for (const tx of yearTx) {
    if (tx.type !== 'BUY' && tx.type !== 'SELL') continue;
    if (!tx.asset_id) continue;
    const asset = assetsMap.get(tx.asset_id);
    if (!asset) continue;

    const { rate, cap } = determineTobRate(asset);
    const grossEur =
      tx.gross_amount_eur > 0
        ? tx.gross_amount_eur
        : tx.quantity * tx.unit_price * (tx.fx_rate_to_eur || 1);
    const tobEur = tx.tob_eur > 0 ? tx.tob_eur : computeTobEur(grossEur, rate, cap);
    if (tobEur <= 0 && rate <= 0) continue;

    const account = accountsMap.get(tx.account_id);
    const isAuto = tx.is_tob_auto_withheld || isAccountBelgianAtDate(account, tx.date);

    const periodInfo = getTobPeriodInfo(tx.date);
    let period = tobPeriodsMap.get(periodInfo.period_key);
    if (!period) {
      period = {
        ...periodInfo,
        transactions_count: 0,
        total_tob_eur: 0,
        auto_withheld_tob_eur: 0,
        manual_declaration_tob_eur: 0,
        breakdown_by_rate: []
      };
      tobPeriodsMap.set(periodInfo.period_key, period);
    }

    period.transactions_count += 1;
    period.total_tob_eur = round2(period.total_tob_eur + tobEur);
    if (isAuto) {
      period.auto_withheld_tob_eur = round2(period.auto_withheld_tob_eur + tobEur);
    } else {
      period.manual_declaration_tob_eur = round2(period.manual_declaration_tob_eur + tobEur);
    }

    let rateRow = period.breakdown_by_rate.find((r) => Math.abs(r.rate - rate) < 1e-6);
    if (!rateRow) {
      rateRow = { rate, base_amount_eur: 0, tax_eur: 0, manual_tax_eur: 0 };
      period.breakdown_by_rate.push(rateRow);
    }
    rateRow.base_amount_eur = round2(rateRow.base_amount_eur + grossEur);
    rateRow.tax_eur = round2(rateRow.tax_eur + tobEur);
    if (!isAuto) {
      rateRow.manual_tax_eur = round2(rateRow.manual_tax_eur + tobEur);
    }
  }

  const periods = [...tobPeriodsMap.values()].sort((a, b) =>
    a.period_key.localeCompare(b.period_key)
  );
  const totalTob = round2(periods.reduce((s, p) => s + p.total_tob_eur, 0));
  const totalManualTob = round2(periods.reduce((s, p) => s + p.manual_declaration_tob_eur, 0));
  const totalAutoTob = round2(periods.reduce((s, p) => s + p.auto_withheld_tob_eur, 0));

  // Dividendes
  let stockDividendsGross = 0;
  let etfDividendsGross = 0;
  let dividendWithholdingPaid = 0;
  let dividendForeignUnwithheldGross = 0;

  for (const tx of yearTx) {
    if (tx.type !== 'DIVIDEND') continue;
    const asset = tx.asset_id ? assetsMap.get(tx.asset_id) : undefined;
    const account = accountsMap.get(tx.account_id);
    const grossEur =
      tx.gross_amount_eur > 0
        ? tx.gross_amount_eur
        : tx.quantity * tx.unit_price * (tx.fx_rate_to_eur || 1);

    if (asset?.asset_class === 'etf' || asset?.asset_class === 'bond') {
      etfDividendsGross += grossEur;
    } else {
      stockDividendsGross += grossEur;
    }

    const isBel = isAccountBelgianAtDate(account, tx.date);
    if (tx.withholding_tax_eur > 0) {
      dividendWithholdingPaid += tx.withholding_tax_eur;
    } else if (isBel || tx.is_tax_auto_withheld) {
      dividendWithholdingPaid += grossEur * 0.3;
    } else {
      dividendForeignUnwithheldGross += grossEur;
    }
  }

  const coupleFactor = settings.is_couple ? 2 : 1;
  const dividendExemptionLimit = settings.dividend_exemption_eur * coupleFactor;
  const exemptedDividendBase = Math.min(stockDividendsGross, dividendExemptionLimit);
  // On ne peut récupérer aux codes 1437/2437 que le précompte belge effectivement payé sur actions individuelles
  const maxReclaimable = exemptedDividendBase * 0.3;
  const reclaimableWithholding = round2(Math.min(dividendWithholdingPaid, maxReclaimable));
  const remainingDividendTaxToDeclare = round2(
    Math.max(0, dividendForeignUnwithheldGross - Math.max(0, exemptedDividendBase - dividendWithholdingPaid / 0.3)) * 0.3
  );

  // Intérêts & Épargne
  let nonRegulatedGross = 0;
  let nonRegulatedWithheld = 0;
  let regulatedGross = 0;

  for (const tx of yearTx) {
    if (tx.type !== 'INTEREST') continue;
    const account = accountsMap.get(tx.account_id);
    const grossEur =
      tx.gross_amount_eur > 0
        ? tx.gross_amount_eur
        : tx.quantity * tx.unit_price * (tx.fx_rate_to_eur || 1);

    if (account?.is_regulated_savings) {
      regulatedGross += grossEur;
    } else {
      nonRegulatedGross += grossEur;
      const isBel = isAccountBelgianAtDate(account, tx.date);
      if (tx.withholding_tax_eur > 0) {
        nonRegulatedWithheld += tx.withholding_tax_eur;
      } else if (isBel || tx.is_tax_auto_withheld) {
        nonRegulatedWithheld += grossEur * 0.3;
      }
    }
  }

  const nonRegulatedDue = round2(Math.max(0, nonRegulatedGross * 0.3 - nonRegulatedWithheld));
  const regulatedLimit = settings.regulated_savings_exemption_eur * coupleFactor;
  const regulatedExcess = Math.max(0, regulatedGross - regulatedLimit);
  const regulatedTax15 = round2(regulatedExcess * 0.15);

  // Comptes étrangers (BNB PCC & Cadre XIII)
  const foreignAccounts: { name: string; iban?: string | null; period_note: string }[] = [];
  for (const acc of accounts) {
    if (acc.is_regulated_savings) continue;
    if (acc.iban_type === 'DE' || acc.iban_type === 'OTHER') {
      const migratedInOrBeforeYear =
        acc.be_migration_date && Number(acc.be_migration_date.slice(0, 4)) <= year;
      if (!acc.be_migration_date || Number(acc.be_migration_date.slice(0, 4)) >= year) {
        foreignAccounts.push({
          name: acc.name,
          iban: acc.iban,
          period_note: migratedInOrBeforeYear
            ? `IBAN étranger actif jusqu'au ${acc.be_migration_date} (clôture/migration à signaler au PCC)`
            : 'Compte étranger actif durant toute l’année fiscale (BNB PCC + Cadre XIII)'
        });
      }
    }
  }

  const isAboveSecThreshold =
    currentPortfolioValueEur > settings.securities_account_tax_threshold_eur;

  return {
    year,
    settings,
    cgt: {
      applicable: year >= 2026,
      sales: cgt.sales,
      total_gross_gains_eur: cgt.totalGrossGains,
      total_gross_losses_eur: cgt.totalGrossLosses,
      net_cgt_base_eur: cgt.netCgtBase,
      total_exemption_available_eur: cgt.exemptionAvailable,
      exemption_used_eur: cgt.exemptionUsed,
      exemption_remaining_eur: cgt.exemptionRemaining,
      carryforward_next_year_eur: cgt.carryforwardNextYear,
      taxable_after_exemption_eur: cgt.taxableAfterExemption,
      estimated_cgt_tax_eur: cgt.estimatedCgtTax,
      already_withheld_cgt_eur: cgt.alreadyWithheldCgt,
      net_cgt_due_or_refund_eur: round2(cgt.estimatedCgtTax - cgt.alreadyWithheldCgt)
    },
    reynders: {
      total_base_eur: cgt.reyndersBaseTotal,
      total_tax_eur: cgt.reyndersTaxTotal
    },
    tob: {
      periods,
      total_tob_eur: totalTob,
      total_manual_tob_eur: totalManualTob,
      total_auto_tob_eur: totalAutoTob
    },
    dividends: {
      individual_stocks_gross_eur: round2(stockDividendsGross),
      etf_funds_gross_eur: round2(etfDividendsGross),
      total_withholding_paid_eur: round2(dividendWithholdingPaid),
      exemption_limit_eur: dividendExemptionLimit,
      exempted_dividend_base_eur: round2(exemptedDividendBase),
      reclaimable_withholding_eur: reclaimableWithholding,
      remaining_tax_to_declare_eur: remainingDividendTaxToDeclare
    },
    interest_and_savings: {
      non_regulated_gross_eur: round2(nonRegulatedGross),
      non_regulated_withheld_eur: round2(nonRegulatedWithheld),
      non_regulated_due_eur: nonRegulatedDue,
      regulated_gross_eur: round2(regulatedGross),
      regulated_exemption_limit_eur: regulatedLimit,
      regulated_taxable_excess_eur: round2(regulatedExcess),
      regulated_tax_15_eur: regulatedTax15
    },
    foreign_accounts: {
      requires_bnb_and_cadre_xiii: foreignAccounts.length > 0,
      accounts_concerned: foreignAccounts
    },
    securities_account_tax: {
      portfolio_value_eur: round2(currentPortfolioValueEur),
      threshold_eur: settings.securities_account_tax_threshold_eur,
      is_above_threshold: isAboveSecThreshold,
      estimated_annual_tax_eur: isAboveSecThreshold
        ? round2(currentPortfolioValueEur * settings.securities_account_tax_rate)
        : 0
    }
  };
}

export function simulateSale(
  input: SimulationInput,
  transactions: Transaction[],
  assets: Asset[],
  accounts: Account[],
  settings: TaxYearSettings
): SimulationResult {
  const assetsMap = new Map(assets.map((a) => [a.id, a]));
  const accountsMap = new Map(accounts.map((a) => [a.id, a]));
  const asset = assetsMap.get(input.asset_id);
  if (!asset) {
    throw new Error('Actif introuvable pour la simulation');
  }

  const year = Number(input.simulation_date.slice(0, 4));
  const baseline = computeCapitalGainsForYear(transactions, assetsMap, accountsMap, year, settings);

  const grossProceedsEur = input.quantity * input.simulated_price_eur;
  const { rate: tobRate, cap: tobCap } = determineTobRate(asset);
  const tobEur = computeTobEur(grossProceedsEur, tobRate, tobCap);

  const simulatedTx: Transaction = {
    id: '__SIMULATED_SELL__',
    account_id: input.account_id,
    asset_id: input.asset_id,
    type: 'SELL',
    date: input.simulation_date,
    quantity: input.quantity,
    unit_price: input.simulated_price_eur,
    currency: 'EUR',
    fx_rate_to_eur: 1,
    gross_amount_eur: grossProceedsEur,
    fee_eur: input.fee_eur,
    tob_eur: tobEur,
    withholding_tax_eur: 0,
    is_tob_auto_withheld: false,
    is_tax_auto_withheld: false,
    reynders_gain_pct: undefined,
    reynders_gain_eur:
      input.reynders_gain_pct != null ? undefined : undefined
  } as Transaction;

  const after = computeCapitalGainsForYear(
    [...transactions, simulatedTx],
    assetsMap,
    accountsMap,
    year,
    settings
  );

  const simSaleDetail = after.sales.find((s) => s.transaction_id === '__SIMULATED_SELL__');
  if (!simSaleDetail) {
    throw new Error('Impossible de simuler la vente');
  }

  const incrementalCgtTax = round2(Math.max(0, after.estimatedCgtTax - baseline.estimatedCgtTax));
  const totalTaxesAndFees = round2(
    input.fee_eur + tobEur + simSaleDetail.reynders_tax_eur + incrementalCgtTax
  );

  return {
    asset_name: asset.name,
    ticker: asset.yahoo_ticker,
    quantity_sold: input.quantity,
    gross_proceeds_eur: round2(grossProceedsEur),
    tob_rate: tobRate,
    tob_eur: tobEur,
    fee_eur: round2(input.fee_eur),
    fiscal_cost_basis_eur: simSaleDetail.fiscal_cost_basis_eur,
    economic_cost_basis_eur: simSaleDetail.economic_cost_basis_eur,
    gross_capital_gain_eur: simSaleDetail.gross_capital_gain_eur,
    economic_capital_gain_eur: simSaleDetail.economic_capital_gain_eur,
    reynders_tax_eur: simSaleDetail.reynders_tax_eur,
    cgt_base_this_sale_eur: simSaleDetail.cgt_taxable_base_eur,
    exemption_before_sale_eur: baseline.exemptionRemaining,
    exemption_used_by_sale_eur: round2(
      Math.max(0, baseline.exemptionRemaining - after.exemptionRemaining)
    ),
    exemption_after_sale_eur: after.exemptionRemaining,
    incremental_cgt_tax_eur: incrementalCgtTax,
    total_taxes_and_fees_eur: totalTaxesAndFees,
    net_cash_proceeds_eur: round2(grossProceedsEur - totalTaxesAndFees),
    lots_used: simSaleDetail.lots_used
  };
}
