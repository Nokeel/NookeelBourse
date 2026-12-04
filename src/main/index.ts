import { app, BrowserWindow, Menu, Tray, dialog, ipcMain, nativeImage } from 'electron';
import { join } from 'path';
import { readFile, copyFile } from 'fs/promises';
import { existsSync } from 'fs';
import { PortfolioDatabase } from './db/database';
import { YahooSyncService } from './services/yahooService';
import { buildPortfolioAnalytics } from '@shared/portfolio/performanceEngine';
import {
  computeBelgianTaxReport,
  simulateSale
} from '@shared/tax/belgianTaxEngine';
import {
  parseTradeRepublicCsv,
  parseTradeRepublicPdfBuffer
} from './services/tradeRepublicImporter';
import { exportTaxReportCsv, exportTaxReportPdf } from './services/reportService';
import { buildDemoDataset } from '@shared/presets/demoData';
import {
  Account,
  Asset,
  AssetExposure,
  SimulationInput,
  SyncSettings,
  TaxYearSettings,
  Transaction
} from '@shared/types';
import { matchPresetExposures } from '@shared/presets/etfExposures';

// Séparation stricte des données :
//  - version installée (prod) : <appData>/BelgeFolio
//  - `npm run dev` (test)     : <appData>/BelgeFolio-Dev
// Sans ça, le dev (nom "belgefolio") et la prod ("BelgeFolio") pointeraient vers le même
// dossier sur macOS et Windows, dont les systèmes de fichiers ignorent la casse.
const IS_DEV = !app.isPackaged;
const APP_TITLE = IS_DEV ? 'BelgeFolio (DEV)' : 'BelgeFolio';
app.setPath('userData', join(app.getPath('appData'), IS_DEV ? 'BelgeFolio-Dev' : 'BelgeFolio'));

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let db: PortfolioDatabase;
let yahooService: YahooSyncService;

