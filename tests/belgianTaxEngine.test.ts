import { describe, expect, it } from 'vitest';
import {
  computeBelgianTaxReport,
  computeTobEur,
  determineTobRate,
  getDefaultTaxSettings,
  getTobPeriodInfo,
  simulateSale
} from '@shared/tax/belgianTaxEngine';
import { Account, Asset, Transaction } from '@shared/types';

const trAccount: Account = {
  id: 'acc-tr',
  name: 'Trade Republic',
  broker_type: 'trade_republic',
  iban_type: 'BE',
  iban: 'BE68539007547034',
  be_migration_date: '2026-09-15',
  cgt_regime: 'opt_out',
  is_regulated_savings: false,
  savings_base_rate: 0,
  savings_fidelity_rate: 0,
  cash_balance_eur: 1000,
  currency: 'EUR',
  created_at: '2024-01-01'
};

const savAccount: Account = {
  id: 'acc-sav',
  name: 'Livret BE',
  broker_type: 'regulated_savings',
  iban_type: 'BE',
  be_migration_date: null,
  cgt_regime: 'manual',
  is_regulated_savings: true,
  savings_base_rate: 1.2,
  savings_fidelity_rate: 1.6,
  cash_balance_eur: 10000,
  currency: 'EUR',
  created_at: '2024-01-01'
};

const iwdaAsset: Asset = {
  id: 'iwda',
  isin: 'IE00B4L5Y983',
  yahoo_ticker: 'IWDA.AS',
  name: 'iShares Core MSCI World',
  asset_class: 'etf',
  currency: 'EUR',
  domicile_country: 'IE',
  distribution_policy: 'acc',
  is_fsma_registered_be: false,
  bond_ratio_pct: 0,
  price_2025_12_31_eur: 105
};

const vwceAsset: Asset = {
  id: 'vwce',
  isin: 'IE00BK5BQT80',
  yahoo_ticker: 'VWCE.DE',
  name: 'Vanguard FTSE All-World',
  asset_class: 'etf',
  currency: 'EUR',
  domicile_country: 'IE',
  distribution_policy: 'acc',
  is_fsma_registered_be: true,
  bond_ratio_pct: 0,
  price_2025_12_31_eur: 130
};

const bondEtf: Asset = {
  id: 'bond-etf',
  isin: 'IE00BDBRDM35',
  yahoo_ticker: 'EUNA.DE',
  name: 'Global Aggregate Bond ETF',
  asset_class: 'bond',
  currency: 'EUR',
  domicile_country: 'IE',
  distribution_policy: 'acc',
  is_fsma_registered_be: false,
  bond_ratio_pct: 100,
  price_2025_12_31_eur: 5
};

const stockAsset: Asset = {
  id: 'aapl',
  isin: 'US0378331005',
  yahoo_ticker: 'AAPL',
  name: 'Apple Inc.',
  asset_class: 'stock',
  currency: 'USD',
  domicile_country: 'US',
  distribution_policy: 'dist',
  is_fsma_registered_be: false,
  bond_ratio_pct: 0,
  price_2025_12_31_eur: 190
};

