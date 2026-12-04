import { Account, Asset, AssetExposure, FxPoint, PricePoint, Transaction } from '../types';
import { matchPresetExposures } from './etfExposures';
import { computeTobEur, determineTobRate } from '../tax/belgianTaxEngine';

export interface DemoDataset {
  accounts: Account[];
  assets: Asset[];
  exposures: AssetExposure[];
  transactions: Transaction[];
  priceHistory: PricePoint[];
  fxHistory: FxPoint[];
}

function generateSeries(
  ticker: string,
  currency: string,
  startPrice: number,
  endPrice: number,
  startDate: string,
  endDate: string,
  seed: number
): PricePoint[] {
  const points: PricePoint[] = [];
  const startMs = new Date(startDate + 'T00:00:00Z').getTime();
  const endMs = new Date(endDate + 'T00:00:00Z').getTime();
  const totalDays = Math.max(1, Math.round((endMs - startMs) / 86400000));

  for (let i = 0; i <= totalDays; i++) {
    const d = new Date(startMs + i * 86400000);
    const wd = d.getUTCDay();
    const iso = d.toISOString().slice(0, 10);
    if (wd === 0 || wd === 6) {
      if (iso !== '2025-12-31' && iso !== endDate) continue;
    }
    const t = i / totalDays;
    const trend = startPrice + (endPrice - startPrice) * Math.pow(t, 0.92);
    const wave =
      Math.sin(i * 0.09 + seed) * 0.032 +
      Math.cos(i * 0.23 + seed * 1.7) * 0.015;
    const val = Math.max(1, Math.round(trend * (1 + wave) * 100) / 100);
    points.push({ ticker, date: iso, close: val, currency });
  }
  return points;
}

