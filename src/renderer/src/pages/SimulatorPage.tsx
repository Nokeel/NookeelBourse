import React, { useEffect, useState } from 'react';
import { Calculator, ArrowRight, ShieldCheck, Layers } from 'lucide-react';
import { PortfolioAnalytics } from '@shared/portfolio/performanceEngine';
import { SimulationResult } from '@shared/types';
import { formatEur, formatNumber } from '../utils/format';

interface SimulatorPageProps {
  analytics: PortfolioAnalytics;
}

export const SimulatorPage: React.FC<SimulatorPageProps> = ({ analytics }) => {
  const positions = analytics.positions;
  const [selectedAssetId, setSelectedAssetId] = useState(positions[0]?.asset.id || '');
  const selectedPos = positions.find((p) => p.asset.id === selectedAssetId) || positions[0];

  const [quantity, setQuantity] = useState(selectedPos ? selectedPos.quantity : 0);
  const [priceEur, setPriceEur] = useState(selectedPos ? selectedPos.current_price_eur : 0);
  const [simDate, setSimDate] = useState(new Date().toISOString().slice(0, 10));
  const [feeEur, setFeeEur] = useState(1);
  const [result, setResult] = useState<SimulationResult | null>(null);

  useEffect(() => {
    if (!selectedPos) return;
    setSelectedAssetId(selectedPos.asset.id);
    setQuantity(Math.round(selectedPos.quantity * 10000) / 10000);
    setPriceEur(selectedPos.current_price_eur);
  }, [selectedAssetId]);

  useEffect(() => {
    if (!selectedPos || quantity <= 0 || priceEur <= 0) {
      setResult(null);
      return;
    }
    let cancelled = false;
    void window.api
      .simulateSale({
        asset_id: selectedPos.asset.id,
        account_id: selectedPos.account_id,
        quantity,
        simulated_price_eur: priceEur,
        simulation_date: simDate,
        fee_eur: feeEur
      })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch(() => {
        if (!cancelled) setResult(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPos?.asset.id, selectedPos?.account_id, quantity, priceEur, simDate, feeEur]);

  if (positions.length === 0) {
    return (
      <div className="panel-card p-10 text-center text-sm text-[var(--text-muted)]">
        Ajoutez d’abord des positions dans votre portefeuille pour simuler une vente.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Simulateur de Vente « What-If » (Belgique)</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Simulez l’impact exact sur votre franchise annuelle de 10 000 €, la TOB, la taxe Reynders, les lots FIFO / photo 31/12/2025 et votre cash net en poche
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Panneau Paramètres */}
        <div className="panel-card p-6 lg:col-span-5 space-y-5">
          <div className="flex items-center gap-2 font-semibold text-base">
            <Calculator className="w-4 h-4 text-emerald-400" />
            Paramètres de la vente simulée
          </div>

          <div className="space-y-4 text-sm">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Position à vendre
              </label>
              <select
                value={selectedPos?.asset.id || ''}
                onChange={(e) => {
                  const pos = positions.find((p) => p.asset.id === e.target.value);
                  setSelectedAssetId(e.target.value);
                  if (pos) {
                    setQuantity(Math.round(pos.quantity * 10000) / 10000);
                    setPriceEur(pos.current_price_eur);
                  }
                }}
                className="w-full px-3 py-2.5 rounded-xl panel-subtle"
              >
                {positions.map((p) => (
                  <option key={p.asset.id} value={p.asset.id}>
                    {p.asset.name} ({formatNumber(p.quantity, 4)} détenus)
                  </option>
                ))}
              </select>
            </div>

            {selectedPos && (
              <>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[var(--text-muted)]">Quantité à vendre</span>
                    <span className="font-semibold tabular-nums">
                      {formatNumber(quantity, 4)} / {formatNumber(selectedPos.quantity, 4)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={selectedPos.quantity}
                    step={selectedPos.quantity / 100}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.round(Number(e.target.value) * 10000) / 10000)}
                    className="w-full accent-emerald-500"
                  />
                  <div className="flex gap-2 mt-2">
                    {[0.25, 0.5, 0.75, 1].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() =>
                          setQuantity(Math.round(selectedPos.quantity * pct * 10000) / 10000)
                        }
                        className="flex-1 py-1 rounded-lg panel-subtle hover:border-emerald-500/40 text-[11px] font-medium cursor-pointer"
                      >
                        {pct * 100}%
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[var(--text-muted)] mb-1">
                      Prix de vente cible (€)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={priceEur}
                      onChange={(e) => setPriceEur(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl panel-subtle tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--text-muted)] mb-1">
                      Date de vente simulée
                    </label>
                    <input
                      type="date"
                      value={simDate}
                      onChange={(e) => setSimDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl panel-subtle"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    Frais de courtage (€)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={feeEur}
                    onChange={(e) => setFeeEur(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl panel-subtle tabular-nums"
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Panneau Résultat */}
        <div className="panel-card p-6 lg:col-span-7 space-y-5">
          {result ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <div className="text-xs text-[var(--text-muted)] uppercase tracking-wider">
                    Net en poche estimé après taxes & frais
                  </div>
                  <div className="text-3xl font-bold text-emerald-400 tabular-nums mt-1">
                    {formatEur(result.net_cash_proceeds_eur)}
                  </div>
                </div>
                <div className="text-right text-xs space-y-1">
                  <div className="text-[var(--text-muted)]">
                    Produit brut : <strong className="tabular-nums text-[var(--text-primary)]">{formatEur(result.gross_proceeds_eur)}</strong>
                  </div>
                  <div className="text-rose-400 tabular-nums">
                    Taxes + frais totaux : -{formatEur(result.total_taxes_and_fees_eur)}
                  </div>
                </div>
              </div>

              {/* Détail des taxes */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="panel-subtle rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">Plus-value fiscale</div>
                  <div
                    className={`text-base font-bold tabular-nums mt-1 ${
                      result.gross_capital_gain_eur >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {formatEur(result.gross_capital_gain_eur)}
                  </div>
                </div>
                <div className="panel-subtle rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">TOB ({(result.tob_rate * 100).toFixed(2)}%)</div>
                  <div className="text-base font-bold tabular-nums mt-1">
                    {formatEur(result.tob_eur)}
                  </div>
                </div>
                <div className="panel-subtle rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">Taxe Reynders (30%)</div>
                  <div className="text-base font-bold tabular-nums mt-1">
                    {formatEur(result.reynders_tax_eur)}
                  </div>
                </div>
                <div className="panel-subtle rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">Surcoût CGT (10%)</div>
                  <div className="text-base font-bold tabular-nums mt-1 text-amber-400">
                    {formatEur(result.incremental_cgt_tax_eur)}
                  </div>
                </div>
              </div>

              {/* Impact franchise 10 000 € */}
              <div className="panel-subtle rounded-xl p-4 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Impact sur votre franchise annuelle (10 000 €)
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span>
                    Franchise restante avant vente :{' '}
                    <strong className="tabular-nums">{formatEur(result.exemption_before_sale_eur)}</strong>
                  </span>
                  <ArrowRight className="w-4 h-4 text-[var(--text-muted)]" />
                  <span>
                    Franchise restante après vente :{' '}
                    <strong className="tabular-nums text-emerald-400">
                      {formatEur(result.exemption_after_sale_eur)}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Lots FIFO utilisés */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)] uppercase">
                  <Layers className="w-3.5 h-3.5" />
                  Décomposition des lots FIFO / Photo 31/12/2025
                </div>
                <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden text-xs">
                  <table className="w-full">
                    <thead className="bg-slate-500/10 text-[var(--text-muted)]">
                      <tr>
                        <th className="p-2.5 text-left">Origine du lot</th>
                        <th className="p-2.5 text-right">Quantité</th>
                        <th className="p-2.5 text-right">Base unitaire (€)</th>
                        <th className="p-2.5 text-right">Base totale (€)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.lots_used.map((lot, idx) => (
                        <tr key={idx} className="border-t border-[var(--border-subtle)]">
                          <td className="p-2.5">
                            {lot.source === 'PRE_2026_POOL' ? (
                              <span className="text-emerald-400 font-medium">
                                Stock pré-2026 {lot.photo_2025_used ? '(Photo 31/12/2025)' : '(PMP historique)'}
                              </span>
                            ) : (
                              <span>Lot FIFO du {lot.acquisition_date}</span>
                            )}
                          </td>
                          <td className="p-2.5 text-right tabular-nums">
                            {formatNumber(lot.quantity_used, 4)}
                          </td>
                          <td className="p-2.5 text-right tabular-nums">
                            {formatEur(lot.unit_basis_eur)}
                          </td>
                          <td className="p-2.5 text-right tabular-nums font-medium">
                            {formatEur(lot.cost_basis_eur)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-sm text-[var(--text-muted)]">
              Ajustez la quantité ou le prix pour afficher la simulation fiscale.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
