export type BrokerType =
  | 'trade_republic'
  | 'degiro'
  | 'bolero'
  | 'saxo'
  | 'regulated_savings'
  | 'other';

export type IbanType = 'DE' | 'BE' | 'OTHER';
export type CgtRegime = 'opt_in' | 'opt_out' | 'manual';

export interface Account {
  id: string;
  name: string;
  broker_type: BrokerType;
  iban_type: IbanType;
  iban?: string | null;
  be_migration_date?: string | null; // YYYY-MM-DD, ex: 2026-09-15 pour Trade Republic BE
  cgt_regime: CgtRegime;
  is_regulated_savings: boolean;
  savings_base_rate: number; // % annuel, ex: 1.25
  savings_fidelity_rate: number; // % annuel, ex: 1.50
  cash_balance_eur: number;
  currency: string;
  created_at: string;
}

export type AssetClass = 'stock' | 'etf' | 'bond' | 'savings' | 'cash';
export type DistributionPolicy = 'acc' | 'dist' | 'na';

export interface Asset {
  id: string;
  isin?: string | null;
  yahoo_ticker: string;
  name: string;
  asset_class: AssetClass;
  currency: string;
  domicile_country?: string | null; // Code ISO2: IE, LU, BE, US, FR, DE...
  distribution_policy: DistributionPolicy;
  is_fsma_registered_be: boolean; // Crucial pour TOB 1.32% vs 0.12% sur ETF cap EEE
  bond_ratio_pct: number; // > 10% => Taxe Reynders 30% applicable
  tob_rate_override?: number | null; // Ex: 0.0012, 0.0035, 0.0132
  price_2025_12_31_eur?: number | null; // Photo fiscale au 31/12/2025
  country?: string | null; // Pays principal (actions / obligations)
  sector?: string | null; // Secteur principal (actions)
  current_price?: number | null;
  current_price_eur?: number | null;
  previous_close?: number | null;
  last_price_at?: string | null;
}

export type ExposureDimension = 'country' | 'sector';
export type ExposureSource = 'yahoo' | 'preset' | 'manual';

export interface AssetExposure {
  id?: string;
  asset_id: string;
  dimension: ExposureDimension;
  label: string;
  weight_pct: number; // 0 à 100
  source: ExposureSource;
}

export type TransactionType =
  | 'BUY'
  | 'SELL'
  | 'DIVIDEND'
  | 'INTEREST'
  | 'DEPOSIT'
  | 'WITHDRAWAL'
  | 'FEE';

export interface Transaction {
  id: string;
  account_id: string;
  asset_id?: string | null;
  type: TransactionType;
  date: string; // YYYY-MM-DD
  quantity: number;
  unit_price: number; // En devise de l'actif (ou EUR pour dépôt/intérêt)
  currency: string;
  fx_rate_to_eur: number; // 1.0 si EUR, sinon valeur en EUR d'1 unité de devise
  gross_amount_eur: number; // Montant brut en EUR (qty * unit_price * fx)
  fee_eur: number;
  tob_eur: number;
  withholding_tax_eur: number; // Précompte mobilier déjà retenu (30% / 15%)
  is_tob_auto_withheld: boolean; // True si courtier BE (ex: TR après migration BE)
  is_tax_auto_withheld: boolean; // True si précompte retenu à la source
  reynders_gain_eur?: number | null; // Composante intérêts obligataires si vente fonds >10%
  notes?: string | null;
  external_id?: string | null;
  created_at?: string;
}

export interface PricePoint {
  ticker: string;
  date: string; // YYYY-MM-DD
  close: number;
  currency: string;
}

export interface FxPoint {
  pair: string; // Ex: EURUSD=X ou USDEUR=X (on stocke EUR par 1 unité de devise)
  currency: string; // Ex: USD
  date: string; // YYYY-MM-DD
  rate_to_eur: number;
}

export type SyncFrequency = 'manual' | '5m' | '15m' | '30m' | '1h' | 'daily';
export type SyncGranularity = '1d' | '15m' | '1h';

export interface SyncSettings {
  frequency: SyncFrequency;
  daily_time: string; // HH:mm ex: "22:15"
  granularity: SyncGranularity;
  sync_on_startup: boolean;
  keep_in_tray: boolean;
  last_sync_at?: string | null;
  last_sync_status: 'idle' | 'syncing' | 'success' | 'error';
  last_sync_error?: string | null;
}

export interface TaxYearSettings {
  year: number;
  cgt_rate: number; // 0.10 en 2026, 0 en 2025
  cgt_annual_exemption_eur: number; // 10000 en 2026
  cgt_carryforward_eur: number; // Jusqu'à 5000 (1000/an non utilisé)
  dividend_exemption_eur: number; // 833 EUR
  is_couple: boolean; // Double certaines franchises (dividendes 1666€, livret épargne)
  regulated_savings_exemption_eur: number; // 1050 (2025), 1020 (2026)
  reynders_rate: number; // 0.30
  securities_account_tax_threshold_eur: number; // 1000000
  securities_account_tax_rate: number; // 0.003
}

