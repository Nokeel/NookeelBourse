import React, { useState } from 'react';
import { Globe, Layers, Briefcase, ExternalLink, RefreshCw } from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { PortfolioAnalytics } from '@shared/portfolio/performanceEngine';
import { Asset, AssetExposure, PricePoint, Transaction } from '@shared/types';
import { AssetDetailModal } from '../components/AssetDetailModal';
import { formatEur, formatNumber, formatPct } from '../utils/format';

interface PortfolioPageProps {
  analytics: PortfolioAnalytics;
  priceHistory: PricePoint[];
  transactions: Transaction[];
  exposures: AssetExposure[];
  onRefresh: () => Promise<void>;
}

const PALETTE = [
  '#10b981',
  '#6366f1',
  '#06b6d4',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#14b8a6',
  '#f97316',
  '#64748b'
];

export const PortfolioPage: React.FC<PortfolioPageProps> = ({
  analytics,
  priceHistory,
  transactions,
  exposures,
  onRefresh
}) => {
  const [subTab, setSubTab] = useState<'positions' | 'exposures'>('positions');
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [fetchingProfileId, setFetchingProfileId] = useState<string | null>(null);

  const handleRefreshProfile = async (e: React.MouseEvent, assetId: string) => {
    e.stopPropagation();
    setFetchingProfileId(assetId);
    try {
      await window.api.fetchAssetProfile(assetId);
      await onRefresh();
    } finally {
      setFetchingProfileId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Portefeuille & Exposition</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Cliquez sur une ligne pour voir son graphique historique et éditer sa répartition pays/secteur
          </p>
        </div>

        <div className="flex items-center gap-1 bg-slate-500/10 p-1 rounded-xl">
          <button
            onClick={() => setSubTab('positions')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
              subTab === 'positions'
                ? 'bg-emerald-500 text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            Positions ({analytics.positions.length})
          </button>
          <button
            onClick={() => setSubTab('exposures')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
              subTab === 'exposures'
                ? 'bg-emerald-500 text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            Pays & Secteurs
          </button>
        </div>
      </div>

      {subTab === 'positions' ? (
        <div className="panel-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-500/10 text-[var(--text-muted)] uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4 text-left">Actif</th>
                  <th className="py-3 px-3 text-left">Classe / TOB</th>
                  <th className="py-3 px-3 text-right">Quantité</th>
                  <th className="py-3 px-3 text-right">PRU (€)</th>
                  <th className="py-3 px-3 text-right">Photo 31/12/25</th>
                  <th className="py-3 px-3 text-right">Cours actuel</th>
                  <th className="py-3 px-3 text-right">Valorisation</th>
                  <th className="py-3 px-4 text-right">+/- Value latente</th>
                  <th className="py-3 px-3 text-right">Profil</th>
                </tr>
              </thead>
              <tbody>
                {analytics.positions.map((pos) => {
                  const isPos = pos.unrealized_pnl_eur >= 0;
                  return (
                    <tr
                      key={`${pos.account_id}-${pos.asset.id}`}
                      onClick={() => setSelectedAsset(pos.asset)}
                      className="border-t border-[var(--border-subtle)] hover:bg-emerald-500/5 transition cursor-pointer"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-sm flex items-center gap-2">
                          {pos.asset.name}
                          <ExternalLink className="w-3 h-3 text-[var(--text-muted)]" />
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] font-mono">
                          {pos.asset.yahoo_ticker} {pos.asset.isin ? `• ${pos.asset.isin}` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <span className="px-2 py-0.5 rounded-md panel-subtle font-medium uppercase text-[10px]">
                          {pos.asset.asset_class}
                        </span>
                        <div className="text-[11px] text-[var(--text-muted)] mt-1">
                          TOB {(pos.applicable_tob_rate * 100).toFixed(2)}%
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums font-medium">
                        {formatNumber(pos.quantity, 4)}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums">
                        {formatEur(pos.avg_cost_eur)}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums text-[var(--text-muted)]">
                        {pos.asset.price_2025_12_31_eur
                          ? formatEur(pos.asset.price_2025_12_31_eur)
                          : '—'}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums">
                        <div>{formatEur(pos.current_price_eur)}</div>
                        <div
                          className={`text-[10px] ${
                            pos.daily_change_pct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatPct(pos.daily_change_pct)}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums font-semibold text-sm">
                        {formatEur(pos.market_value_eur)}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right tabular-nums font-semibold ${
                          isPos ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        <div>{formatEur(pos.unrealized_pnl_eur)}</div>
                        <div className="text-[11px]">{formatPct(pos.unrealized_pnl_pct)}</div>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <button
                          onClick={(e) => handleRefreshProfile(e, pos.asset.id)}
                          title="Mettre à jour Pays/Secteur depuis Yahoo Finance"
                          className="p-1.5 rounded-lg panel-subtle hover:text-emerald-400"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${
                              fetchingProfileId === pos.asset.id ? 'animate-spin' : ''
                            }`}
                          />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {analytics.positions.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-[var(--text-muted)]">
                      Aucune position en portefeuille pour le moment.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Répartition Géographique */}
          <div className="panel-card p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Globe className="w-5 h-5 text-emerald-400" />
              <div>
                <h2 className="font-semibold text-base">Répartition par Pays</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Agrégation pondérée actions + ETF + obligations + épargne
                </p>
              </div>
            </div>

            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.exposureByCountry}
                    dataKey="valueEur"
                    nameKey="label"
                    innerRadius={52}
                    outerRadius={88}
                    paddingAngle={2}
                    isAnimationActive={false}
                  >
                    {analytics.exposureByCountry.map((_c, idx) => (
                      <Cell key={idx} fill={PALETTE[idx % PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(v: number) => formatEur(v)}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid rgba(148,163,184,0.2)',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                      color: '#f1f5f9'
                    }}
                    itemStyle={{ color: '#f1f5f9' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2.5 text-xs">
              {analytics.exposureByCountry.map((item, idx) => (
                <div key={item.label} className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                    />
                    {item.label}
                  </span>
                  <span className="tabular-nums font-medium">
                    {formatEur(item.valueEur)}{' '}
                    <span className="text-[var(--text-muted)]">({item.weightPct.toFixed(1)} %)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Répartition Sectorielle */}
          <div className="panel-card p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-indigo-400" />
              <div>
                <h2 className="font-semibold text-base">Répartition par Secteur</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Exposition sectorielle réelle par transparence (look-through)
                </p>
              </div>
            </div>

            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.exposureBySector.slice(0, 8)}
                  layout="vertical"
                  margin={{ top: 0, right: 16, left: 20, bottom: 0 }}
                >
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={140}
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    formatter={(v: number) => [`${v.toFixed(1)} %`, 'Exposition']}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid rgba(148,163,184,0.2)',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                      color: '#f1f5f9'
                    }}
                    itemStyle={{ color: '#f1f5f9' }}
                  />
                  <Bar dataKey="weightPct" radius={[0, 6, 6, 0]} isAnimationActive={false}>
                    {analytics.exposureBySector.slice(0, 8).map((_s, idx) => (
                      <Cell key={idx} fill={PALETTE[idx % PALETTE.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2 text-xs max-h-48 overflow-y-auto pr-1">
              {analytics.exposureBySector.map((item, idx) => (
                <div key={item.label} className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                    />
                    {item.label}
                  </span>
                  <span className="tabular-nums font-medium">
                    {formatEur(item.valueEur)}{' '}
                    <span className="text-[var(--text-muted)]">({item.weightPct.toFixed(1)} %)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <AssetDetailModal
        open={Boolean(selectedAsset)}
        onClose={() => setSelectedAsset(null)}
        asset={selectedAsset}
        priceHistory={priceHistory}
        transactions={transactions}
        exposures={exposures}
        onSaved={onRefresh}
      />
    </div>
  );
};
