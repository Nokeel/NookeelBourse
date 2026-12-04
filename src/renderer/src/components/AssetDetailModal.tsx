import React, { useEffect, useRef, useState } from 'react';
import { ColorType, createChart, SeriesMarker, Time } from 'lightweight-charts';
import { X, Plus, Trash2, Save } from 'lucide-react';
import { Asset, AssetExposure, PricePoint, Transaction } from '@shared/types';
import { formatEur } from '../utils/format';

interface AssetDetailModalProps {
  open: boolean;
  onClose: () => void;
  asset: Asset | null;
  priceHistory: PricePoint[];
  transactions: Transaction[];
  exposures: AssetExposure[];
  onSaved: () => Promise<void>;
}

export const AssetDetailModal: React.FC<AssetDetailModalProps> = ({
  open,
  onClose,
  asset,
  priceHistory,
  transactions,
  exposures,
  onSaved
}) => {
  const chartRef = useRef<HTMLDivElement | null>(null);
  const [photo2025, setPhoto2025] = useState('');
  const [fsmaBe, setFsmaBe] = useState(false);
  const [bondRatio, setBondRatio] = useState('0');
  const [countries, setCountries] = useState<{ label: string; weight_pct: number }[]>([]);
  const [sectors, setSectors] = useState<{ label: string; weight_pct: number }[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !asset) return;
    setPhoto2025(asset.price_2025_12_31_eur != null ? String(asset.price_2025_12_31_eur) : '');
    setFsmaBe(asset.is_fsma_registered_be);
    setBondRatio(String(asset.bond_ratio_pct || 0));

    const assetExp = exposures.filter((e) => e.asset_id === asset.id);
    const c = assetExp
      .filter((e) => e.dimension === 'country')
      .map((e) => ({ label: e.label, weight_pct: e.weight_pct }));
    const s = assetExp
      .filter((e) => e.dimension === 'sector')
      .map((e) => ({ label: e.label, weight_pct: e.weight_pct }));

    setCountries(c.length > 0 ? c : [{ label: asset.country || 'États-Unis', weight_pct: 100 }]);
    setSectors(s.length > 0 ? s : [{ label: asset.sector || 'Technologie', weight_pct: 100 }]);
  }, [open, asset, exposures]);

  useEffect(() => {
    if (!open || !asset || !chartRef.current) return;

    const seriesPoints = priceHistory
      .filter((p) => p.ticker === asset.yahoo_ticker)
      .sort((a, b) => a.date.localeCompare(b.date));

    if (seriesPoints.length === 0) return;

    const chart = createChart(chartRef.current, {
      height: 260,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#94a3b8'
      },
      grid: {
        vertLines: { color: 'rgba(148,163,184,0.08)' },
        horzLines: { color: 'rgba(148,163,184,0.08)' }
      },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false }
    });

    const areaSeries = chart.addAreaSeries({
      lineColor: '#10b981',
      topColor: 'rgba(16, 185, 129, 0.35)',
      bottomColor: 'rgba(16, 185, 129, 0.02)',
      lineWidth: 2
    });

    areaSeries.setData(
      seriesPoints.map((p) => ({
        time: p.date as Time,
        value: p.close
      }))
    );

    // Marqueurs Achats & Ventes sur la courbe
    const assetTxs = transactions
      .filter((t) => t.asset_id === asset.id && (t.type === 'BUY' || t.type === 'SELL'))
      .sort((a, b) => a.date.localeCompare(b.date));

    const markers: SeriesMarker<Time>[] = assetTxs.map((tx) => ({
      time: tx.date as Time,
      position: tx.type === 'BUY' ? 'belowBar' : 'aboveBar',
      color: tx.type === 'BUY' ? '#10b981' : '#f43f5e',
      shape: tx.type === 'BUY' ? 'arrowUp' : 'arrowDown',
      text: `${tx.type === 'BUY' ? 'A' : 'V'} ${tx.quantity}`
    }));

    if (markers.length > 0) {
      areaSeries.setMarkers(markers);
    }

    chart.timeScale().fitContent();

    const onResize = () => {
      if (chartRef.current) {
        chart.applyOptions({ width: chartRef.current.clientWidth });
      }
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      chart.remove();
    };
  }, [open, asset, priceHistory, transactions]);

  if (!open || !asset) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      await window.api.upsertAsset({
        ...asset,
        price_2025_12_31_eur: photo2025 ? Number(photo2025) : null,
        is_fsma_registered_be: fsmaBe,
        bond_ratio_pct: Number(bondRatio) || 0
      });
      const combined = [
        ...countries
          .filter((c) => c.label.trim() && c.weight_pct > 0)
          .map((c) => ({
            dimension: 'country' as const,
            label: c.label.trim(),
            weight_pct: Number(c.weight_pct),
            source: 'manual' as const
          })),
        ...sectors
          .filter((s) => s.label.trim() && s.weight_pct > 0)
          .map((s) => ({
            dimension: 'sector' as const,
            label: s.label.trim(),
            weight_pct: Number(s.weight_pct),
            source: 'manual' as const
          }))
      ];
      await window.api.saveAssetExposures(asset.id, 'all', combined);
      await onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="panel-card w-full max-w-4xl max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-semibold">{asset.name}</h2>
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 text-xs font-mono">
                {asset.yahoo_ticker}
              </span>
              {asset.isin && (
                <span className="px-2 py-0.5 rounded-md panel-subtle text-xs text-[var(--text-muted)] font-mono">
                  {asset.isin}
                </span>
              )}
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-1">
              Cours actuel :{' '}
              <strong className="text-[var(--text-primary)]">
                {asset.current_price_eur ? formatEur(asset.current_price_eur) : '—'}
              </strong>{' '}
              • Marqueurs verts = Achats, rouges = Ventes
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-500/15">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="panel-subtle rounded-xl p-3">
          <div ref={chartRef} className="w-full h-[260px]" />
        </div>

        {/* Paramètres fiscaux belges de l'actif */}
        <div className="panel-subtle rounded-xl p-4 space-y-3 text-xs">
          <div className="font-semibold text-sm">Paramètres fiscaux belges (TOB / 2026 / Reynders)</div>
          <div className="grid grid-cols-3 gap-4 items-center">
            <div>
              <label className="block text-[var(--text-muted)] mb-1">
                Photo fiscale 31/12/2025 (€)
              </label>
              <input
                type="number"
                step="any"
                value={photo2025}
                onChange={(e) => setPhoto2025(e.target.value)}
                placeholder="Cours clôture 31/12/2025"
                className="w-full px-3 py-1.5 rounded-lg bg-black/20 border border-[var(--border-subtle)] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[var(--text-muted)] mb-1">
                Ratio obligataire % (Reynders &gt;10%)
              </label>
              <input
                type="number"
                step="1"
                value={bondRatio}
                onChange={(e) => setBondRatio(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-black/20 border border-[var(--border-subtle)] tabular-nums"
              />
            </div>
            <label className="flex items-center gap-2 pt-4">
              <input
                type="checkbox"
                checked={fsmaBe}
                onChange={(e) => setFsmaBe(e.target.checked)}
              />
              <span>ETF cap. enregistré FSMA BE (TOB 1,32 %)</span>
            </label>
          </div>
        </div>

        {/* Éditeur Pondérations Pays & Secteurs */}
        <div className="grid grid-cols-2 gap-4 text-xs">
          <div className="panel-subtle rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">Répartition Pays (%)</span>
              <button
                type="button"
                onClick={() => setCountries([...countries, { label: '', weight_pct: 0 }])}
                className="text-emerald-400 flex items-center gap-1 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter
              </button>
            </div>
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {countries.map((c, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    value={c.label}
                    onChange={(e) => {
                      const next = [...countries];
                      next[idx].label = e.target.value;
                      setCountries(next);
                    }}
                    placeholder="Pays"
                    className="flex-1 px-2.5 py-1 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={c.weight_pct}
                    onChange={(e) => {
                      const next = [...countries];
                      next[idx].weight_pct = Number(e.target.value);
                      setCountries(next);
                    }}
                    className="w-20 px-2 py-1 rounded-lg bg-black/20 border border-[var(--border-subtle)] tabular-nums text-right"
                  />
                  <button
                    type="button"
                    onClick={() => setCountries(countries.filter((_, i) => i !== idx))}
                    className="text-rose-400 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="panel-subtle rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">Répartition Secteurs (%)</span>
              <button
                type="button"
                onClick={() => setSectors([...sectors, { label: '', weight_pct: 0 }])}
                className="text-emerald-400 flex items-center gap-1 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter
              </button>
            </div>
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {sectors.map((s, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    value={s.label}
                    onChange={(e) => {
                      const next = [...sectors];
                      next[idx].label = e.target.value;
                      setSectors(next);
                    }}
                    placeholder="Secteur"
                    className="flex-1 px-2.5 py-1 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={s.weight_pct}
                    onChange={(e) => {
                      const next = [...sectors];
                      next[idx].weight_pct = Number(e.target.value);
                      setSectors(next);
                    }}
                    className="w-20 px-2 py-1 rounded-lg bg-black/20 border border-[var(--border-subtle)] tabular-nums text-right"
                  />
                  <button
                    type="button"
                    onClick={() => setSectors(sectors.filter((_, i) => i !== idx))}
                    className="text-rose-400 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-xl panel-subtle text-xs">
            Fermer
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center gap-2"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Enregistrement…' : 'Enregistrer les modifications'}
          </button>
        </div>
      </div>
    </div>
  );
};
