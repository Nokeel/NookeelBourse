export const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  broker_type TEXT NOT NULL DEFAULT 'trade_republic',
  iban_type TEXT NOT NULL DEFAULT 'DE',
  iban TEXT,
  be_migration_date TEXT,
  cgt_regime TEXT NOT NULL DEFAULT 'opt_out',
  is_regulated_savings INTEGER NOT NULL DEFAULT 0,
  savings_base_rate REAL NOT NULL DEFAULT 0,
  savings_fidelity_rate REAL NOT NULL DEFAULT 0,
  cash_balance_eur REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'EUR',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  isin TEXT,
  yahoo_ticker TEXT NOT NULL,
  name TEXT NOT NULL,
  asset_class TEXT NOT NULL DEFAULT 'stock',
  currency TEXT NOT NULL DEFAULT 'EUR',
  domicile_country TEXT,
  distribution_policy TEXT NOT NULL DEFAULT 'na',
  is_fsma_registered_be INTEGER NOT NULL DEFAULT 0,
  bond_ratio_pct REAL NOT NULL DEFAULT 0,
  tob_rate_override REAL,
  price_2025_12_31_eur REAL,
  country TEXT,
  sector TEXT,
  current_price REAL,
  current_price_eur REAL,
  previous_close REAL,
  last_price_at TEXT
);

CREATE TABLE IF NOT EXISTS asset_exposures (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  dimension TEXT NOT NULL CHECK(dimension IN ('country', 'sector')),
  label TEXT NOT NULL,
  weight_pct REAL NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual'
);
CREATE INDEX IF NOT EXISTS idx_exposures_asset ON asset_exposures(asset_id);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  asset_id TEXT REFERENCES assets(id) ON DELETE SET NULL,
  type TEXT NOT NULL,
  date TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 0,
  unit_price REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'EUR',
  fx_rate_to_eur REAL NOT NULL DEFAULT 1,
  gross_amount_eur REAL NOT NULL DEFAULT 0,
  fee_eur REAL NOT NULL DEFAULT 0,
  tob_eur REAL NOT NULL DEFAULT 0,
  withholding_tax_eur REAL NOT NULL DEFAULT 0,
  is_tob_auto_withheld INTEGER NOT NULL DEFAULT 0,
  is_tax_auto_withheld INTEGER NOT NULL DEFAULT 0,
  reynders_gain_eur REAL,
  notes TEXT,
  external_id TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_tx_asset ON transactions(asset_id);

CREATE TABLE IF NOT EXISTS price_history (
  ticker TEXT NOT NULL,
  date TEXT NOT NULL,
  close REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  PRIMARY KEY (ticker, date)
);

CREATE TABLE IF NOT EXISTS fx_history (
  currency TEXT NOT NULL,
  date TEXT NOT NULL,
  pair TEXT NOT NULL,
  rate_to_eur REAL NOT NULL,
  PRIMARY KEY (currency, date)
);

CREATE TABLE IF NOT EXISTS tax_settings (
  year INTEGER PRIMARY KEY,
  cgt_rate REAL NOT NULL,
  cgt_annual_exemption_eur REAL NOT NULL,
  cgt_carryforward_eur REAL NOT NULL DEFAULT 0,
  dividend_exemption_eur REAL NOT NULL DEFAULT 833,
  is_couple INTEGER NOT NULL DEFAULT 0,
  regulated_savings_exemption_eur REAL NOT NULL DEFAULT 1020,
  reynders_rate REAL NOT NULL DEFAULT 0.30,
  securities_account_tax_threshold_eur REAL NOT NULL DEFAULT 1000000,
  securities_account_tax_rate REAL NOT NULL DEFAULT 0.003
);

CREATE TABLE IF NOT EXISTS sync_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  frequency TEXT NOT NULL DEFAULT '15m',
  daily_time TEXT NOT NULL DEFAULT '22:15',
  granularity TEXT NOT NULL DEFAULT '1d',
  sync_on_startup INTEGER NOT NULL DEFAULT 1,
  keep_in_tray INTEGER NOT NULL DEFAULT 1,
  last_sync_at TEXT,
  last_sync_status TEXT NOT NULL DEFAULT 'idle',
  last_sync_error TEXT
);

INSERT OR IGNORE INTO sync_settings (id, frequency, daily_time, granularity, sync_on_startup, keep_in_tray)
VALUES (1, '15m', '22:15', '1d', 1, 1);
`;
