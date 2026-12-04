import Database from 'better-sqlite3';
import { randomUUID } from 'crypto';
import {
  Account,
  Asset,
  AssetExposure,
  FxPoint,
  PricePoint,
  SyncSettings,
  TaxYearSettings,
  Transaction
} from '@shared/types';
import { getDefaultTaxSettings } from '@shared/tax/belgianTaxEngine';
import { SCHEMA_SQL } from './schema';

export class PortfolioDatabase {
  public db: Database.Database;

  constructor(dbPath: string) {
    this.db = new Database(dbPath);
    this.db.exec(SCHEMA_SQL);
    this.ensureDefaultTaxYears();
  }

  private ensureDefaultTaxYears(): void {
    const years = [2025, 2026];
    for (const y of years) {
      const existing = this.db
        .prepare('SELECT year FROM tax_settings WHERE year = ?')
        .get(y);
      if (!existing) {
        this.saveTaxSettings(getDefaultTaxSettings(y));
      }
    }
  }

  // --- ACCOUNTS ---
  getAccounts(): Account[] {
    const rows = this.db.prepare('SELECT * FROM accounts ORDER BY created_at ASC').all() as any[];
    return rows.map((r) => ({
      ...r,
      is_regulated_savings: Boolean(r.is_regulated_savings)
    }));
  }

