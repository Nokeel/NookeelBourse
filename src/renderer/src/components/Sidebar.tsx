import React from 'react';
import {
  LayoutDashboard,
  Briefcase,
  ArrowLeftRight,
  LineChart,
  Calculator,
  FileSpreadsheet,
  Settings,
  RefreshCw,
  Sun,
  Moon,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { SyncSettings } from '@shared/types';

export type NavTab =
  | 'dashboard'
  | 'portfolio'
  | 'transactions'
  | 'comparison'
  | 'simulator'
  | 'tax'
  | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  syncSettings: SyncSettings | null;
  onSyncNow: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<any>; badge?: string }[] = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'portfolio', label: 'Portefeuille & Pays', icon: Briefcase },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'comparison', label: 'Comparateur S&P 500', icon: LineChart },
  { id: 'simulator', label: 'Simulateur Vente', icon: Calculator, badge: 'What-If' },
  { id: 'tax', label: 'Fiscalité Belge', icon: FileSpreadsheet, badge: '2026' },
  { id: 'settings', label: 'Comptes & Synchro', icon: Settings }
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  syncSettings,
  onSyncNow,
  isDark,
  onToggleTheme
}) => {
  const isSyncing = syncSettings?.last_sync_status === 'syncing';
  const freqLabel =
    syncSettings?.frequency === 'daily'
      ? `1×/j (${syncSettings.daily_time})`
      : syncSettings?.frequency === 'manual'
        ? 'Manuel'
        : `/${syncSettings?.frequency || '15m'}`;

  return (
    <aside className="w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-panel)] flex flex-col justify-between select-none">
      <div>
        {/* macOS traffic light drag space */}
        <div className="h-10 drag-region flex items-center justify-end px-4 pt-2">
          <button
            onClick={onToggleTheme}
            className="no-drag p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-slate-500/10 transition"
            title={isDark ? 'Passer au thème clair' : 'Passer au thème sombre'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="px-5 pb-6 pt-1 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 text-white font-bold text-lg">
            B
          </div>
          <div>
            <div className="font-semibold text-base tracking-tight">BelgeFolio</div>
            <div className="text-[11px] text-[var(--text-muted)]">Patrimoine & Fiscalité BE</div>
          </div>
        </div>

        <nav className="px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-400 shadow-sm ring-1 ring-emerald-500/30'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.badge && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold ${
                      active
                        ? 'bg-emerald-500/25 text-emerald-300'
                        : 'bg-slate-500/15 text-[var(--text-muted)]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-[var(--border-subtle)] space-y-3">
        <div className="panel-subtle rounded-xl p-3 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-medium text-[var(--text-muted)]">Yahoo Finance</span>
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-semibold">
              {freqLabel} • {syncSettings?.granularity || '1d'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            {syncSettings?.last_sync_status === 'error' ? (
              <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            )}
            <span className="truncate">
              {isSyncing
                ? 'Synchronisation en cours…'
                : syncSettings?.last_sync_at
                  ? `MAJ ${new Date(syncSettings.last_sync_at).toLocaleTimeString('fr-BE', {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}`
                  : 'Cache local actif'}
            </span>
          </div>
          <button
            onClick={onSyncNow}
            disabled={isSyncing}
            className="w-full flex items-center justify-center gap-2 py-1.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-medium transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Mise à jour…' : 'Actualiser les cours'}
          </button>
        </div>
      </div>
    </aside>
  );
};
