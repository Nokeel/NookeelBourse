import React from 'react';
import { LineChart as LineChartIcon, Trophy, TrendingUp } from 'lucide-react';
import { PortfolioAnalytics } from '@shared/portfolio/performanceEngine';
import { PortfolioChart } from '../components/PortfolioChart';
import { formatEur, formatPct } from '../utils/format';

interface ComparisonPageProps {
  analytics: PortfolioAnalytics;
  benchmarkTicker: string;
  onChangeBenchmark: (ticker: string) => void;
}

const BENCHMARKS = [
  { ticker: '^GSPC', label: 'S&P 500 (USD converti en EUR)', desc: 'Indice phare américain 500 grandes capitalisations' },
  { ticker: 'IWDA.AS', label: 'MSCI World (IWDA.AS)', desc: 'ETF actions pays développés capitalisant EUR' }
];

export const ComparisonPage: React.FC<ComparisonPageProps> = ({
  analytics,
  benchmarkTicker,
  onChangeBenchmark
}) => {
  const currentBench = BENCHMARKS.find((b) => b.ticker === benchmarkTicker) || BENCHMARKS[0];
  const lastPt = analytics.timeline[analytics.timeline.length - 1];
  const benchDcaVal = lastPt?.benchmarkDcaValueEur ?? 0;
  const benchTwr = lastPt?.benchmarkTwrIndex != null ? lastPt.benchmarkTwrIndex - 100 : 0;
  const alphaTwr = analytics.twrPct - benchTwr;
  const diffEur = analytics.securitiesValueEur - benchDcaVal;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Comparateur vs ETF & Indices</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Comparez votre portefeuille à un investissement identique (mêmes dates, mêmes montants) sur le S&P 500 ou le MSCI World
          </p>
        </div>

        <div className="flex items-center gap-2">
          {BENCHMARKS.map((b) => (
            <button
              key={b.ticker}
              onClick={() => onChangeBenchmark(b.ticker)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                benchmarkTicker === b.ticker
                  ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20'
                  : 'panel-card text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="panel-card p-5 space-y-1.5">
          <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
            <span>Votre Portefeuille (Titres)</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold tabular-nums">
            {formatEur(analytics.securitiesValueEur)}
          </div>
          <div className="text-xs text-emerald-400 font-medium tabular-nums">
            TWR : {formatPct(analytics.twrPct)} • TRI (MWR) : {formatPct(analytics.mwrAnnualizedPct)} /an
          </div>
        </div>

        <div className="panel-card p-5 space-y-1.5">
          <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
            <span>Miroir DCA {currentBench.label}</span>
            <LineChartIcon className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold tabular-nums">{formatEur(benchDcaVal)}</div>
          <div className="text-xs text-indigo-400 font-medium tabular-nums">
            TWR indice : {formatPct(benchTwr)}
          </div>
        </div>

        <div className="panel-card p-5 space-y-1.5">
          <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
            <span>Surperformance (Alpha)</span>
            <Trophy className="w-4 h-4 text-amber-400" />
          </div>
          <div
            className={`text-2xl font-bold tabular-nums ${
              diffEur >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {diffEur >= 0 ? '+' : ''}
            {formatEur(diffEur)}
          </div>
          <div className="text-xs text-[var(--text-muted)] tabular-nums">
            Écart TWR :{' '}
            <strong className={alphaTwr >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {formatPct(alphaTwr)}
            </strong>
          </div>
        </div>
      </div>

      <div className="panel-card p-6 space-y-3">
        <div className="text-xs text-[var(--text-muted)]">
          Indice sélectionné : <strong className="text-[var(--text-primary)]">{currentBench.label}</strong> — {currentBench.desc}
        </div>
        <PortfolioChart
          timeline={analytics.timeline}
          benchmarkLabel={`DCA ${currentBench.label}`}
          showBenchmark={true}
        />
      </div>
    </div>
  );
};
