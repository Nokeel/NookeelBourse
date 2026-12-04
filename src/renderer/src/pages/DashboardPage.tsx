import React from 'react';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  ShieldCheck,
  Globe,
  Layers,
  Plus,
  Calculator
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { PortfolioAnalytics } from '@shared/portfolio/performanceEngine';
import { BelgianTaxReport } from '@shared/types';
import { PortfolioChart } from '../components/PortfolioChart';
import { formatEur, formatPct } from '../utils/format';
import { NavTab } from '../components/Sidebar';

interface DashboardPageProps {
  analytics: PortfolioAnalytics;
  taxReport: BelgianTaxReport | null;
  onNavigate: (tab: NavTab) => void;
  onNewTransaction: () => void;
}

const COLORS = ['#10b981', '#6366f1', '#f59e0b', '#06b6d4', '#ec4899', '#8b5cf6'];

export const DashboardPage: React.FC<DashboardPageProps> = ({
  analytics,
  taxReport,
  onNavigate,
  onNewTransaction
}) => {
  const isPositive = analytics.unrealizedPnlEur >= 0;
  const isDailyPos = analytics.dailyChangeEur >= 0;

  const cgtUsedPct =
    taxReport && taxReport.cgt.total_exemption_available_eur > 0
      ? Math.min(
          100,
          (taxReport.cgt.exemption_used_eur / taxReport.cgt.total_exemption_available_eur) * 100
        )
      : 0;

  const divUsedPct =
    taxReport && taxReport.dividends.exemption_limit_eur > 0
      ? Math.min(
          100,
          (taxReport.dividends.individual_stocks_gross_eur /
            taxReport.dividends.exemption_limit_eur) *
            100
        )
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Vue d’ensemble du patrimoine</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Suivi depuis votre premier achat • Fiscalité belge 2026 intégrée
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => onNavigate('simulator')}
            className="px-4 py-2 rounded-xl panel-card hover:border-emerald-500/40 text-xs font-semibold flex items-center gap-2 transition cursor-pointer"
          >
            <Calculator className="w-4 h-4 text-emerald-400" />
            Simuler une vente
          </button>
          <button
            onClick={onNewTransaction}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-emerald-500/20 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Ajouter une opération
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="panel-card p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Patrimoine total</span>
            <Wallet className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold tabular-nums">{formatEur(analytics.totalValueEur)}</div>
          <div className="text-xs flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 font-medium tabular-nums ${
                isDailyPos ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {isDailyPos ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              {formatEur(analytics.dailyChangeEur)} ({formatPct(analytics.dailyChangePct)})
            </span>
            <span className="text-[var(--text-muted)]">aujourd’hui</span>
          </div>
        </div>

        <div className="panel-card p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Plus-value latente titres</span>
            <TrendingUp className="w-4 h-4 text-indigo-400" />
          </div>
          <div
            className={`text-2xl font-bold tabular-nums ${
              isPositive ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatEur(analytics.unrealizedPnlEur)}
          </div>
          <div className="text-xs text-[var(--text-muted)] tabular-nums">
            {formatPct(analytics.unrealizedPnlPct)} • TWR global :{' '}
            <strong className="text-[var(--text-primary)]">{formatPct(analytics.twrPct)}</strong>
          </div>
        </div>

        <div className="panel-card p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Épargne & Liquidités</span>
            <Layers className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold tabular-nums">
            {formatEur(analytics.savingsAndCashValueEur)}
          </div>
          <div className="text-xs text-[var(--text-muted)] tabular-nums">
            Revenus perçus : {formatEur(analytics.realizedDividendsAndInterestEur)}
          </div>
        </div>

        <div className="panel-card p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Statut fiscal {taxReport?.year || 2026}</span>
            <ShieldCheck className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold tabular-nums">
            {taxReport ? formatEur(taxReport.cgt.exemption_remaining_eur, 0) : '10 000 €'}
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            Franchise plus-values restante • TOB manuelle :{' '}
            <strong className="text-amber-400 tabular-nums">
              {taxReport ? formatEur(taxReport.tob.total_manual_tob_eur) : '0,00 €'}
            </strong>
          </div>
        </div>
      </div>

      {/* Main Chart + Allocation Donut */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="panel-card p-5 xl:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-base">Évolution vs Capital investi & S&P 500</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Courbe recalculée depuis votre premier achat (comparaison DCA équivalente incluse)
              </p>
            </div>
          </div>
          <PortfolioChart timeline={analytics.timeline} />
        </div>

        <div className="panel-card p-5 flex flex-col justify-between space-y-4">
          <div>
            <h2 className="font-semibold text-base">Répartition par classe</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Actions, ETF, obligations, livrets et liquidités
            </p>
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.allocationByClass}
                  dataKey="valueEur"
                  nameKey="label"
                  innerRadius={48}
                  outerRadius={72}
                  paddingAngle={3}
                  isAnimationActive={false}
                >
                  {analytics.allocationByClass.map((_entry, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v: number) => formatEur(v)}
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid rgba(148,163,184,0.2)',
                    borderRadius: '0.75rem',
                    fontSize: '12px'
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2 text-xs">
            {analytics.allocationByClass.map((item, idx) => (
              <div key={item.label} className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                  />
                  {item.label}
                </span>
                <span className="tabular-nums font-medium">
                  {formatEur(item.valueEur)}{' '}
                  <span className="text-[var(--text-muted)]">({item.weightPct.toFixed(1)}%)</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Country, Sector & Tax Gauges */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="panel-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-400" />
              <h2 className="font-semibold text-sm">Top Pays (Look-Through)</h2>
            </div>
            <button
              onClick={() => onNavigate('portfolio')}
              className="text-xs text-emerald-400 hover:underline cursor-pointer"
            >
              Voir tout
            </button>
          </div>
          <div className="space-y-2.5 text-xs">
            {analytics.exposureByCountry.slice(0, 5).map((c) => (
              <div key={c.label} className="space-y-1">
                <div className="flex justify-between">
                  <span>{c.label}</span>
                  <span className="tabular-nums font-medium">{c.weightPct.toFixed(1)} %</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-500/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${Math.min(100, c.weightPct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-400" />
              <h2 className="font-semibold text-sm">Top Secteurs (Look-Through)</h2>
            </div>
            <button
              onClick={() => onNavigate('portfolio')}
              className="text-xs text-indigo-400 hover:underline cursor-pointer"
            >
              Voir tout
            </button>
          </div>
          <div className="space-y-2.5 text-xs">
            {analytics.exposureBySector.slice(0, 5).map((s) => (
              <div key={s.label} className="space-y-1">
                <div className="flex justify-between">
                  <span>{s.label}</span>
                  <span className="tabular-nums font-medium">{s.weightPct.toFixed(1)} %</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-500/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-500"
                    style={{ width: `${Math.min(100, s.weightPct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm">Jauges Fiscales Belges ({taxReport?.year || 2026})</h2>
            <button
              onClick={() => onNavigate('tax')}
              className="text-xs text-emerald-400 hover:underline cursor-pointer"
            >
              Rapport fiscal →
            </button>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Franchise plus-values 10 %</span>
              <span className="tabular-nums font-medium">
                {taxReport
                  ? `${formatEur(taxReport.cgt.exemption_used_eur, 0)} / ${formatEur(taxReport.cgt.total_exemption_available_eur, 0)}`
                  : '—'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-500/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${cgtUsedPct}%` }}
              />
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Exonération dividendes actions (1437)</span>
              <span className="tabular-nums font-medium">
                {taxReport
                  ? `${formatEur(taxReport.dividends.individual_stocks_gross_eur, 0)} / ${formatEur(taxReport.dividends.exemption_limit_eur, 0)}`
                  : '—'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-500/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-amber-500 transition-all"
                style={{ width: `${divUsedPct}%` }}
              />
            </div>
          </div>

          {taxReport?.foreign_accounts.requires_bnb_and_cadre_xiii && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-300">
              Rappel : compte étranger actif sur l’exercice ({taxReport.foreign_accounts.accounts_concerned.length}) — déclaration BNB PCC / Cadre XIII requise.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