  upsertAccount(account: Omit<Account, 'created_at'> & { created_at?: string }): Account {
    const id = account.id || randomUUID();
    const createdAt = account.created_at || new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO accounts (
          id, name, broker_type, iban_type, iban, be_migration_date, cgt_regime,
          is_regulated_savings, savings_base_rate, savings_fidelity_rate,
          cash_balance_eur, currency, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name=excluded.name,
          broker_type=excluded.broker_type,
          iban_type=excluded.iban_type,
          iban=excluded.iban,
          be_migration_date=excluded.be_migration_date,
          cgt_regime=excluded.cgt_regime,
          is_regulated_savings=excluded.is_regulated_savings,
          savings_base_rate=excluded.savings_base_rate,
          savings_fidelity_rate=excluded.savings_fidelity_rate,
          cash_balance_eur=excluded.cash_balance_eur,
          currency=excluded.currency`
      )
      .run(
        id,
        account.name,
        account.broker_type,
        account.iban_type,
        account.iban ?? null,
        account.be_migration_date ?? null,
        account.cgt_regime,
        account.is_regulated_savings ? 1 : 0,
        account.savings_base_rate ?? 0,
        account.savings_fidelity_rate ?? 0,
        account.cash_balance_eur ?? 0,
        account.currency || 'EUR',
        createdAt
      );
    return { ...account, id, created_at: createdAt };
  }

  deleteAccount(id: string): void {
    this.db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
  }

  // --- ASSETS ---
  getAssets(): Asset[] {
    const rows = this.db.prepare('SELECT * FROM assets ORDER BY name ASC').all() as any[];
    return rows.map((r) => ({
      ...r,
      is_fsma_registered_be: Boolean(r.is_fsma_registered_be)
    }));
  }

  getAssetById(id: string): Asset | undefined {
    const r = this.db.prepare('SELECT * FROM assets WHERE id = ?').get(id) as any;
    if (!r) return undefined;
    return { ...r, is_fsma_registered_be: Boolean(r.is_fsma_registered_be) };
  }

  getAssetByTickerOrIsin(ticker?: string | null, isin?: string | null): Asset | undefined {
    if (isin) {
      const byIsin = this.db.prepare('SELECT * FROM assets WHERE UPPER(isin) = UPPER(?)').get(isin) as any;
      if (byIsin) return { ...byIsin, is_fsma_registered_be: Boolean(byIsin.is_fsma_registered_be) };
    }
    if (ticker) {
      const byTicker = this.db
        .prepare('SELECT * FROM assets WHERE UPPER(yahoo_ticker) = UPPER(?)')
        .get(ticker) as any;
      if (byTicker)
        return { ...byTicker, is_fsma_registered_be: Boolean(byTicker.is_fsma_registered_be) };
    }
    return undefined;
  }

  upsertAsset(asset: Asset): Asset {
    const id = asset.id || randomUUID();
    this.db
      .prepare(
        `INSERT INTO assets (
          id, isin, yahoo_ticker, name, asset_class, currency, domicile_country,
          distribution_policy, is_fsma_registered_be, bond_ratio_pct, tob_rate_override,
          price_2025_12_31_eur, country, sector, current_price, current_price_eur,
          previous_close, last_price_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          isin=excluded.isin,
          yahoo_ticker=excluded.yahoo_ticker,
          name=excluded.name,
          asset_class=excluded.asset_class,
          currency=excluded.currency,
          domicile_country=excluded.domicile_country,
          distribution_policy=excluded.distribution_policy,
          is_fsma_registered_be=excluded.is_fsma_registered_be,
          bond_ratio_pct=excluded.bond_ratio_pct,
          tob_rate_override=excluded.tob_rate_override,
          price_2025_12_31_eur=COALESCE(excluded.price_2025_12_31_eur, assets.price_2025_12_31_eur),
          country=COALESCE(excluded.country, assets.country),
          sector=COALESCE(excluded.sector, assets.sector),
          current_price=COALESCE(excluded.current_price, assets.current_price),
          current_price_eur=COALESCE(excluded.current_price_eur, assets.current_price_eur),
          previous_close=COALESCE(excluded.previous_close, assets.previous_close),
          last_price_at=COALESCE(excluded.last_price_at, assets.last_price_at)`
      )
      .run(
        id,
        asset.isin ?? null,
        asset.yahoo_ticker,
        asset.name,
        asset.asset_class,
        asset.currency || 'EUR',
        asset.domicile_country ?? null,
        asset.distribution_policy || 'na',
        asset.is_fsma_registered_be ? 1 : 0,
        asset.bond_ratio_pct ?? 0,
        asset.tob_rate_override ?? null,
        asset.price_2025_12_31_eur ?? null,
        asset.country ?? null,
        asset.sector ?? null,
        asset.current_price ?? null,
        asset.current_price_eur ?? null,
        asset.previous_close ?? null,
        asset.last_price_at ?? null
      );
    return { ...asset, id };
  }

  updateAssetQuote(
    assetId: string,
    patch: Partial<
      Pick<
        Asset,
        | 'current_price'
        | 'current_price_eur'
        | 'previous_close'
        | 'last_price_at'
        | 'price_2025_12_31_eur'
        | 'country'
        | 'sector'
      >
    >
  ): void {
    const fields: string[] = [];
    const values: any[] = [];
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) {
        fields.push(`${k} = ?`);
        values.push(v);
      }
    }
    if (fields.length === 0) return;
    values.push(assetId);
    this.db.prepare(`UPDATE assets SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  }

  deleteAsset(id: string): void {
    this.db.prepare('DELETE FROM assets WHERE id = ?').run(id);
  }

  // --- EXPOSURES ---
  getExposures(assetId?: string): AssetExposure[] {
    if (assetId) {
      return this.db
        .prepare('SELECT * FROM asset_exposures WHERE asset_id = ? ORDER BY weight_pct DESC')
        .all(assetId) as AssetExposure[];
    }
    return this.db
      .prepare('SELECT * FROM asset_exposures ORDER BY weight_pct DESC')
      .all() as AssetExposure[];
  }

  replaceAssetExposures(
    assetId: string,
    dimension: 'country' | 'sector' | 'all',
    items: Omit<AssetExposure, 'id' | 'asset_id'>[]
  ): void {
    const tx = this.db.transaction(() => {
      if (dimension === 'all') {
        this.db.prepare('DELETE FROM asset_exposures WHERE asset_id = ?').run(assetId);
      } else {
        this.db
          .prepare('DELETE FROM asset_exposures WHERE asset_id = ? AND dimension = ?')
          .run(assetId, dimension);
      }
      const stmt = this.db.prepare(
        `INSERT INTO asset_exposures (id, asset_id, dimension, label, weight_pct, source)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const item of items) {
        stmt.run(randomUUID(), assetId, item.dimension, item.label, item.weight_pct, item.source);
      }
    });
    tx();
  }

  // --- TRANSACTIONS ---
  getTransactions(): Transaction[] {
    const rows = this.db
      .prepare('SELECT * FROM transactions ORDER BY date DESC, created_at DESC')
      .all() as any[];
    return rows.map((r) => ({
      ...r,
      is_tob_auto_withheld: Boolean(r.is_tob_auto_withheld),
      is_tax_auto_withheld: Boolean(r.is_tax_auto_withheld)
    }));
  }

  upsertTransaction(tx: Transaction): Transaction {
    const id = tx.id || randomUUID();
    const createdAt = tx.created_at || new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO transactions (
          id, account_id, asset_id, type, date, quantity, unit_price, currency,
          fx_rate_to_eur, gross_amount_eur, fee_eur, tob_eur, withholding_tax_eur,
          is_tob_auto_withheld, is_tax_auto_withheld, reynders_gain_eur, notes,
          external_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          account_id=excluded.account_id,
          asset_id=excluded.asset_id,
          type=excluded.type,
          date=excluded.date,
          quantity=excluded.quantity,
          unit_price=excluded.unit_price,
          currency=excluded.currency,
          fx_rate_to_eur=excluded.fx_rate_to_eur,
          gross_amount_eur=excluded.gross_amount_eur,
          fee_eur=excluded.fee_eur,
          tob_eur=excluded.tob_eur,
          withholding_tax_eur=excluded.withholding_tax_eur,
          is_tob_auto_withheld=excluded.is_tob_auto_withheld,
          is_tax_auto_withheld=excluded.is_tax_auto_withheld,
          reynders_gain_eur=excluded.reynders_gain_eur,
          notes=excluded.notes,
          external_id=excluded.external_id`
      )
      .run(
        id,
        tx.account_id,
        tx.asset_id ?? null,
        tx.type,
        tx.date,
        tx.quantity,
        tx.unit_price,
        tx.currency || 'EUR',
        tx.fx_rate_to_eur ?? 1,
        tx.gross_amount_eur,
        tx.fee_eur ?? 0,
        tx.tob_eur ?? 0,
        tx.withholding_tax_eur ?? 0,
        tx.is_tob_auto_withheld ? 1 : 0,
        tx.is_tax_auto_withheld ? 1 : 0,
        tx.reynders_gain_eur ?? null,
        tx.notes ?? null,
        tx.external_id ?? null,
        createdAt
      );
    return { ...tx, id, created_at: createdAt };
  }

  hasExternalId(externalId: string): boolean {
    const row = this.db
      .prepare('SELECT id FROM transactions WHERE external_id = ?')
      .get(externalId);
    return Boolean(row);
  }

  deleteTransaction(id: string): void {
    this.db.prepare('DELETE FROM transactions WHERE id = ?').run(id);
  }

  // --- PRICE & FX HISTORY ---
  upsertPriceHistory(points: PricePoint[]): void {
    const stmt = this.db.prepare(
      `INSERT INTO price_history (ticker, date, close, currency)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(ticker, date) DO UPDATE SET close=excluded.close, currency=excluded.currency`
    );
    const run = this.db.transaction((rows: PricePoint[]) => {
      for (const p of rows) {
        stmt.run(p.ticker, p.date, p.close, p.currency);
      }
    });
    run(points);
  }

  getPriceHistory(ticker?: string): PricePoint[] {
    if (ticker) {
      return this.db
        .prepare('SELECT * FROM price_history WHERE ticker = ? ORDER BY date ASC')
        .all(ticker) as PricePoint[];
    }
    return this.db
      .prepare('SELECT * FROM price_history ORDER BY ticker ASC, date ASC')
      .all() as PricePoint[];
  }

  upsertFxHistory(points: FxPoint[]): void {
    const stmt = this.db.prepare(
      `INSERT INTO fx_history (currency, date, pair, rate_to_eur)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(currency, date) DO UPDATE SET rate_to_eur=excluded.rate_to_eur`
    );
    const run = this.db.transaction((rows: FxPoint[]) => {
      for (const p of rows) {
        stmt.run(p.currency, p.date, p.pair, p.rate_to_eur);
      }
    });
    run(points);
  }

  getFxHistory(currency?: string): FxPoint[] {
    if (currency) {
      return this.db
        .prepare('SELECT * FROM fx_history WHERE currency = ? ORDER BY date ASC')
        .all(currency) as FxPoint[];
    }
    return this.db
      .prepare('SELECT * FROM fx_history ORDER BY currency ASC, date ASC')
      .all() as FxPoint[];
  }

  // --- TAX & SYNC SETTINGS ---
  getTaxSettings(year: number): TaxYearSettings {
    const row = this.db.prepare('SELECT * FROM tax_settings WHERE year = ?').get(year) as any;
    if (!row) return getDefaultTaxSettings(year);
    return { ...row, is_couple: Boolean(row.is_couple) };
  }

  saveTaxSettings(settings: TaxYearSettings): TaxYearSettings {
    this.db
      .prepare(
        `INSERT INTO tax_settings (
          year, cgt_rate, cgt_annual_exemption_eur, cgt_carryforward_eur,
          dividend_exemption_eur, is_couple, regulated_savings_exemption_eur,
          reynders_rate, securities_account_tax_threshold_eur, securities_account_tax_rate
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(year) DO UPDATE SET
          cgt_rate=excluded.cgt_rate,
          cgt_annual_exemption_eur=excluded.cgt_annual_exemption_eur,
          cgt_carryforward_eur=excluded.cgt_carryforward_eur,
          dividend_exemption_eur=excluded.dividend_exemption_eur,
          is_couple=excluded.is_couple,
          regulated_savings_exemption_eur=excluded.regulated_savings_exemption_eur,
          reynders_rate=excluded.reynders_rate,
          securities_account_tax_threshold_eur=excluded.securities_account_tax_threshold_eur,
          securities_account_tax_rate=excluded.securities_account_tax_rate`
      )
      .run(
        settings.year,
        settings.cgt_rate,
        settings.cgt_annual_exemption_eur,
        settings.cgt_carryforward_eur,
        settings.dividend_exemption_eur,
        settings.is_couple ? 1 : 0,
        settings.regulated_savings_exemption_eur,
        settings.reynders_rate,
        settings.securities_account_tax_threshold_eur,
        settings.securities_account_tax_rate
      );
    return settings;
  }

  getSyncSettings(): SyncSettings {
    const row = this.db.prepare('SELECT * FROM sync_settings WHERE id = 1').get() as any;
    return {
      ...row,
      sync_on_startup: Boolean(row.sync_on_startup),
      keep_in_tray: Boolean(row.keep_in_tray)
    };
  }

  saveSyncSettings(patch: Partial<SyncSettings>): SyncSettings {
    const current = this.getSyncSettings();
    const merged: SyncSettings = { ...current, ...patch };
    this.db
      .prepare(
        `UPDATE sync_settings SET
          frequency = ?,
          daily_time = ?,
          granularity = ?,
          sync_on_startup = ?,
          keep_in_tray = ?,
          last_sync_at = ?,
          last_sync_status = ?,
          last_sync_error = ?
        WHERE id = 1`
      )
      .run(
        merged.frequency,
        merged.daily_time,
        merged.granularity,
        merged.sync_on_startup ? 1 : 0,
        merged.keep_in_tray ? 1 : 0,
        merged.last_sync_at ?? null,
        merged.last_sync_status,
        merged.last_sync_error ?? null
      );
    return merged;
  }

  clearAllPortfolioData(): void {
    const clear = this.db.transaction(() => {
      this.db.prepare('DELETE FROM transactions').run();
      this.db.prepare('DELETE FROM asset_exposures').run();
      this.db.prepare('DELETE FROM assets').run();
      this.db.prepare('DELETE FROM accounts').run();
      this.db.prepare('DELETE FROM price_history').run();
      this.db.prepare('DELETE FROM fx_history').run();
    });
    clear();
  }
}
