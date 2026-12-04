import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { PortfolioTimelinePoint } from '@shared/portfolio/performanceEngine';
import { formatDateFr, formatEur, formatPct } from '../utils/format';

interface PortfolioChartProps {
  timeline: PortfolioTimelinePoint[];
  benchmarkLabel?: string;
  showBenchmark?: boolean;
}

type RangeKey = '1M' | '3M' | 'YTD' | '1A' | 'ALL';
type ModeKey = 'value' | 'base100';

export const PortfolioChart: React.FC<PortfolioChartProps> = ({
  timeline,
  benchmarkLabel = 'S&P 500 (DCA équivalent)',
  showBenchmark = true
}) => {
  const [range, setRange] = useState<RangeKey>('ALL');
  const [mode, setMode] = useState<ModeKey>('value');

  const filtered = useMemo(() => {
    if (timeline.length === 0) return [];
    const lastDate = timeline[timeline.length - 1].date;
    const endMs = new Date(lastDate + 'T00:00:00Z').getTime();
    let cutoff = '0000-01-01';

    if (range === '1M') {
      cutoff = new Date(endMs - 30 * 86400000).toISOString().slice(0, 10);
    } else if (range === '3M') {
      cutoff = new Date(endMs - 90 * 86400000).toISOString().slice(0, 10);
    } else if (range === 'YTD') {
      cutoff = `${lastDate.slice(0, 4)}-01-01`;
    } else if (range === '1A') {
      cutoff = new Date(endMs - 365 * 86400000).toISOString().slice(0, 10);
    }

    const slice = timeline.filter((p) => p.date >= cutoff);
    if (slice.length === 0) return timeline;

    if (mode === 'base100') {
      const basePort = slice[0].portfolioTwrIndex || 100;
      const baseBench = slice[0].benchmarkTwrIndex || 100;
      return slice.map((p) => ({
        ...p,
        portPlot: Math.round(((p.portfolioTwrIndex / basePort) * 100 - 100) * 100) / 100,
        benchPlot:
          p.benchmarkTwrIndex != null
            ? Math.round(((p.benchmarkTwrIndex / baseBench) * 100 - 100) * 100) / 100
            : undefined
      }));
    }

    return slice.map((p) => ({
      ...p,
      portPlot: p.portfolioValueEur,
      investedPlot: p.investedCapitalEur,
      benchPlot: p.benchmarkDcaValueEur
    }));
  }, [timeline, range, mode]);

  if (timeline.length === 0) {
    return (
      <div className="h-72 flex items-center justify-center text-sm text-[var(--text-muted)]">
        Ajoutez votre première transaction pour visualiser la courbe historique.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-slate-500/10 p-1 rounded-xl">
          {(['1M', '3M', 'YTD', '1A', 'ALL'] as RangeKey[]).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                range === r
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {r === 'ALL' ? 'Depuis 1er achat' : r}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-slate-500/10 p-1 rounded-xl">
          <button
            onClick={() => setMode('value')}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
              mode === 'value'
                ? 'bg-slate-700 text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            Valeur (€)
          </button>
          <button
            onClick={() => setMode('base100')}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
              mode === 'base100'
                ? 'bg-slate-700 text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            Performance (%)
          </button>
        </div>
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={filtered} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="portGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#10b981" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="benchGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity={0.18} />
                <stop offset="100%" stopColor="#6366f1" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fill: '#94a3b8', fontSize: 11 }}
              tickFormatter={(d) => d.slice(0, 7)}
              minTickGap={45}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: '#94a3b8', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={65}
              tickFormatter={(v) =>
                mode === 'base100'
                  ? `${v > 0 ? '+' : ''}${v}%`
                  : `${Math.round(v / 1000)} k€`
              }
            />
            <Tooltip
              content={({ active, payload, label }) => {
                if (!active || !payload || payload.length === 0) return null;
                const row = payload[0].payload;
                return (
                  <div className="panel-card px-3.5 py-2.5 shadow-xl text-xs space-y-1.5 backdrop-blur-md">
                    <div className="font-semibold text-[var(--text-primary)]">
                      {formatDateFr(label)}
                    </div>
                    {mode === 'value' ? (
                      <>
                        <div className="flex items-center justify-between gap-6">
                          <span className="text-emerald-400">● Portefeuille titres</span>
                          <span className="font-semibold tabular-nums">
                            {formatEur(row.portfolioValueEur)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-6">
                          <span className="text-slate-400">● Capital investi net</span>
                          <span className="tabular-nums">{formatEur(row.investedCapitalEur)}</span>
                        </div>
                        {showBenchmark && row.benchmarkDcaValueEur != null && (
                          <div className="flex items-center justify-between gap-6">
                            <span className="text-indigo-400">● {benchmarkLabel}</span>
                            <span className="tabular-nums">
                              {formatEur(row.benchmarkDcaValueEur)}
                            </span>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-6">
                          <span className="text-emerald-400">● Portefeuille (TWR)</span>
                          <span className="font-semibold tabular-nums">
                            {formatPct(row.portPlot)}
                          </span>
                        </div>
                        {showBenchmark && row.benchPlot != null && (
                          <div className="flex items-center justify-between gap-6">
                            <span className="text-indigo-400">● {benchmarkLabel}</span>
                            <span className="tabular-nums">{formatPct(row.benchPlot)}</span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              }}
            />
            {mode === 'value' && (
              <Area
                type="monotone"
                dataKey="investedPlot"
                stroke="#64748b"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="none"
                dot={false}
              />
            )}
            {showBenchmark && (
              <Area
                type="monotone"
                dataKey="benchPlot"
                stroke="#6366f1"
                strokeWidth={1.75}
                fill="url(#benchGrad)"
                dot={false}
              />
            )}
            <Area
              type="monotone"
              dataKey="portPlot"
              stroke="#10b981"
              strokeWidth={2.25}
              fill="url(#portGrad)"
              dot={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
