import { describe, expect, it } from 'vitest';
import { buildPortfolioAnalytics } from '@shared/portfolio/performanceEngine';
import { buildDemoDataset } from '@shared/presets/demoData';
import { parseTradeRepublicCsv } from '@main/services/tradeRepublicImporter';

describe('Portfolio Performance Engine & Look-Through Exposures', () => {
  it('computes timeline, TWR, benchmark DCA S&P 500, and country/sector look-through weights', () => {
    const demo = buildDemoDataset('2026-12-04');
    const analytics = buildPortfolioAnalytics({
      accounts: demo.accounts,
      assets: demo.assets,
      exposures: demo.exposures,
      transactions: demo.transactions,
      priceHistory: demo.priceHistory,
      fxHistory: demo.fxHistory,
      benchmarkTicker: '^GSPC',
      today: '2026-12-04'
    });

    expect(analytics.positions.length).toBeGreaterThan(0);
    expect(analytics.totalValueEur).toBeGreaterThan(analytics.securitiesValueEur);
    expect(analytics.timeline.length).toBeGreaterThan(100);
    expect(analytics.timeline[0].date).toBe('2024-04-12');
    expect(analytics.timeline[analytics.timeline.length - 1].benchmarkDcaValueEur).toBeGreaterThan(0);

    const countrySum = analytics.exposureByCountry.reduce((s, c) => s + c.weightPct, 0);
    const sectorSum = analytics.exposureBySector.reduce((s, x) => s + x.weightPct, 0);
    expect(countrySum).toBeGreaterThan(98);
    expect(countrySum).toBeLessThan(102);
    expect(sectorSum).toBeGreaterThan(98);
    expect(sectorSum).toBeLessThan(102);
  });
});

describe('Trade Republic CSV Importer', () => {
  it('parses French Trade Republic CSV and flags BE vs DE TOB automation', () => {
    const demo = buildDemoDataset('2026-12-04');
    const trAcc = demo.accounts[0];
    const csv = [
      'Date;Type;ISIN;Description;Quantité;Cours;Montant;Frais;Devise',
      '2026-06-10;Achat;IE00B4L5Y983;iShares Core MSCI World;10;108,50;-1085,00;1,00;EUR',
      '2026-10-05;Achat;IE00B4L5Y983;iShares Core MSCI World;5;114,00;-570,00;0,00;EUR'
    ].join('\n');

    const rows = parseTradeRepublicCsv(csv, trAcc, demo.assets, new Set());
    expect(rows).toHaveLength(2);
    expect(rows[0].type).toBe('BUY');
    expect(rows[0].is_tob_auto_withheld).toBe(false); // Avant 2026-09-15
    expect(rows[0].tob_eur).toBe(1.3); // 0.12% de 1085 = 1.30€
    expect(rows[1].is_tob_auto_withheld).toBe(true); // Après 2026-09-15
  });
});