export interface PositionSummary {
  asset: Asset;
  account_id: string;
  quantity: number;
  avg_cost_eur: number; // PRU économique (avec frais & TOB)
  total_invested_eur: number;
  fiscal_pre2026_qty: number;
  fiscal_pre2026_basis_eur: number; // max(photo 31/12/2025, PMP historique)
  current_price_eur: number;
  market_value_eur: number;
  unrealized_pnl_eur: number;
  unrealized_pnl_pct: number;
  daily_change_pct: number;
  daily_change_eur: number;
  applicable_tob_rate: number;
  applicable_tob_cap_eur: number;
  exposures: {
    countries: { label: string; weight_pct: number }[];
    sectors: { label: string; weight_pct: number }[];
  };
}

export interface FifoLotBreakdown {
  source: 'PRE_2026_POOL' | 'POST_2026_FIFO';
  acquisition_date: string;
  quantity_used: number;
  unit_basis_eur: number;
  photo_2025_used?: boolean;
  cost_basis_eur: number;
}

export interface CapitalGainSaleDetail {
  transaction_id: string;
  date: string;
  asset_id: string;
  asset_name: string;
  ticker: string;
  quantity_sold: number;
  gross_proceeds_eur: number;
  fiscal_cost_basis_eur: number;
  economic_cost_basis_eur: number;
  fees_and_tob_eur: number;
  gross_capital_gain_eur: number; // Base légale (sans déduction frais/TOB)
  economic_capital_gain_eur: number; // Gain réel net (après frais/TOB)
  reynders_taxable_base_eur: number;
  reynders_tax_eur: number;
  cgt_taxable_base_eur: number; // Après déduction éventuelle base Reynders
  lots_used: FifoLotBreakdown[];
  is_auto_withheld: boolean;
}

export interface TobPeriodSummary {
  period_key: string; // Ex: "2026-01_02"
  period_label: string; // Ex: "Janvier – Février 2026"
  deadline_date: string; // Dernier jour ouvrable du 2e mois suivant
  transactions_count: number;
  total_tob_eur: number;
  auto_withheld_tob_eur: number;
  manual_declaration_tob_eur: number;
  breakdown_by_rate: {
    rate: number;
    base_amount_eur: number;
    tax_eur: number;
    manual_tax_eur: number;
  }[];
}

export interface BelgianTaxReport {
  year: number;
  settings: TaxYearSettings;
  cgt: {
    applicable: boolean;
    sales: CapitalGainSaleDetail[];
    total_gross_gains_eur: number;
    total_gross_losses_eur: number;
    net_cgt_base_eur: number; // Gains - Pertes même année (min 0)
    total_exemption_available_eur: number;
    exemption_used_eur: number;
    exemption_remaining_eur: number;
    carryforward_next_year_eur: number;
    taxable_after_exemption_eur: number;
    estimated_cgt_tax_eur: number; // 10%
    already_withheld_cgt_eur: number;
    net_cgt_due_or_refund_eur: number; // Positif = à payer, négatif = à récupérer
  };
  reynders: {
    total_base_eur: number;
    total_tax_eur: number;
  };
  tob: {
    periods: TobPeriodSummary[];
    total_tob_eur: number;
    total_manual_tob_eur: number;
    total_auto_tob_eur: number;
  };
  dividends: {
    individual_stocks_gross_eur: number;
    etf_funds_gross_eur: number;
    total_withholding_paid_eur: number;
    exemption_limit_eur: number; // 833 ou 1666
    exempted_dividend_base_eur: number;
    reclaimable_withholding_eur: number; // Codes 1437 / 2437 (max 249.90€ ou 499.80€)
    remaining_tax_to_declare_eur: number; // Si courtier étranger sans retenue
  };
  interest_and_savings: {
    non_regulated_gross_eur: number; // Ex: Trade Republic cash
    non_regulated_withheld_eur: number;
    non_regulated_due_eur: number; // 30% si pas retenu
    regulated_gross_eur: number;
    regulated_exemption_limit_eur: number; // 1020 ou 1050 (x2 si couple)
    regulated_taxable_excess_eur: number;
    regulated_tax_15_eur: number;
  };
  foreign_accounts: {
    requires_bnb_and_cadre_xiii: boolean;
    accounts_concerned: { name: string; iban?: string | null; period_note: string }[];
  };
  securities_account_tax: {
    portfolio_value_eur: number;
    threshold_eur: number;
    is_above_threshold: boolean;
    estimated_annual_tax_eur: number;
  };
}

export interface SimulationInput {
  asset_id: string;
  account_id: string;
  quantity: number;
  simulated_price_eur: number;
  simulation_date: string; // YYYY-MM-DD
  fee_eur: number;
  reynders_gain_pct?: number; // Si ETF obligataire (>10% créances)
}

export interface SimulationResult {
  asset_name: string;
  ticker: string;
  quantity_sold: number;
  gross_proceeds_eur: number;
  tob_rate: number;
  tob_eur: number;
  fee_eur: number;
  fiscal_cost_basis_eur: number;
  economic_cost_basis_eur: number;
  gross_capital_gain_eur: number;
  economic_capital_gain_eur: number;
  reynders_tax_eur: number;
  cgt_base_this_sale_eur: number;
  exemption_before_sale_eur: number;
  exemption_used_by_sale_eur: number;
  exemption_after_sale_eur: number;
  incremental_cgt_tax_eur: number; // Surcoût d'impôt 10% réel sur l'année
  total_taxes_and_fees_eur: number;
  net_cash_proceeds_eur: number;
  lots_used: FifoLotBreakdown[];
}
