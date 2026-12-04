import React, { useCallback, useEffect, useState } from 'react';
import { Sidebar, NavTab } from './components/Sidebar';
import { DashboardPage } from './pages/DashboardPage';
import { PortfolioPage } from './pages/PortfolioPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { ComparisonPage } from './pages/ComparisonPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { TaxReportPage } from './pages/TaxReportPage';
import { SettingsPage } from './pages/SettingsPage';
import { TransactionModal } from './components/TransactionModal';
import { TradeRepublicImportModal } from './components/TradeRepublicImportModal';
import {
  Account,
  Asset,
  AssetExposure,
  BelgianTaxReport,
  PricePoint,
  SyncSettings,
  Transaction
} from '@shared/types';
import { PortfolioAnalytics } from '@shared/portfolio/performanceEngine';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [isDark, setIsDark] = useState(true);
  const [benchmarkTicker, setBenchmarkTicker] = useState('^GSPC');
  const [taxYear, setTaxYear] = useState(2026);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [exposures, setExposures] = useState<AssetExposure[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [priceHistory, setPriceHistory] = useState<PricePoint[]>([]);
  const [syncSettings, setSyncSettings] = useState<SyncSettings | null>(null);
  const [analytics, setAnalytics] = useState<PortfolioAnalytics | null>(null);
  const [taxReport, setTaxReport] = useState<BelgianTaxReport | null>(null);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  useEffect(() => {
    const html = document.documentElement;
    if (isDark) html.classList.add('dark');
    else html.classList.remove('dark');
  }, [isDark]);

  const loadAll = useCallback(async () => {
    const state = await window.api.getPortfolioState(benchmarkTicker);
    setAccounts(state.accounts);
    setAssets(state.assets);
    setExposures(state.exposures);
    setTransactions(state.transactions);
    setPriceHistory(state.priceHistory);
    setSyncSettings(state.syncSettings);
    setAnalytics(state.analytics);

    const report = await window.api.getTaxReport(taxYear);
    setTaxReport(report);
  }, [benchmarkTicker, taxYear]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const unsubscribe = window.api.onSyncStatusChanged((updated) => {
      setSyncSettings(updated);
      if (updated.last_sync_status === 'success') {
        void loadAll();
      }
    });
    return unsubscribe;
  }, [loadAll]);

  const handleSyncNow = async () => {
    await window.api.syncYahooNow();
    await loadAll();
  };

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        syncSettings={syncSettings}
        onSyncNow={handleSyncNow}
        isDark={isDark}
        onToggleTheme={() => setIsDark(!isDark)}
      />

      <main className="flex-1 overflow-y-auto">
        <div className="h-6 drag-region" />
        <div className="max-w-7xl mx-auto px-6 pb-12">
          {!analytics ? (
            <div className="py-20 text-center text-sm text-[var(--text-muted)]">
              Chargement de votre patrimoine…
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardPage
                  analytics={analytics}
                  taxReport={taxReport}
                  onNavigate={setActiveTab}
                  onNewTransaction={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                />
              )}

              {activeTab === 'portfolio' && (
                <PortfolioPage
                  analytics={analytics}
                  priceHistory={priceHistory}
                  transactions={transactions}
                  exposures={exposures}
                  onRefresh={loadAll}
                />
              )}

              {activeTab === 'transactions' && (
                <TransactionsPage
                  accounts={accounts}
                  assets={assets}
                  transactions={transactions}
                  onAdd={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                  onEdit={(tx) => {
                    setEditingTx(tx);
                    setTxModalOpen(true);
                  }}
                  onOpenImport={() => setImportModalOpen(true)}
                  onRefresh={loadAll}
                />
              )}

              {activeTab === 'comparison' && (
                <ComparisonPage
                  analytics={analytics}
                  benchmarkTicker={benchmarkTicker}
                  onChangeBenchmark={setBenchmarkTicker}
                />
              )}

              {activeTab === 'simulator' && <SimulatorPage analytics={analytics} />}

              {activeTab === 'tax' && (
                <TaxReportPage year={taxYear} onChangeYear={setTaxYear} report={taxReport} />
              )}

              {activeTab === 'settings' && (
                <SettingsPage
                  accounts={accounts}
                  syncSettings={syncSettings}
                  taxSettings={taxReport?.settings || null}
                  onRefresh={loadAll}
                />
              )}
            </>
          )}
        </div>
      </main>

      <TransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        accounts={accounts}
        assets={assets}
        editingTx={editingTx}
        onSaved={loadAll}
      />

      <TradeRepublicImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        accounts={accounts}
        assets={assets}
        onImported={loadAll}
      />
    </div>
  );
};

export default App;
