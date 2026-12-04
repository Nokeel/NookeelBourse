import {
  Account,
  Asset,
  AssetExposure,
  FxPoint,
  PositionSummary,
  PricePoint,
  Transaction
} from '../types';
import { determineTobRate } from '../tax/belgianTaxEngine';
import { translateCountryFr, translateSectorFr } from '../presets/etfExposures';

export interface PortfolioTimelinePoint {
  date: string;
  portfolioValueEur: number;
  investedCapitalEur: number;
  unrealizedPnlEur: number;
  portfolioReturnPct: number;
  portfolioTwrIndex: number; // Base 100
  benchmarkDcaValueEur?: number;
  benchmarkTwrIndex?: number; // Base 100
}

export interface ExposureBreakdownItem {
  label: string;
  valueEur: number;
  weightPct: number;
}

export interface PortfolioAnalytics {
  totalValueEur: number;
  securitiesValueEur: number;
  savingsAndCashValueEur: number;
  netInvestedCapitalEur: number;
  unrealizedPnlEur: number;
  unrealizedPnlPct: number;
  realizedDividendsAndInterestEur: number;
  totalFeesAndTobEur: number;
  dailyChangeEur: number;
  dailyChangePct: number;
  twrPct: number;
  mwrAnnualizedPct: number;
  positions: PositionSummary[];
  allocationByClass: ExposureBreakdownItem[];
  exposureByCountry: ExposureBreakdownItem[];
  exposureBySector: ExposureBreakdownItem[];
  timeline: PortfolioTimelinePoint[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function buildDailyLookup<T extends { date: string }>(
  points: T[],
  getValue: (p: T) => number
): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of points) {
    m.set(p.date, getValue(p));
  }
  return m;
}

function getPriceAtOrBefore(
  sortedDates: string[],
  lookup: Map<string, number>,
  targetDate: string
): number | null {
  if (lookup.has(targetDate)) return lookup.get(targetDate)!;
  let lo = 0;
  let hi = sortedDates.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (sortedDates[mid] <= targetDate) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans >= 0 ? lookup.get(sortedDates[ans])! : null;
}

function computePositionExposures(
  asset: Asset,
  exposures: AssetExposure[]
): {
  countries: { label: string; weight_pct: number }[];
  sectors: { label: string; weight_pct: number }[];
} {
  const assetExp = exposures.filter((e) => e.asset_id === asset.id);
  const countries = assetExp
    .filter((e) => e.dimension === 'country')
    .map((e) => ({ label: translateCountryFr(e.label), weight_pct: e.weight_pct }));
  const sectors = assetExp
    .filter((e) => e.dimension === 'sector')
    .map((e) => ({ label: translateSectorFr(e.label), weight_pct: e.weight_pct }));

  if (countries.length === 0) {
    if (asset.asset_class === 'savings' || asset.asset_class === 'cash') {
      countries.push({ label: 'Belgique', weight_pct: 100 });
    } else if (asset.country) {
      countries.push({ label: translateCountryFr(asset.country), weight_pct: 100 });
    } else if (asset.domicile_country) {
      countries.push({ label: translateCountryFr(asset.domicile_country), weight_pct: 100 });
    } else {
      countries.push({ label: 'Non renseigné', weight_pct: 100 });
    }
  }

  if (sectors.length === 0) {
    if (asset.asset_class === 'savings' || asset.asset_class === 'cash') {
      sectors.push({ label: 'Épargne & Liquidités', weight_pct: 100 });
    } else if (asset.asset_class === 'bond') {
      sectors.push({ label: 'Obligations / Taux fixes', weight_pct: 100 });
    } else if (asset.sector) {
      sectors.push({ label: translateSectorFr(asset.sector), weight_pct: 100 });
    } else {
      sectors.push({ label: 'Non renseigné', weight_pct: 100 });
    }
  }

  return { countries, sectors };
}