export function buildDemoDataset(today = '2026-12-04'): DemoDataset {
  const accounts: Account[] = [
    {
      id: 'acc-tr-1',
      name: 'Trade Republic (CTO)',
      broker_type: 'trade_republic',
      iban_type: 'BE',
      iban: 'BE68539007547034',
      be_migration_date: '2026-09-15',
      cgt_regime: 'opt_out',
      is_regulated_savings: false,
      savings_base_rate: 0,
      savings_fidelity_rate: 0,
      cash_balance_eur: 4250,
      currency: 'EUR',
      created_at: '2024-03-01T10:00:00Z'
    },
    {
      id: 'acc-sav-1',
      name: 'Livret Épargne Réglementé BE',
      broker_type: 'regulated_savings',
      iban_type: 'BE',
      iban: 'BE12001542891122',
      be_migration_date: null,
      cgt_regime: 'manual',
      is_regulated_savings: true,
      savings_base_rate: 1.15,
      savings_fidelity_rate: 1.65,
      cash_balance_eur: 18500,
      currency: 'EUR',
      created_at: '2024-01-15T10:00:00Z'
    }
  ];

  const assets: Asset[] = [
    {
      id: 'asset-iwda',
      isin: 'IE00B4L5Y983',
      yahoo_ticker: 'IWDA.AS',
      name: 'iShares Core MSCI World UCITS ETF',
      asset_class: 'etf',
      currency: 'EUR',
      domicile_country: 'IE',
      distribution_policy: 'acc',
      is_fsma_registered_be: false, // 0.12% TOB
      bond_ratio_pct: 0,
      price_2025_12_31_eur: 103.8,
      country: 'Irlande',
      sector: 'Diversifié Monde',
      current_price: 118.4,
      current_price_eur: 118.4,
      previous_close: 117.85,
      last_price_at: today
    },
    {
      id: 'asset-vwce',
      isin: 'IE00BK5BQT80',
      yahoo_ticker: 'VWCE.DE',
      name: 'Vanguard FTSE All-World UCITS ETF',
      asset_class: 'etf',
      currency: 'EUR',
      domicile_country: 'IE',
      distribution_policy: 'acc',
      is_fsma_registered_be: true, // Enregistré en Belgique => 1.32% TOB !
      bond_ratio_pct: 0,
      price_2025_12_31_eur: 129.4,
      country: 'Irlande',
      sector: 'Diversifié Monde + Émergents',
      current_price: 146.2,
      current_price_eur: 146.2,
      previous_close: 145.6,
      last_price_at: today
    },
    {
      id: 'asset-aapl',
      isin: 'US0378331005',
      yahoo_ticker: 'AAPL',
      name: 'Apple Inc.',
      asset_class: 'stock',
      currency: 'USD',
      domicile_country: 'US',
      distribution_policy: 'dist',
      is_fsma_registered_be: false,
      bond_ratio_pct: 0,
      price_2025_12_31_eur: 215.2,
      country: 'United States',
      sector: 'Technology',
      current_price: 244.5,
      current_price_eur: 229.83,
      previous_close: 242.8,
      last_price_at: today
    },
    {
      id: 'asset-msft',
      isin: 'US5949181045',
      yahoo_ticker: 'MSFT',
      name: 'Microsoft Corporation',
      asset_class: 'stock',
      currency: 'USD',
      domicile_country: 'US',
      distribution_policy: 'dist',
      is_fsma_registered_be: false,
      bond_ratio_pct: 0,
      price_2025_12_31_eur: 405.5,
      country: 'United States',
      sector: 'Technology',
      current_price: 452.0,
      current_price_eur: 424.88,
      previous_close: 449.5,
      last_price_at: today
    },
    {
      id: 'asset-kbc',
      isin: 'BE0003565737',
      yahoo_ticker: 'KBC.BR',
      name: 'KBC Groupe SA',
      asset_class: 'stock',
      currency: 'EUR',
      domicile_country: 'BE',
      distribution_policy: 'dist',
      is_fsma_registered_be: true,
      bond_ratio_pct: 0,
      price_2025_12_31_eur: 71.2,
      country: 'Belgium',
      sector: 'Financial Services',
      current_price: 78.6,
      current_price_eur: 78.6,
      previous_close: 78.1,
      last_price_at: today
    },
    {
      id: 'asset-aggh',
      isin: 'IE00BDBRDM35',
      yahoo_ticker: 'EUNA.DE',
      name: 'iShares Core Global Aggregate Bond UCITS ETF',
      asset_class: 'bond',
      currency: 'EUR',
      domicile_country: 'IE',
      distribution_policy: 'acc',
      is_fsma_registered_be: false,
      bond_ratio_pct: 100, // Soumis à Taxe Reynders 30%
      price_2025_12_31_eur: 4.92,
      country: 'International',
      sector: 'Obligations / Taux fixes',
      current_price: 5.18,
      current_price_eur: 5.18,
      previous_close: 5.17,
      last_price_at: today
    }
  ];

  const exposures: AssetExposure[] = [
    ...matchPresetExposures('asset-iwda', 'iShares Core MSCI World UCITS ETF', 'IWDA.AS', 'IE00B4L5Y983'),
    ...matchPresetExposures('asset-vwce', 'Vanguard FTSE All-World UCITS ETF', 'VWCE.DE', 'IE00BK5BQT80'),
    { asset_id: 'asset-aapl', dimension: 'country', label: 'États-Unis', weight_pct: 100, source: 'yahoo' },
    { asset_id: 'asset-aapl', dimension: 'sector', label: 'Technologie', weight_pct: 100, source: 'yahoo' },
    { asset_id: 'asset-msft', dimension: 'country', label: 'États-Unis', weight_pct: 100, source: 'yahoo' },
    { asset_id: 'asset-msft', dimension: 'sector', label: 'Technologie', weight_pct: 100, source: 'yahoo' },
    { asset_id: 'asset-kbc', dimension: 'country', label: 'Belgique', weight_pct: 100, source: 'yahoo' },
    { asset_id: 'asset-kbc', dimension: 'sector', label: 'Services financiers', weight_pct: 100, source: 'yahoo' },
    { asset_id: 'asset-aggh', dimension: 'country', label: 'États-Unis', weight_pct: 45, source: 'preset' },
    { asset_id: 'asset-aggh', dimension: 'country', label: 'Zone Euro', weight_pct: 32, source: 'preset' },
    { asset_id: 'asset-aggh', dimension: 'country', label: 'Japon & Autres', weight_pct: 23, source: 'preset' },
    { asset_id: 'asset-aggh', dimension: 'sector', label: 'Obligations / Taux fixes', weight_pct: 100, source: 'preset' }
  ];

  const assetsMap = new Map(assets.map((a) => [a.id, a]));
  const mkBuy = (
    id: string,
    assetId: string,
    date: string,
    qty: number,
    unitPrice: number,
    fx = 1,
    fee = 1,
    autoTob = false
  ): Transaction => {
    const asset = assetsMap.get(assetId)!;
    const gross = Math.round(qty * unitPrice * fx * 100) / 100;
    const { rate, cap } = determineTobRate(asset);
    return {
      id,
      account_id: 'acc-tr-1',
      asset_id: assetId,
      type: 'BUY',
      date,
      quantity: qty,
      unit_price: unitPrice,
      currency: asset.currency,
      fx_rate_to_eur: fx,
      gross_amount_eur: gross,
      fee_eur: fee,
      tob_eur: computeTobEur(gross, rate, cap),
      withholding_tax_eur: 0,
      is_tob_auto_withheld: autoTob,
      is_tax_auto_withheld: false
    };
  };

  const mkSell = (
    id: string,
    assetId: string,
    date: string,
    qty: number,
    unitPrice: number,
    fx = 1,
    fee = 1,
    autoTob = false
  ): Transaction => {
    const asset = assetsMap.get(assetId)!;
    const gross = Math.round(qty * unitPrice * fx * 100) / 100;
    const { rate, cap } = determineTobRate(asset);
    return {
      id,
      account_id: 'acc-tr-1',
      asset_id: assetId,
      type: 'SELL',
      date,
      quantity: qty,
      unit_price: unitPrice,
      currency: asset.currency,
      fx_rate_to_eur: fx,
      gross_amount_eur: gross,
      fee_eur: fee,
      tob_eur: computeTobEur(gross, rate, cap),
      withholding_tax_eur: 0,
      is_tob_auto_withheld: autoTob,
      is_tax_auto_withheld: false
    };
  };

  const transactions: Transaction[] = [
    mkBuy('tx-1', 'asset-iwda', '2024-04-12', 65, 86.4, 1, 0, false),
    mkBuy('tx-2', 'asset-aapl', '2024-06-18', 18, 212.0, 0.93, 1, false),
    mkBuy('tx-3', 'asset-vwce', '2024-11-05', 30, 118.5, 1, 0, false),
    mkBuy('tx-4', 'asset-kbc', '2025-02-14', 45, 64.5, 1, 1, false),
    mkBuy('tx-5', 'asset-msft', '2025-05-20', 8, 410.0, 0.92, 1, false),
    mkBuy('tx-6', 'asset-iwda', '2025-09-10', 35, 98.2, 1, 0, false),
    mkBuy('tx-7', 'asset-aggh', '2025-11-12', 600, 4.86, 1, 1, false),
    // Achats 2026 (lots FIFO post-2026)
    mkBuy('tx-8', 'asset-iwda', '2026-02-09', 28, 106.5, 1, 0, false),
    mkBuy('tx-9', 'asset-aapl', '2026-04-15', 7, 224.0, 0.94, 1, false),
    // Vente partielle en 2026 (avant migration BE)
    mkSell('tx-10', 'asset-aapl', '2026-06-20', 10, 236.0, 0.94, 1, false),
    // Achat après migration IBAN BE (15/09/2026) -> TOB retenue automatiquement
    mkBuy('tx-11', 'asset-iwda', '2026-10-08', 22, 114.2, 1, 0, true),
    // Dividendes 2026
    {
      id: 'tx-12',
      account_id: 'acc-tr-1',
      asset_id: 'asset-kbc',
      type: 'DIVIDEND',
      date: '2026-05-14',
      quantity: 45,
      unit_price: 4.15,
      currency: 'EUR',
      fx_rate_to_eur: 1,
      gross_amount_eur: 186.75,
      fee_eur: 0,
      tob_eur: 0,
      withholding_tax_eur: 56.03,
      is_tob_auto_withheld: false,
      is_tax_auto_withheld: true,
      notes: 'Dividende KBC (précompte 30% retenu à la source)'
    },
    {
      id: 'tx-13',
      account_id: 'acc-tr-1',
      asset_id: 'asset-aapl',
      type: 'DIVIDEND',
      date: '2026-08-14',
      quantity: 15,
      unit_price: 0.25,
      currency: 'USD',
      fx_rate_to_eur: 0.94,
      gross_amount_eur: 3.53,
      fee_eur: 0,
      tob_eur: 0,
      withholding_tax_eur: 0.53,
      is_tob_auto_withheld: false,
      is_tax_auto_withheld: false,
      notes: 'Dividende Apple (précompte US 15% - précompte belge 30% à déclarer)'
    },
    // Intérêts cash Trade Republic (avant et après migration BE)
    {
      id: 'tx-14',
      account_id: 'acc-tr-1',
      asset_id: null,
      type: 'INTEREST',
      date: '2026-07-01',
      quantity: 1,
      unit_price: 68.4,
      currency: 'EUR',
      fx_rate_to_eur: 1,
      gross_amount_eur: 68.4,
      fee_eur: 0,
      tob_eur: 0,
      withholding_tax_eur: 0,
      is_tob_auto_withheld: false,
      is_tax_auto_withheld: false,
      notes: 'Intérêts cash Trade Republic S1 2026 (IBAN DE - à déclarer)'
    },
    {
      id: 'tx-15',
      account_id: 'acc-tr-1',
      asset_id: null,
      type: 'INTEREST',
      date: '2026-11-01',
      quantity: 1,
      unit_price: 42.0,
      currency: 'EUR',
      fx_rate_to_eur: 1,
      gross_amount_eur: 42.0,
      fee_eur: 0,
      tob_eur: 0,
      withholding_tax_eur: 12.6,
      is_tob_auto_withheld: false,
      is_tax_auto_withheld: true,
      notes: 'Intérêts cash Trade Republic Oct 2026 (IBAN BE - 30% retenu)'
    },
    // Intérêts livret d'épargne réglementé belge
    {
      id: 'tx-16',
      account_id: 'acc-sav-1',
      asset_id: null,
      type: 'INTEREST',
      date: '2026-01-02',
      quantity: 1,
      unit_price: 518.5,
      currency: 'EUR',
      fx_rate_to_eur: 1,
      gross_amount_eur: 518.5,
      fee_eur: 0,
      tob_eur: 0,
      withholding_tax_eur: 0,
      is_tob_auto_withheld: false,
      is_tax_auto_withheld: false,
      notes: 'Intérêts annuels livret réglementé (< 1 020 € exonérés)'
    }
  ];

  const priceHistory: PricePoint[] = [
    ...generateSeries('IWDA.AS', 'EUR', 86.0, 118.4, '2024-04-01', today, 1),
    ...generateSeries('VWCE.DE', 'EUR', 112.0, 146.2, '2024-04-01', today, 2),
    ...generateSeries('AAPL', 'USD', 185.0, 244.5, '2024-04-01', today, 3),
    ...generateSeries('MSFT', 'USD', 395.0, 452.0, '2024-04-01', today, 4),
    ...generateSeries('KBC.BR', 'EUR', 61.0, 78.6, '2024-04-01', today, 5),
    ...generateSeries('EUNA.DE', 'EUR', 4.78, 5.18, '2024-04-01', today, 6),
    ...generateSeries('^GSPC', 'USD', 5150, 6080, '2024-04-01', today, 7)
  ];

  // Forcer exactement la photo du 31/12/2025 dans l'historique
  const photoPrices: Record<string, number> = {
    'IWDA.AS': 103.8,
    'VWCE.DE': 129.4,
    AAPL: 228.9,
    MSFT: 431.4,
    'KBC.BR': 71.2,
    'EUNA.DE': 4.92
  };
  for (const [ticker, val] of Object.entries(photoPrices)) {
    const existing = priceHistory.find((p) => p.ticker === ticker && p.date === '2025-12-31');
    if (existing) existing.close = val;
  }

  const fxHistory: FxPoint[] = generateSeries('EURUSD=X', 'USD', 0.925, 0.94, '2024-04-01', today, 9).map(
    (p) => ({
      currency: 'USD',
      date: p.date,
      pair: 'USDEUR=X',
      rate_to_eur: Math.round(p.close * 10000) / 10000
    })
  );

  return {
    accounts,
    assets,
    exposures,
    transactions,
    priceHistory,
    fxHistory
  };
}
