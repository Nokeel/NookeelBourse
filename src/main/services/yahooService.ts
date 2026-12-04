import YahooFinance from 'yahoo-finance2';
import { BrowserWindow } from 'electron';
import { PortfolioDatabase } from '../db/database';
import { Asset, FxPoint, PricePoint, SyncSettings } from '@shared/types';
import {
  matchPresetExposures,
  translateCountryFr,
  translateSectorFr
} from '@shared/presets/etfExposures';

const YFConstructor: typeof YahooFinance = (YahooFinance as any).default ?? YahooFinance;
const yahooFinance = new YFConstructor({
  suppressNotices: ['yahooSurvey']
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface YahooSearchResult {
  symbol: string;
  name: string;
  quoteType: string;
  exchange: string;
  currency?: string;
}

export class YahooSyncService {
  private db: PortfolioDatabase;
  private intervalTimer: NodeJS.Timeout | null = null;
  private dailyCheckTimer: NodeJS.Timeout | null = null;
  private lastDailyRunDate: string | null = null;
  private isSyncing = false;
  private getMainWindow: () => BrowserWindow | null;

  constructor(db: PortfolioDatabase, getMainWindow: () => BrowserWindow | null) {
    this.db = db;
    this.getMainWindow = getMainWindow;
  }

  private emitStatus(settings: SyncSettings): void {
    const win = this.getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('sync:status-changed', settings);
    }
  }

  startScheduler(): void {
    this.reschedule();
    const settings = this.db.getSyncSettings();
    if (settings.sync_on_startup && settings.frequency !== 'manual') {
      setTimeout(() => {
        void this.syncAll('startup');
      }, 2500);
    }
  }

  stopScheduler(): void {
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
    if (this.dailyCheckTimer) {
      clearInterval(this.dailyCheckTimer);
      this.dailyCheckTimer = null;
    }
  }

  reschedule(): void {
    this.stopScheduler();
    const settings = this.db.getSyncSettings();
    if (settings.frequency === 'manual') return;

    if (settings.frequency === 'daily') {
      this.dailyCheckTimer = setInterval(() => {
        const now = new Date();
        const today = now.toISOString().slice(0, 10);
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const currentTime = `${hh}:${mm}`;
        if (currentTime >= settings.daily_time && this.lastDailyRunDate !== today) {
          this.lastDailyRunDate = today;
          void this.syncAll('scheduled');
        }
      }, 30000);
      return;
    }

    const msMap: Record<string, number> = {
      '5m': 5 * 60 * 1000,
      '15m': 15 * 60 * 1000,
      '30m': 30 * 60 * 1000,
      '1h': 60 * 60 * 1000
    };
    const ms = msMap[settings.frequency] || 15 * 60 * 1000;
    this.intervalTimer = setInterval(() => {
      void this.syncAll('scheduled');
    }, ms);
  }

  async search(query: string): Promise<YahooSearchResult[]> {
    if (!query || query.trim().length < 2) return [];
    const res = await yahooFinance.search(query.trim(), {
      quotesCount: 12,
      newsCount: 0
    });
    return (res.quotes || [])
      .filter((q: any) => q.symbol && (q.shortname || q.longname))
      .map((q: any) => ({
        symbol: q.symbol,
        name: q.longname || q.shortname || q.symbol,
        quoteType: q.quoteType || 'EQUITY',
        exchange: q.exchDisp || q.exchange || '',
        currency: q.currency
      }));
  }

  async fetchAndSaveProfile(asset: Asset): Promise<void> {
    if (asset.asset_class === 'savings' || asset.asset_class === 'cash') return;

    const existingExposures = this.db.getExposures(asset.id);
    const hasManualCountry = existingExposures.some(
      (e) => e.dimension === 'country' && e.source === 'manual'
    );
    const hasManualSector = existingExposures.some(
      (e) => e.dimension === 'sector' && e.source === 'manual'
    );

    try {
      const summary = await yahooFinance.quoteSummary(asset.yahoo_ticker, {
        modules: ['assetProfile', 'topHoldings', 'price']
      });

      const country = summary.assetProfile?.country || summary.price?.currency;
      const sector = summary.assetProfile?.sector;

      if (asset.asset_class === 'stock') {
        if (country || sector) {
          this.db.updateAssetQuote(asset.id, {
            country: summary.assetProfile?.country ?? asset.country,
            sector: summary.assetProfile?.sector ?? asset.sector
          });
        }
        if (!hasManualCountry && summary.assetProfile?.country) {
          this.db.replaceAssetExposures(asset.id, 'country', [
            {
              dimension: 'country',
              label: translateCountryFr(summary.assetProfile.country),
              weight_pct: 100,
              source: 'yahoo'
            }
          ]);
        }
        if (!hasManualSector && summary.assetProfile?.sector) {
          this.db.replaceAssetExposures(asset.id, 'sector', [
            {
              dimension: 'sector',
              label: translateSectorFr(summary.assetProfile.sector),
              weight_pct: 100,
              source: 'yahoo'
            }
          ]);
        }
        return;
      }

      // ETF / Bond : essayer topHoldings + fallback presets UCITS
      const sectorWeights = summary.topHoldings?.sectorWeightings;
      const preset = matchPresetExposures(asset.id, asset.name, asset.yahoo_ticker, asset.isin);

      if (!hasManualSector) {
        if (Array.isArray(sectorWeights) && sectorWeights.length > 0) {
          const parsedSectors: { dimension: 'sector'; label: string; weight_pct: number; source: 'yahoo' }[] = [];
          for (const obj of sectorWeights) {
            for (const [k, v] of Object.entries(obj)) {
              if (typeof v === 'number' && v > 0) {
                parsedSectors.push({
                  dimension: 'sector',
                  label: translateSectorFr(k),
                  weight_pct: Math.round(v * 1000) / 10,
                  source: 'yahoo'
                });
              }
            }
          }
          if (parsedSectors.length > 0) {
            this.db.replaceAssetExposures(asset.id, 'sector', parsedSectors);
          }
        } else {
          const presetSectors = preset.filter((p) => p.dimension === 'sector');
          if (presetSectors.length > 0) {
            this.db.replaceAssetExposures(asset.id, 'sector', presetSectors);
          }
        }
      }

      if (!hasManualCountry) {
        const presetCountries = preset.filter((p) => p.dimension === 'country');
        if (presetCountries.length > 0) {
          this.db.replaceAssetExposures(asset.id, 'country', presetCountries);
        }
      }
    } catch {
      // Fallback presets même si quoteSummary échoue (ex: ticker européen sans profile)
      const preset = matchPresetExposures(asset.id, asset.name, asset.yahoo_ticker, asset.isin);
      if (!hasManualCountry) {
        const pc = preset.filter((p) => p.dimension === 'country');
        if (pc.length > 0) this.db.replaceAssetExposures(asset.id, 'country', pc);
      }
      if (!hasManualSector) {
        const ps = preset.filter((p) => p.dimension === 'sector');
        if (ps.length > 0) this.db.replaceAssetExposures(asset.id, 'sector', ps);
      }
    }
  }

  private async syncCurrencyHistory(currency: string, startDate: string): Promise<number> {
    if (currency === 'EUR') return 1;
    const pair = `${currency}EUR=X`;
    try {
      const chart = await yahooFinance.chart(pair, {
        period1: startDate,
        interval: '1d'
      });
      const points: FxPoint[] = (chart.quotes || [])
        .filter((q) => q.date && q.close != null && q.close > 0)
        .map((q) => ({
          currency,
          pair,
          date: new Date(q.date).toISOString().slice(0, 10),
          rate_to_eur: Math.round(q.close! * 100000) / 100000
        }));
      if (points.length > 0) {
        this.db.upsertFxHistory(points);
        return points[points.length - 1].rate_to_eur;
      }
    } catch {
      // Fallback via quote
    }
    try {
      const quote = await yahooFinance.quote(pair);
      if (quote.regularMarketPrice) {
        const today = new Date().toISOString().slice(0, 10);
        this.db.upsertFxHistory([
          { currency, pair, date: today, rate_to_eur: quote.regularMarketPrice }
        ]);
        return quote.regularMarketPrice;
      }
    } catch {
      // Ignore
    }
    return 1;
  }

  private async syncTickerHistory(
    ticker: string,
    currency: string,
    startDate: string,
    granularity: SyncSettings['granularity']
  ): Promise<{ price: number | null; prevClose: number | null; currency: string }> {
    const chart = await yahooFinance.chart(ticker, {
      period1: startDate,
      interval: '1d'
    });
    const validQuotes = (chart.quotes || []).filter((q) => q.date && q.close != null && q.close > 0);
    const points: PricePoint[] = validQuotes.map((q) => ({
      ticker,
      date: new Date(q.date).toISOString().slice(0, 10),
      close: Math.round(q.close! * 10000) / 10000,
      currency: chart.meta?.currency || currency
    }));
    if (points.length > 0) {
      this.db.upsertPriceHistory(points);
    }

    let latestPrice =
      chart.meta?.regularMarketPrice ??
      (validQuotes.length > 0 ? validQuotes[validQuotes.length - 1].close! : null);
    const prevClose =
      chart.meta?.chartPreviousClose ??
      (validQuotes.length > 1 ? validQuotes[validQuotes.length - 2].close! : latestPrice);

    // Si granularité intraday configurée, on récupère les derniers points récents pour affiner le dernier prix
    if (granularity === '15m' || granularity === '1h') {
      try {
        const recentStart = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);
        const intra = await yahooFinance.chart(ticker, {
          period1: recentStart,
          interval: granularity
        });
        const valid = (intra.quotes || []).filter((q) => q.close != null && q.close > 0);
        if (valid.length > 0) {
          const last = valid[valid.length - 1];
          latestPrice = last.close!;
          const iso = new Date(last.date).toISOString().slice(0, 10);
          this.db.upsertPriceHistory([
            {
              ticker,
              date: iso,
              close: Math.round(last.close! * 10000) / 10000,
              currency: intra.meta?.currency || currency
            }
          ]);
        }
      } catch {
        // Intraday optionnel (certains tickers/indices ne le supportent pas)
      }
    }

    return {
      price: latestPrice,
      prevClose,
      currency: chart.meta?.currency || currency
    };
  }

  async syncAll(trigger: 'manual' | 'scheduled' | 'startup' = 'manual'): Promise<SyncSettings> {
    if (this.isSyncing) {
      return this.db.getSyncSettings();
    }
    this.isSyncing = true;
    const settings = this.db.saveSyncSettings({
      last_sync_status: 'syncing',
      last_sync_error: null
    });
    this.emitStatus(settings);

    try {
      const assets = this.db.getAssets();
      const txs = this.db.getTransactions();

      // Date la plus ancienne (au moins début 2024 pour garantir la photo du 31/12/2025)
      let earliestDate = '2024-01-01';
      for (const tx of txs) {
        if (tx.date < earliestDate) earliestDate = tx.date;
      }

      // 1. Devises nécessaires
      const currencies = new Set<string>(['USD']);
      for (const a of assets) {
        if (a.currency && a.currency !== 'EUR') currencies.add(a.currency);
      }
      const latestFxMap = new Map<string, number>([['EUR', 1]]);
      for (const curr of currencies) {
        const rate = await this.syncCurrencyHistory(curr, earliestDate);
        latestFxMap.set(curr, rate);
      }

      // 2. Benchmarks standards (S&P 500 & MSCI World)
      const benchmarks = [
        { ticker: '^GSPC', currency: 'USD' },
        { ticker: 'IWDA.AS', currency: 'EUR' }
      ];
      for (const b of benchmarks) {
        try {
          await this.syncTickerHistory(b.ticker, b.currency, earliestDate, '1d');
        } catch {
          // Ne pas bloquer tout le sync si un benchmark échoue
        }
      }

      // 3. Actifs du portefeuille
      for (const asset of assets) {
        if (asset.asset_class === 'savings' || asset.asset_class === 'cash') continue;
        if (!asset.yahoo_ticker) continue;

        try {
          const { price, prevClose, currency: curr } = await this.syncTickerHistory(
            asset.yahoo_ticker,
            asset.currency,
            earliestDate,
            settings.granularity
          );
          await sleep(200);
          const fx = latestFxMap.get(curr) ?? (curr === 'EUR' ? 1 : 1);

          // Calcul auto de la photo du 31/12/2025 si manquante
          let photo2025Eur = asset.price_2025_12_31_eur;
          if (photo2025Eur == null) {
            const hist = this.db.getPriceHistory(asset.yahoo_ticker);
            const close2025 = [...hist].reverse().find((p) => p.date <= '2025-12-31');
            if (close2025) {
              const fxHist = this.db.getFxHistory(curr);
              const fx2025 =
                curr === 'EUR'
                  ? 1
                  : [...fxHist].reverse().find((f) => f.date <= '2025-12-31')?.rate_to_eur ?? fx;
              photo2025Eur = Math.round(close2025.close * fx2025 * 10000) / 10000;
            }
          }

          this.db.updateAssetQuote(asset.id, {
            current_price: price ?? undefined,
            current_price_eur: price != null ? Math.round(price * fx * 10000) / 10000 : undefined,
            previous_close: prevClose ?? undefined,
            last_price_at: new Date().toISOString(),
            price_2025_12_31_eur: photo2025Eur ?? undefined
          });

          // Mettre à jour pays & secteur si encore vides
          const existingExp = this.db.getExposures(asset.id);
          if (existingExp.length === 0) {
            await this.fetchAndSaveProfile(asset);
          }
        } catch (err) {
          console.warn(`Sync partiel échoué pour ${asset.yahoo_ticker} (${trigger}):`, err);
        }
      }

      const done = this.db.saveSyncSettings({
        last_sync_at: new Date().toISOString(),
        last_sync_status: 'success',
        last_sync_error: null
      });
      this.emitStatus(done);
      return done;
    } catch (error: any) {
      const failed = this.db.saveSyncSettings({
        last_sync_status: 'error',
        last_sync_error: error?.message || 'Erreur réseau lors de la synchronisation Yahoo Finance'
      });
      this.emitStatus(failed);
      return failed;
    } finally {
      this.isSyncing = false;
    }
  }
}