describe('Belgian Tax Engine 2025-2026', () => {
  it('computes exact TOB rates and caps for IWDA, VWCE, stocks, and bonds', () => {
    expect(determineTobRate(iwdaAsset).rate).toBe(0.0012);
    expect(determineTobRate(iwdaAsset).cap).toBe(1300);

    expect(determineTobRate(vwceAsset).rate).toBe(0.0132);
    expect(determineTobRate(vwceAsset).cap).toBe(4000);

    expect(determineTobRate(stockAsset).rate).toBe(0.0035);
    expect(determineTobRate(stockAsset).cap).toBe(1600);

    expect(determineTobRate(bondEtf).rate).toBe(0.0012);
    expect(computeTobEur(2000000, 0.0012, 1300)).toBe(1300);
  });

  it('computes bi-monthly TOB periods and last-working-day deadlines', () => {
    const p1 = getTobPeriodInfo('2026-01-15');
    expect(p1.period_key).toBe('2026-01_02');
    expect(p1.deadline_date).toBe('2026-04-30');

    const p6 = getTobPeriodInfo('2026-11-20');
    expect(p6.period_key).toBe('2026-11_12');
    expect(p6.deadline_date).toBe('2027-02-26'); // 28 feb 2027 is Sunday -> Friday 26
  });

  it('applies 31/12/2025 photo vs higher historical cost + strict FIFO + 10k exemption', () => {
    const txs: Transaction[] = [
      // Pré-2026: acheté à 80€ (photo 31/12/2025 = 105€ -> on prend 105€ !)
      {
        id: '1',
        account_id: 'acc-tr',
        asset_id: 'iwda',
        type: 'BUY',
        date: '2025-03-01',
        quantity: 100,
        unit_price: 80,
        currency: 'EUR',
        fx_rate_to_eur: 1,
        gross_amount_eur: 8000,
        fee_eur: 1,
        tob_eur: 9.6,
        withholding_tax_eur: 0,
        is_tob_auto_withheld: false,
        is_tax_auto_withheld: false
      },
      // Post-2026 lot 1: acheté à 110€
      {
        id: '2',
        account_id: 'acc-tr',
        asset_id: 'iwda',
        type: 'BUY',
        date: '2026-02-10',
        quantity: 50,
        unit_price: 110,
        currency: 'EUR',
        fx_rate_to_eur: 1,
        gross_amount_eur: 5500,
        fee_eur: 1,
        tob_eur: 6.6,
        withholding_tax_eur: 0,
        is_tob_auto_withheld: false,
        is_tax_auto_withheld: false
      },
      // Vente de 120 parts à 200€ (100 du pool pré-2026 à 105€ + 20 du lot 2026 à 110€)
      {
        id: '3',
        account_id: 'acc-tr',
        asset_id: 'iwda',
        type: 'SELL',
        date: '2026-07-01',
        quantity: 120,
        unit_price: 200,
        currency: 'EUR',
        fx_rate_to_eur: 1,
        gross_amount_eur: 24000,
        fee_eur: 1,
        tob_eur: 28.8,
        withholding_tax_eur: 0,
        is_tob_auto_withheld: false,
        is_tax_auto_withheld: false
      }
    ];

    const report = computeBelgianTaxReport(
      txs,
      [iwdaAsset],
      [trAccount],
      2026,
      getDefaultTaxSettings(2026),
      6000
    );

    // Base fiscale = 100*105 + 20*110 = 10500 + 2200 = 12700€
    // Plus-value brute légale (frais/TOB non déductibles) = 24000 - 12700 = 11300€
    expect(report.cgt.sales[0].fiscal_cost_basis_eur).toBe(12700);
    expect(report.cgt.sales[0].gross_capital_gain_eur).toBe(11300);
    expect(report.cgt.exemption_used_eur).toBe(10000);
    expect(report.cgt.taxable_after_exemption_eur).toBe(1300);
    expect(report.cgt.estimated_cgt_tax_eur).toBe(130); // 10% de 1300€

    // TOB : avant 2026-09-15 -> toutes manuelles
    expect(report.tob.total_manual_tob_eur).toBe(35.4); // 6.6 + 28.8
    expect(report.tob.total_auto_tob_eur).toBe(0);
  });

  it('uses historical PMP if higher than 31/12/2025 photo (until 2030)', () => {
    const txs: Transaction[] = [
      {
        id: '1',
        account_id: 'acc-tr',
        asset_id: 'aapl',
        type: 'BUY',
        date: '2025-01-10',
        quantity: 10,
        unit_price: 230,
        currency: 'USD',
        fx_rate_to_eur: 1,
        gross_amount_eur: 2300, // 230€ > photo 190€
        fee_eur: 1,
        tob_eur: 8.05,
        withholding_tax_eur: 0,
        is_tob_auto_withheld: false,
        is_tax_auto_withheld: false
      },
      {
        id: '2',
        account_id: 'acc-tr',
        asset_id: 'aapl',
        type: 'SELL',
        date: '2026-04-01',
        quantity: 10,
        unit_price: 220,
        currency: 'USD',
        fx_rate_to_eur: 1,
        gross_amount_eur: 2200,
        fee_eur: 1,
        tob_eur: 7.7,
        withholding_tax_eur: 0,
        is_tob_auto_withheld: false,
        is_tax_auto_withheld: false
      }
    ];
    const report = computeBelgianTaxReport(
      txs,
      [stockAsset],
      [trAccount],
      2026,
      getDefaultTaxSettings(2026),
      0
    );
    expect(report.cgt.sales[0].fiscal_cost_basis_eur).toBe(2300);
    expect(report.cgt.sales[0].gross_capital_gain_eur).toBe(-100);
    expect(report.cgt.estimated_cgt_tax_eur).toBe(0);
  });

  it('prevents double taxation between Reynders 30% and 10% CGT & computes What-If simulation', () => {
    const txs: Transaction[] = [
      {
        id: '1',
        account_id: 'acc-tr',
        asset_id: 'bond-etf',
        type: 'BUY',
        date: '2026-01-15',
        quantity: 1000,
        unit_price: 5,
        currency: 'EUR',
        fx_rate_to_eur: 1,
        gross_amount_eur: 5000,
        fee_eur: 1,
        tob_eur: 6,
        withholding_tax_eur: 0,
        is_tob_auto_withheld: false,
        is_tax_auto_withheld: false
      }
    ];
    const sim = simulateSale(
      {
        asset_id: 'bond-etf',
        account_id: 'acc-tr',
        quantity: 1000,
        simulated_price_eur: 6,
        simulation_date: '2026-10-20',
        fee_eur: 1
      },
      txs,
      [bondEtf],
      [trAccount],
      getDefaultTaxSettings(2026)
    );

    expect(sim.gross_capital_gain_eur).toBe(1000);
    expect(sim.reynders_tax_eur).toBe(300); // 30% sur 1000€
    expect(sim.cgt_base_this_sale_eur).toBe(0); // Pas de double imposition
    expect(sim.incremental_cgt_tax_eur).toBe(0);
    expect(sim.tob_eur).toBe(7.2); // 0.12% de 6000€
  });

  it('computes 833€ dividend exemption (excluding ETFs) and 1020€ regulated savings exemption', () => {
    const txs: Transaction[] = [
      {
        id: 'd1',
        account_id: 'acc-tr',
        asset_id: 'aapl',
        type: 'DIVIDEND',
        date: '2026-05-01',
        quantity: 1,
        unit_price: 500,
        currency: 'EUR',
        fx_rate_to_eur: 1,
        gross_amount_eur: 500,
        fee_eur: 0,
        tob_eur: 0,
        withholding_tax_eur: 150,
        is_tob_auto_withheld: false,
        is_tax_auto_withheld: true
      },
      {
        id: 'd2',
        account_id: 'acc-tr',
        asset_id: 'iwda', // ETF exclu !
        type: 'DIVIDEND',
        date: '2026-06-01',
        quantity: 1,
        unit_price: 400,
        currency: 'EUR',
        fx_rate_to_eur: 1,
        gross_amount_eur: 400,
        fee_eur: 0,
        tob_eur: 0,
        withholding_tax_eur: 120,
        is_tob_auto_withheld: false,
        is_tax_auto_withheld: true
      },
      {
        id: 'i1',
        account_id: 'acc-sav',
        asset_id: null,
        type: 'INTEREST',
        date: '2026-01-02',
        quantity: 1,
        unit_price: 1220,
        currency: 'EUR',
        fx_rate_to_eur: 1,
        gross_amount_eur: 1220,
        fee_eur: 0,
        tob_eur: 0,
        withholding_tax_eur: 0,
        is_tob_auto_withheld: false,
        is_tax_auto_withheld: false
      }
    ];

    const report = computeBelgianTaxReport(
      txs,
      [stockAsset, iwdaAsset],
      [trAccount, savAccount],
      2026,
      getDefaultTaxSettings(2026),
      0
    );

    expect(report.dividends.individual_stocks_gross_eur).toBe(500);
    expect(report.dividends.etf_funds_gross_eur).toBe(400);
    expect(report.dividends.reclaimable_withholding_eur).toBe(150);

    expect(report.interest_and_savings.regulated_taxable_excess_eur).toBe(200);
    expect(report.interest_and_savings.regulated_tax_15_eur).toBe(30);
  });
});