function createTray(): void {
  if (tray) return;
  // Icône SVG minimaliste encodée en DataURL pour compatibilité Mac & Windows sans asset externe manquant
  const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>`;
  const img = nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svgIcon).toString('base64')}`
  );
  tray = new Tray(img.resize({ width: 16, height: 16 }));
  tray.setToolTip(`${APP_TITLE} — Suivi Bourse & Fiscalité Belge`);
  const menu = Menu.buildFromTemplate([
    {
      label: 'Ouvrir BelgeFolio',
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
      }
    },
    {
      label: 'Synchroniser Yahoo Finance maintenant',
      click: () => {
        void yahooService.syncAll('manual');
      }
    },
    { type: 'separator' },
    {
      label: 'Quitter',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
  tray.setContextMenu(menu);
  tray.on('double-click', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: APP_TITLE,
    backgroundColor: '#090d16',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.on('close', (e) => {
    const syncCfg = db.getSyncSettings();
    if (!isQuitting && syncCfg.keep_in_tray && process.platform !== 'linux') {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

// Charge le jeu de démo uniquement en dev, et seulement à la toute première création de la base,
// pour qu'un portefeuille vidé volontairement reste vide au redémarrage.
// La version installée démarre toujours vide (démo disponible via Paramètres).
function seedDemoOnFirstRun(isNewDatabase: boolean): void {
  if (!IS_DEV || !isNewDatabase) return;
  const accounts = db.getAccounts();
  if (accounts.length > 0) return;
  const demo = buildDemoDataset(new Date().toISOString().slice(0, 10));
  for (const a of demo.accounts) db.upsertAccount(a);
  for (const asset of demo.assets) db.upsertAsset(asset);
  for (const asset of demo.assets) {
    const exp = demo.exposures.filter((e) => e.asset_id === asset.id);
    if (exp.length > 0) db.replaceAssetExposures(asset.id, 'all', exp);
  }
  for (const tx of demo.transactions) db.upsertTransaction(tx);
  db.upsertPriceHistory(demo.priceHistory);
  db.upsertFxHistory(demo.fxHistory);
}

function registerIpcHandlers(): void {
  ipcMain.handle('portfolio:get-state', (_e, benchmarkTicker?: string) => {
    const accounts = db.getAccounts();
    const assets = db.getAssets();
    const exposures = db.getExposures();
    const transactions = db.getTransactions();
    const priceHistory = db.getPriceHistory();
    const fxHistory = db.getFxHistory();
    const syncSettings = db.getSyncSettings();
    const analytics = buildPortfolioAnalytics({
      accounts,
      assets,
      exposures,
      transactions,
      priceHistory,
      fxHistory,
      benchmarkTicker: benchmarkTicker || '^GSPC'
    });
    return {
      accounts,
      assets,
      exposures,
      transactions,
      priceHistory,
      fxHistory,
      syncSettings,
      analytics
    };
  });

  // Accounts
  ipcMain.handle('accounts:upsert', (_e, account: Account) => db.upsertAccount(account));
  ipcMain.handle('accounts:delete', (_e, id: string) => db.deleteAccount(id));

  // Assets & Exposures
  ipcMain.handle('assets:upsert', async (_e, asset: Asset) => {
    const saved = db.upsertAsset(asset);
    const existing = db.getExposures(saved.id);
    if (existing.length === 0 && saved.asset_class === 'etf') {
      const preset = matchPresetExposures(saved.id, saved.name, saved.yahoo_ticker, saved.isin);
      if (preset.length > 0) db.replaceAssetExposures(saved.id, 'all', preset);
    }
    return saved;
  });
  ipcMain.handle('assets:delete', (_e, id: string) => db.deleteAsset(id));
  ipcMain.handle(
    'assets:save-exposures',
    (
      _e,
      assetId: string,
      dimension: 'country' | 'sector' | 'all',
      items: Omit<AssetExposure, 'id' | 'asset_id'>[]
    ) => {
      db.replaceAssetExposures(assetId, dimension, items);
      return db.getExposures(assetId);
    }
  );

  // Transactions
  ipcMain.handle('transactions:upsert', (_e, tx: Transaction) => db.upsertTransaction(tx));
  ipcMain.handle('transactions:delete', (_e, id: string) => db.deleteTransaction(id));

  // Yahoo Finance Search & Sync
  ipcMain.handle('yahoo:search', (_e, query: string) => yahooService.search(query));
  ipcMain.handle('yahoo:sync-now', () => yahooService.syncAll('manual'));
  ipcMain.handle('yahoo:fetch-profile', (_e, assetId: string) => {
    const asset = db.getAssetById(assetId);
    if (asset) return yahooService.fetchAndSaveProfile(asset);
    return undefined;
  });
  ipcMain.handle('sync:save-settings', (_e, patch: Partial<SyncSettings>) => {
    const saved = db.saveSyncSettings(patch);
    yahooService.reschedule();
    return saved;
  });

  // Belgian Tax Engine & Simulator
  ipcMain.handle('tax:get-report', (_e, year: number) => {
    const accounts = db.getAccounts();
    const assets = db.getAssets();
    const exposures = db.getExposures();
    const transactions = db.getTransactions();
    const priceHistory = db.getPriceHistory();
    const fxHistory = db.getFxHistory();
    const settings = db.getTaxSettings(year);
    const analytics = buildPortfolioAnalytics({
      accounts,
      assets,
      exposures,
      transactions,
      priceHistory,
      fxHistory
    });
    return computeBelgianTaxReport(
      transactions,
      assets,
      accounts,
      year,
      settings,
      analytics.securitiesValueEur
    );
  });

  ipcMain.handle('tax:save-settings', (_e, settings: TaxYearSettings) =>
    db.saveTaxSettings(settings)
  );

  ipcMain.handle('tax:simulate-sale', (_e, input: SimulationInput) => {
    const year = Number(input.simulation_date.slice(0, 4));
    const settings = db.getTaxSettings(year);
    return simulateSale(
      input,
      db.getTransactions(),
      db.getAssets(),
      db.getAccounts(),
      settings
    );
  });

  // Reports Export
  ipcMain.handle('report:export-pdf', (_e, year: number) => {
    const accounts = db.getAccounts();
    const assets = db.getAssets();
    const exposures = db.getExposures();
    const transactions = db.getTransactions();
    const analytics = buildPortfolioAnalytics({
      accounts,
      assets,
      exposures,
      transactions,
      priceHistory: db.getPriceHistory(),
      fxHistory: db.getFxHistory()
    });
    const report = computeBelgianTaxReport(
      transactions,
      assets,
      accounts,
      year,
      db.getTaxSettings(year),
      analytics.securitiesValueEur
    );
    return exportTaxReportPdf(mainWindow, report);
  });

  ipcMain.handle('report:export-csv', (_e, year: number) => {
    const accounts = db.getAccounts();
    const assets = db.getAssets();
    const exposures = db.getExposures();
    const transactions = db.getTransactions();
    const analytics = buildPortfolioAnalytics({
      accounts,
      assets,
      exposures,
      transactions,
      priceHistory: db.getPriceHistory(),
      fxHistory: db.getFxHistory()
    });
    const report = computeBelgianTaxReport(
      transactions,
      assets,
      accounts,
      year,
      db.getTaxSettings(year),
      analytics.securitiesValueEur
    );
    return exportTaxReportCsv(mainWindow, report);
  });

  // Trade Republic Importer
  ipcMain.handle('import:pick-and-parse-tr', async (_e, accountId: string) => {
    const account = db.getAccounts().find((a) => a.id === accountId);
    if (!account) throw new Error('Compte introuvable');
    const picked = await dialog.showOpenDialog(mainWindow ?? (undefined as any), {
      title: 'Sélectionner un relevé Trade Republic (CSV ou PDF)',
      properties: ['openFile'],
      filters: [{ name: 'Relevés Trade Republic', extensions: ['csv', 'pdf'] }]
    });
    if (picked.canceled || picked.filePaths.length === 0) {
      return { canceled: true, rows: [] };
    }
    const filePath = picked.filePaths[0];
    const assets = db.getAssets();
    const existingIds = new Set(
      db
        .getTransactions()
        .map((t) => t.external_id)
        .filter(Boolean) as string[]
    );

    if (filePath.toLowerCase().endsWith('.pdf')) {
      const buf = await readFile(filePath);
      const rows = await parseTradeRepublicPdfBuffer(buf, account, assets, existingIds);
      return { canceled: false, fileName: filePath, rows };
    }
    const csvText = await readFile(filePath, 'utf-8');
    const rows = parseTradeRepublicCsv(csvText, account, assets, existingIds);
    return { canceled: false, fileName: filePath, rows };
  });

  ipcMain.handle('import:commit-transactions', (_e, txs: Transaction[]) => {
    let inserted = 0;
    for (const tx of txs) {
      if (tx.external_id && db.hasExternalId(tx.external_id)) continue;
      db.upsertTransaction(tx);
      inserted += 1;
    }
    return { inserted };
  });

  // Demo & Backup
  ipcMain.handle('data:load-demo', () => {
    db.clearAllPortfolioData();
    const demo = buildDemoDataset(new Date().toISOString().slice(0, 10));
    for (const a of demo.accounts) db.upsertAccount(a);
    for (const asset of demo.assets) db.upsertAsset(asset);
    for (const asset of demo.assets) {
      const exp = demo.exposures.filter((e) => e.asset_id === asset.id);
      if (exp.length > 0) db.replaceAssetExposures(asset.id, 'all', exp);
    }
    for (const tx of demo.transactions) db.upsertTransaction(tx);
    db.upsertPriceHistory(demo.priceHistory);
    db.upsertFxHistory(demo.fxHistory);
    return true;
  });

  ipcMain.handle('data:clear-all', () => {
    db.clearAllPortfolioData();
    return true;
  });

  ipcMain.handle('data:backup-sqlite', async () => {
    const dbPath = join(app.getPath('userData'), 'belgefolio.db');
    const res = await dialog.showSaveDialog(mainWindow ?? (undefined as any), {
      title: 'Sauvegarder la base SQLite BelgeFolio',
      defaultPath: `belgefolio-backup-${new Date().toISOString().slice(0, 10)}.db`,
      filters: [{ name: 'Base SQLite', extensions: ['db'] }]
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    await copyFile(dbPath, res.filePath);
    return { canceled: false, filePath: res.filePath };
  });
}

app.whenReady().then(() => {
  const dbPath = join(app.getPath('userData'), 'belgefolio.db');
  const isNewDatabase = !existsSync(dbPath);
  db = new PortfolioDatabase(dbPath);
  seedDemoOnFirstRun(isNewDatabase);
  yahooService = new YahooSyncService(db, () => mainWindow);
  registerIpcHandlers();
  createWindow();
  createTray();
  yahooService.startScheduler();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else {
      mainWindow?.show();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  yahooService?.stopScheduler();
});

app.on('window-all-closed', () => {
  const syncCfg = db?.getSyncSettings();
  if (process.platform !== 'darwin' && !syncCfg?.keep_in_tray) {
    app.quit();
  }
});
