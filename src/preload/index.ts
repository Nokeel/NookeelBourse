import { contextBridge, ipcRenderer } from 'electron';
import {
  Account,
  Asset,
  AssetExposure,
  SimulationInput,
  SyncSettings,
  TaxYearSettings,
  Transaction
} from '@shared/types';

const api = {
  getPortfolioState: (benchmarkTicker?: string) =>
    ipcRenderer.invoke('portfolio:get-state', benchmarkTicker),

  upsertAccount: (account: Account) => ipcRenderer.invoke('accounts:upsert', account),
  deleteAccount: (id: string) => ipcRenderer.invoke('accounts:delete', id),

  upsertAsset: (asset: Asset) => ipcRenderer.invoke('assets:upsert', asset),
  deleteAsset: (id: string) => ipcRenderer.invoke('assets:delete', id),
  saveAssetExposures: (
    assetId: string,
    dimension: 'country' | 'sector' | 'all',
    items: Omit<AssetExposure, 'id' | 'asset_id'>[]
  ) => ipcRenderer.invoke('assets:save-exposures', assetId, dimension, items),

  upsertTransaction: (tx: Transaction) => ipcRenderer.invoke('transactions:upsert', tx),
  deleteTransaction: (id: string) => ipcRenderer.invoke('transactions:delete', id),

  searchYahoo: (query: string) => ipcRenderer.invoke('yahoo:search', query),
  syncYahooNow: () => ipcRenderer.invoke('yahoo:sync-now'),
  fetchAssetProfile: (assetId: string) => ipcRenderer.invoke('yahoo:fetch-profile', assetId),
  saveSyncSettings: (patch: Partial<SyncSettings>) =>
    ipcRenderer.invoke('sync:save-settings', patch),
  onSyncStatusChanged: (callback: (settings: SyncSettings) => void) => {
    const listener = (_e: unknown, settings: SyncSettings) => callback(settings);
    ipcRenderer.on('sync:status-changed', listener);
    return () => {
      ipcRenderer.removeListener('sync:status-changed', listener);
    };
  },

  getTaxReport: (year: number) => ipcRenderer.invoke('tax:get-report', year),
  saveTaxSettings: (settings: TaxYearSettings) => ipcRenderer.invoke('tax:save-settings', settings),
  simulateSale: (input: SimulationInput) => ipcRenderer.invoke('tax:simulate-sale', input),

  exportTaxPdf: (year: number) => ipcRenderer.invoke('report:export-pdf', year),
  exportTaxCsv: (year: number) => ipcRenderer.invoke('report:export-csv', year),

  pickAndParseTradeRepublic: (accountId: string) =>
    ipcRenderer.invoke('import:pick-and-parse-tr', accountId),
  commitImportedTransactions: (txs: Transaction[]) =>
    ipcRenderer.invoke('import:commit-transactions', txs),

  loadDemoData: () => ipcRenderer.invoke('data:load-demo'),
  clearAllData: () => ipcRenderer.invoke('data:clear-all'),
  backupSqlite: () => ipcRenderer.invoke('data:backup-sqlite')
};

export type BelgeFolioApi = typeof api;

contextBridge.exposeInMainWorld('api', api);