export function computeXirr(cashflows: { date: string; amount: number }[]): number {
  if (cashflows.length < 2) return 0;
  const hasPos = cashflows.some((c) => c.amount > 0);
  const hasNeg = cashflows.some((c) => c.amount < 0);
  if (!hasPos || !hasNeg) return 0;

  const t0 = new Date(cashflows[0].date).getTime();
  const flows = cashflows.map((c) => ({
    years: (new Date(c.date).getTime() - t0) / (365.25 * 86400 * 1000),
    amount: c.amount
  }));

  let rate = 0.08;
  for (let iter = 0; iter < 50; iter++) {
    let f = 0;
    let df = 0;
    for (const fl of flows) {
      const base = 1 + rate;
      if (base <= 0.001) return 0;
      const factor = Math.pow(base, -fl.years);
      f += fl.amount * factor;
      df -= fl.years * fl.amount * factor / base;
    }
    if (Math.abs(f) < 1e-4) break;
    if (Math.abs(df) < 1e-9) break;
    const next = rate - f / df;
    if (!Number.isFinite(next) || next <= -0.99 || next > 10) break;
    rate = next;
  }
  return Number.isFinite(rate) ? round2(rate * 100) : 0;
}

export function buildPortfolioAnalytics(params: {
  accounts: Account[];
  assets: Asset[];
  exposures: AssetExposure[];
  transactions: Transaction[];
  priceHistory: PricePoint[];
  fxHistory: FxPoint[];
  benchmarkTicker?: string; // Ex: '^GSPC'
  today?: string;
}): PortfolioAnalytics {
  const {
    accounts,
    assets,
    exposures,
    transactions,
    priceHistory,
    fxHistory,
    benchmarkTicker = '^GSPC',
    today = new Date().toISOString().slice(0, 10)
  } = params;

  const assetsMap = new Map(assets.map((a) => [a.id, a]));
  const sortedTx = [...transactions].sort((a, b) => a.date.localeCompare(b.date));

  // Indexer les prix historiques par ticker
  const tickerLookups = new Map<string, { dates: string[]; map: Map<string, number> }>();
  const pricesByTicker = new Map<string, PricePoint[]>();
  for (const p of priceHistory) {
    const arr = pricesByTicker.get(p.ticker) || [];
    arr.push(p);
    pricesByTicker.set(p.ticker, arr);
  }
  for (const [ticker, arr] of pricesByTicker.entries()) {
    arr.sort((a, b) => a.date.localeCompare(b.date));
    tickerLookups.set(ticker, {
      dates: arr.map((x) => x.date),
      map: buildDailyLookup(arr, (x) => x.close)
    });
  }

  // Indexer les taux de change par devise
  const fxLookups = new Map<string, { dates: string[]; map: Map<string, number> }>();
  const fxByCurrency = new Map<string, FxPoint[]>();
  for (const fx of fxHistory) {
    const arr = fxByCurrency.get(fx.currency) || [];
    arr.push(fx);
    fxByCurrency.set(fx.currency, arr);
  }
  for (const [curr, arr] of fxByCurrency.entries()) {
    arr.sort((a, b) => a.date.localeCompare(b.date));
    fxLookups.set(curr, {
      dates: arr.map((x) => x.date),
      map: buildDailyLookup(arr, (x) => x.rate_to_eur)
    });
  }

  function getFxToEur(currency: string, date: string, fallbackFx = 1): number {
    if (currency === 'EUR') return 1;
    const lk = fxLookups.get(currency);
    if (!lk) return fallbackFx;
    return getPriceAtOrBefore(lk.dates, lk.map, date) ?? fallbackFx;
  }

  // Calcul des positions courantes (par actif + compte)
  const posBuckets = new Map<
    string,
    {
      account_id: string;
      asset: Asset;
      qty: number;
      econCostEur: number;
      pre2026Qty: number;
      pre2026CostEur: number;
    }
  >();

  let totalDividendsAndInterest = 0;
  let totalFeesAndTob = 0;
  let netInvestedFromCashflows = 0;

  for (const tx of sortedTx) {
    totalFeesAndTob += tx.fee_eur + tx.tob_eur;
    const grossEur =
      tx.gross_amount_eur > 0
        ? tx.gross_amount_eur
        : tx.quantity * tx.unit_price * (tx.fx_rate_to_eur || 1);

    if (tx.type === 'DIVIDEND' || tx.type === 'INTEREST') {
      totalDividendsAndInterest += grossEur - tx.withholding_tax_eur;
      continue;
    }

    if (tx.type === 'DEPOSIT') {
      netInvestedFromCashflows += grossEur;
      continue;
    }
    if (tx.type === 'WITHDRAWAL') {
      netInvestedFromCashflows -= grossEur;
      continue;
    }

    if (!tx.asset_id) continue;
    const asset = assetsMap.get(tx.asset_id);
    if (!asset) continue;

    const key = `${tx.account_id}::${tx.asset_id}`;
    let b = posBuckets.get(key);
    if (!b) {
      b = {
        account_id: tx.account_id,
        asset,
        qty: 0,
        econCostEur: 0,
        pre2026Qty: 0,
        pre2026CostEur: 0
      };
      posBuckets.set(key, b);
    }

    if (tx.type === 'BUY') {
      b.qty += tx.quantity;
      b.econCostEur += grossEur + tx.fee_eur + tx.tob_eur;
      if (tx.date < '2026-01-01') {
        b.pre2026Qty += tx.quantity;
        b.pre2026CostEur += grossEur;
      }
    } else if (tx.type === 'SELL') {
      if (b.qty > 1e-9) {
        const ratio = Math.min(1, tx.quantity / b.qty);
        b.econCostEur -= b.econCostEur * ratio;
        b.qty = Math.max(0, b.qty - tx.quantity);
      }
      if (b.pre2026Qty > 1e-9) {
        const preSold = Math.min(b.pre2026Qty, tx.quantity);
        const pmp = b.pre2026CostEur / b.pre2026Qty;
        b.pre2026CostEur -= preSold * pmp;
        b.pre2026Qty = Math.max(0, b.pre2026Qty - preSold);
      }
    }
  }

  const positions: PositionSummary[] = [];
  let securitiesValueEur = 0;
  let totalCostBasisPositionsEur = 0;
  let dailyChangeTotalEur = 0;

  for (const b of posBuckets.values()) {
    if (b.qty <= 1e-7) continue;
    const asset = b.asset;
    const avgCostEur = b.econCostEur / b.qty;
    const latestFx = getFxToEur(asset.currency, today, 1);

    let currentPriceEur = asset.current_price_eur ?? null;
    if (currentPriceEur == null && asset.current_price != null) {
      currentPriceEur = asset.current_price * latestFx;
    }
    if (currentPriceEur == null) {
      const lk = tickerLookups.get(asset.yahoo_ticker);
      const lastNative = lk && lk.dates.length > 0 ? lk.map.get(lk.dates[lk.dates.length - 1])! : null;
      currentPriceEur = lastNative != null ? lastNative * latestFx : avgCostEur;
    }

    const prevCloseNative = asset.previous_close ?? null;
    const prevPriceEur =
      prevCloseNative != null ? prevCloseNative * latestFx : currentPriceEur;

    const marketValueEur = b.qty * currentPriceEur;
    const dailyChangeEur = b.qty * (currentPriceEur - prevPriceEur);
    const dailyChangePct = prevPriceEur > 0 ? ((currentPriceEur - prevPriceEur) / prevPriceEur) * 100 : 0;

    const unrealizedPnlEur = marketValueEur - b.econCostEur;
    const unrealizedPnlPct = b.econCostEur > 0 ? (unrealizedPnlEur / b.econCostEur) * 100 : 0;

    const tob = determineTobRate(asset);
    const pmpPre = b.pre2026Qty > 1e-9 ? b.pre2026CostEur / b.pre2026Qty : 0;
    const fiscalPreBasis =
      b.pre2026Qty > 1e-9
        ? asset.price_2025_12_31_eur != null && asset.price_2025_12_31_eur > 0
          ? Math.max(asset.price_2025_12_31_eur, pmpPre)
          : pmpPre
        : 0;

    securitiesValueEur += marketValueEur;
    totalCostBasisPositionsEur += b.econCostEur;
    dailyChangeTotalEur += dailyChangeEur;

    positions.push({
      asset,
      account_id: b.account_id,
      quantity: b.qty,
      avg_cost_eur: round2(avgCostEur),
      total_invested_eur: round2(b.econCostEur),
      fiscal_pre2026_qty: b.pre2026Qty,
      fiscal_pre2026_basis_eur: round2(fiscalPreBasis),
      current_price_eur: round2(currentPriceEur),
      market_value_eur: round2(marketValueEur),
      unrealized_pnl_eur: round2(unrealizedPnlEur),
      unrealized_pnl_pct: round2(unrealizedPnlPct),
      daily_change_pct: round2(dailyChangePct),
      daily_change_eur: round2(dailyChangeEur),
      applicable_tob_rate: tob.rate,
      applicable_tob_cap_eur: tob.cap,
      exposures: computePositionExposures(asset, exposures)
    });
  }

  positions.sort((a, b) => b.market_value_eur - a.market_value_eur);

  const savingsAndCashValueEur = round2(
    accounts.reduce((sum, acc) => sum + (acc.cash_balance_eur || 0), 0)
  );
  const totalValueEur = round2(securitiesValueEur + savingsAndCashValueEur);
  const effectiveInvestedCapital =
    netInvestedFromCashflows > 0
      ? netInvestedFromCashflows
      : totalCostBasisPositionsEur + savingsAndCashValueEur;

  const unrealizedPnlEur = round2(securitiesValueEur - totalCostBasisPositionsEur);
  const unrealizedPnlPct =
    totalCostBasisPositionsEur > 0
      ? round2((unrealizedPnlEur / totalCostBasisPositionsEur) * 100)
      : 0;
  const dailyChangePct =
    securitiesValueEur - dailyChangeTotalEur > 0
      ? round2((dailyChangeTotalEur / (securitiesValueEur - dailyChangeTotalEur)) * 100)
      : 0;

  // Allocation par classe d'actifs
  const classTotals = new Map<string, number>();
  const classLabel: Record<string, string> = {
    stock: 'Actions',
    etf: 'ETF',
    bond: 'Obligations',
    savings: 'Épargne réglementée',
    cash: 'Liquidités'
  };
  for (const p of positions) {
    const lbl = classLabel[p.asset.asset_class] || p.asset.asset_class;
    classTotals.set(lbl, (classTotals.get(lbl) || 0) + p.market_value_eur);
  }
  for (const acc of accounts) {
    if ((acc.cash_balance_eur || 0) <= 0) continue;
    const lbl = acc.is_regulated_savings ? 'Épargne réglementée' : 'Liquidités';
    classTotals.set(lbl, (classTotals.get(lbl) || 0) + acc.cash_balance_eur);
  }
  const allocationByClass = [...classTotals.entries()]
    .map(([label, val]) => ({
      label,
      valueEur: round2(val),
      weightPct: totalValueEur > 0 ? round2((val / totalValueEur) * 100) : 0
    }))
    .sort((a, b) => b.valueEur - a.valueEur);

  // Exposition Look-Through Pays & Secteurs
  const countryTotals = new Map<string, number>();
  const sectorTotals = new Map<string, number>();

  for (const p of positions) {
    for (const c of p.exposures.countries) {
      countryTotals.set(
        c.label,
        (countryTotals.get(c.label) || 0) + p.market_value_eur * (c.weight_pct / 100)
      );
    }
    for (const s of p.exposures.sectors) {
      sectorTotals.set(
        s.label,
        (sectorTotals.get(s.label) || 0) + p.market_value_eur * (s.weight_pct / 100)
      );
    }
  }
  for (const acc of accounts) {
    if ((acc.cash_balance_eur || 0) <= 0) continue;
    countryTotals.set('Belgique', (countryTotals.get('Belgique') || 0) + acc.cash_balance_eur);
    sectorTotals.set('Épargne & Liquidités', (sectorTotals.get('Épargne & Liquidités') || 0) + acc.cash_balance_eur);
  }

  const exposureByCountry = [...countryTotals.entries()]
    .map(([label, val]) => ({
      label,
      valueEur: round2(val),
      weightPct: totalValueEur > 0 ? round2((val / totalValueEur) * 100) : 0
    }))
    .sort((a, b) => b.valueEur - a.valueEur);

  const exposureBySector = [...sectorTotals.entries()]
    .map(([label, val]) => ({
      label,
      valueEur: round2(val),
      weightPct: totalValueEur > 0 ? round2((val / totalValueEur) * 100) : 0
    }))
    .sort((a, b) => b.valueEur - a.valueEur);

  // Reconstitution chronologique de la série temporelle depuis le 1er achat
  const timeline: PortfolioTimelinePoint[] = [];
  const firstTxDate = sortedTx.find((t) => t.type === 'BUY' || t.type === 'DEPOSIT')?.date;

  if (firstTxDate) {
    const startMs = new Date(firstTxDate + 'T00:00:00Z').getTime();
    const endMs = new Date(today + 'T00:00:00Z').getTime();
    const dayStep = 86400000;

    // Construire liste des dates (chaque jour ouvrable ou points hebdo/journaliers si très long)
    const dates: string[] = [];
    for (let ms = startMs; ms <= endMs; ms += dayStep) {
      const d = new Date(ms);
      const day = d.getUTCDay();
      const iso = d.toISOString().slice(0, 10);
      if (day !== 0 && day !== 6 || iso === today || iso === firstTxDate) {
        dates.push(iso);
      }
    }
    if (dates[dates.length - 1] !== today) dates.push(today);

    const benchLk = tickerLookups.get(benchmarkTicker);
    const benchCurrency =
      pricesByTicker.get(benchmarkTicker)?.[0]?.currency ||
      (benchmarkTicker === '^GSPC' || benchmarkTicker === 'SPY' || benchmarkTicker === 'QQQ'
        ? 'USD'
        : 'EUR');
    const runningQty = new Map<string, number>();
    let runningInvested = 0;
    let runningBenchmarkUnits = 0;
    let txIdx = 0;
    let twrIndex = 100;
    let benchTwrIndex = 100;
    let prevValue = 0;
    let prevBenchPrice: number | null = null;

    for (const d of dates) {
      let dayNetFlow = 0;

      while (txIdx < sortedTx.length && sortedTx[txIdx].date <= d) {
        const tx = sortedTx[txIdx];
        const grossEur =
          tx.gross_amount_eur > 0
            ? tx.gross_amount_eur
            : tx.quantity * tx.unit_price * (tx.fx_rate_to_eur || 1);

        if (tx.type === 'BUY' && tx.asset_id) {
          runningQty.set(tx.asset_id, (runningQty.get(tx.asset_id) || 0) + tx.quantity);
          const flow = grossEur + tx.fee_eur + tx.tob_eur;
          runningInvested += flow;
          dayNetFlow += flow;

          if (benchLk) {
            const bPrice = getPriceAtOrBefore(benchLk.dates, benchLk.map, tx.date);
            const bFx = getFxToEur(benchCurrency, tx.date, 1);
            const bPriceEur = bPrice ? bPrice * bFx : 0;
            if (bPriceEur > 0) {
              runningBenchmarkUnits += flow / bPriceEur;
            }
          }
        } else if (tx.type === 'SELL' && tx.asset_id) {
          const cur = runningQty.get(tx.asset_id) || 0;
          runningQty.set(tx.asset_id, Math.max(0, cur - tx.quantity));
          const proceed = Math.max(0, grossEur - tx.fee_eur - tx.tob_eur);
          runningInvested = Math.max(0, runningInvested - proceed);
          dayNetFlow -= proceed;

          if (benchLk) {
            const bPrice = getPriceAtOrBefore(benchLk.dates, benchLk.map, tx.date);
            const bFx = getFxToEur(benchCurrency, tx.date, 1);
            const bPriceEur = bPrice ? bPrice * bFx : 0;
            if (bPriceEur > 0) {
              runningBenchmarkUnits = Math.max(0, runningBenchmarkUnits - proceed / bPriceEur);
            }
          }
        }
        txIdx++;
      }

      let secVal = 0;
      for (const [assetId, q] of runningQty.entries()) {
        if (q <= 1e-9) continue;
        const asset = assetsMap.get(assetId);
        if (!asset) continue;
        const lk = tickerLookups.get(asset.yahoo_ticker);
        const fx = getFxToEur(asset.currency, d, 1);
        const nativePrice = lk
          ? getPriceAtOrBefore(lk.dates, lk.map, d)
          : asset.current_price ?? null;
        if (nativePrice != null) {
          secVal += q * nativePrice * fx;
        } else if (asset.current_price_eur != null) {
          secVal += q * asset.current_price_eur;
        }
      }

      // TWR ajusté des flux du jour (méthode Modified Dietz / flux en début de journée)
      if (prevValue > 0 && prevValue + dayNetFlow > 0) {
        const dayRet = (secVal - (prevValue + dayNetFlow)) / (prevValue + dayNetFlow);
        if (Number.isFinite(dayRet) && dayRet > -0.9 && dayRet < 5) {
          twrIndex = twrIndex * (1 + dayRet);
        }
      }
      prevValue = secVal;

      let benchDcaVal: number | undefined;
      if (benchLk) {
        const bp = getPriceAtOrBefore(benchLk.dates, benchLk.map, d);
        const bFx = getFxToEur(benchCurrency, d, 1);
        const bpEur = bp ? bp * bFx : 0;
        if (bpEur > 0) {
          benchDcaVal = round2(runningBenchmarkUnits * bpEur);
          if (prevBenchPrice && prevBenchPrice > 0) {
            benchTwrIndex = benchTwrIndex * (bpEur / prevBenchPrice);
          }
          prevBenchPrice = bpEur;
        }
      }

      const retPct =
        runningInvested > 0 ? ((secVal - runningInvested) / runningInvested) * 100 : 0;

      timeline.push({
        date: d,
        portfolioValueEur: round2(secVal),
        investedCapitalEur: round2(runningInvested),
        unrealizedPnlEur: round2(secVal - runningInvested),
        portfolioReturnPct: round2(retPct),
        portfolioTwrIndex: round2(twrIndex),
        benchmarkDcaValueEur: benchDcaVal,
        benchmarkTwrIndex: benchLk ? round2(benchTwrIndex) : undefined
      });
    }
  }

  const finalTwr =
    timeline.length > 0 ? round2(timeline[timeline.length - 1].portfolioTwrIndex - 100) : 0;

  // XIRR (MWR annualisé)
  const xirrFlows: { date: string; amount: number }[] = [];
  for (const tx of sortedTx) {
    const grossEur =
      tx.gross_amount_eur > 0
        ? tx.gross_amount_eur
        : tx.quantity * tx.unit_price * (tx.fx_rate_to_eur || 1);
    if (tx.type === 'BUY') {
      xirrFlows.push({ date: tx.date, amount: -(grossEur + tx.fee_eur + tx.tob_eur) });
    } else if (tx.type === 'SELL') {
      xirrFlows.push({ date: tx.date, amount: grossEur - tx.fee_eur - tx.tob_eur });
    } else if (tx.type === 'DIVIDEND' || tx.type === 'INTEREST') {
      xirrFlows.push({ date: tx.date, amount: grossEur - tx.withholding_tax_eur });
    }
  }
  if (securitiesValueEur > 0) {
    xirrFlows.push({ date: today, amount: securitiesValueEur });
  }
  const mwrAnnualizedPct = computeXirr(xirrFlows);

  return {
    totalValueEur,
    securitiesValueEur: round2(securitiesValueEur),
    savingsAndCashValueEur,
    netInvestedCapitalEur: round2(effectiveInvestedCapital),
    unrealizedPnlEur,
    unrealizedPnlPct,
    realizedDividendsAndInterestEur: round2(totalDividendsAndInterest),
    totalFeesAndTobEur: round2(totalFeesAndTob),
    dailyChangeEur: round2(dailyChangeTotalEur),
    dailyChangePct,
    twrPct: finalTwr,
    mwrAnnualizedPct,
    positions,
    allocationByClass,
    exposureByCountry,
    exposureBySector,
    timeline
  };
}
