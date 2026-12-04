import React, { useState } from 'react';
import { Upload, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Account, Asset, Transaction } from '@shared/types';
import { formatDateFr, formatEur } from '../utils/format';

interface TradeRepublicImportModalProps {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  assets: Asset[];
  onImported: () => Promise<void>;
}

export const TradeRepublicImportModal: React.FC<TradeRepublicImportModalProps> = ({
  open,
  onClose,
  accounts,
  assets,
  onImported
}) => {
  const trAccounts = accounts.filter((a) => !a.is_regulated_savings);
  const [accountId, setAccountId] = useState(trAccounts[0]?.id || accounts[0]?.id || '');
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handlePickFile = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await window.api.pickAndParseTradeRepublic(accountId);
      if (res.canceled) return;
      setFileName(res.fileName || '');
      setRows(res.rows || []);
      const validSet = new Set<number>();
      (res.rows || []).forEach((r: any, idx: number) => {
        if (!r.is_duplicate) validSet.add(idx);
      });
      setSelectedIdx(validSet);
    } catch (e: any) {
      setError(e?.message || 'Impossible de lire ce relevé Trade Republic');
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async () => {
    setLoading(true);
    try {
      const toInsert: Transaction[] = [];
      for (const idx of selectedIdx) {
        const r = rows[idx];
        if (!r) continue;
        let assetId = r.matched_asset_id;
        // Si un ISIN est présent mais aucun actif local ne correspond, on crée un actif minimal
        if (!assetId && r.isin && (r.type === 'BUY' || r.type === 'SELL' || r.type === 'DIVIDEND')) {
          const matchesYahoo = await window.api.searchYahoo(r.isin);
          const best = matchesYahoo[0];
          const created = await window.api.upsertAsset({
            id: '',
            isin: r.isin,
            yahoo_ticker: best?.symbol || r.isin,
            name: best?.name || r.title,
            asset_class: best?.quoteType === 'ETF' ? 'etf' : 'stock',
            currency: r.currency || 'EUR',
            domicile_country: r.isin.slice(0, 2),
            distribution_policy: 'acc',
            is_fsma_registered_be: false,
            bond_ratio_pct: 0
          });
          assetId = created.id;
        }

        toInsert.push({
          id: '',
          account_id: accountId,
          asset_id: assetId || null,
          type: r.type,
          date: r.date,
          quantity: r.quantity,
          unit_price: r.unit_price,
          currency: r.currency,
          fx_rate_to_eur: 1,
          gross_amount_eur: r.gross_amount_eur,
          fee_eur: r.fee_eur,
          tob_eur: r.tob_eur,
          withholding_tax_eur: r.withholding_tax_eur,
          is_tob_auto_withheld: r.is_tob_auto_withheld,
          is_tax_auto_withheld: r.is_tax_auto_withheld,
          notes: r.notes,
          external_id: r.external_id
        });
      }
      await window.api.commitImportedTransactions(toInsert);
      await onImported();
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="panel-card w-full max-w-4xl max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Importer un relevé Trade Republic (CSV / PDF)</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Détection automatique des ISIN, calculs TOB selon votre date de migration IBAN DE → BE et filtrage des doublons.
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-500/15">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="px-3 py-2 rounded-xl panel-subtle text-sm"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.iban_type})
              </option>
            ))}
          </select>

          <button
            onClick={handlePickFile}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            {loading ? 'Analyse…' : 'Choisir un fichier CSV ou PDF'}
          </button>

          {fileName && (
            <span className="text-xs text-[var(--text-muted)] truncate max-w-sm">{fileName}</span>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 text-rose-400 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {rows.length > 0 && (
          <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-500/10 text-[var(--text-muted)]">
                <tr>
                  <th className="p-2.5 text-left">Importer</th>
                  <th className="p-2.5 text-left">Date</th>
                  <th className="p-2.5 text-left">Type</th>
                  <th className="p-2.5 text-left">Titre / ISIN</th>
                  <th className="p-2.5 text-right">Qté</th>
                  <th className="p-2.5 text-right">Montant</th>
                  <th className="p-2.5 text-right">TOB est.</th>
                  <th className="p-2.5 text-left">Statut</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, idx) => (
                  <tr key={idx} className="border-t border-[var(--border-subtle)]">
                    <td className="p-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIdx.has(idx)}
                        disabled={r.is_duplicate}
                        onChange={(e) => {
                          const next = new Set(selectedIdx);
                          if (e.target.checked) next.add(idx);
                          else next.delete(idx);
                          setSelectedIdx(next);
                        }}
                      />
                    </td>
                    <td className="p-2.5 tabular-nums">{formatDateFr(r.date)}</td>
                    <td className="p-2.5 font-semibold">{r.type}</td>
                    <td className="p-2.5">
                      <div>{r.title}</div>
                      {r.isin && (
                        <div className="text-[10px] text-[var(--text-muted)] font-mono">
                          {r.isin} {r.matched_ticker ? `→ ${r.matched_ticker}` : '(création auto)'}
                        </div>
                      )}
                    </td>
                    <td className="p-2.5 text-right tabular-nums">{r.quantity}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatEur(r.gross_amount_eur)}</td>
                    <td className="p-2.5 text-right tabular-nums">
                      {formatEur(r.tob_eur)}{' '}
                      {r.is_tob_auto_withheld && (
                        <span className="text-[10px] text-emerald-400">(BE)</span>
                      )}
                    </td>
                    <td className="p-2.5">
                      {r.is_duplicate ? (
                        <span className="text-amber-400">Déjà importé</span>
                      ) : (
                        <span className="text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Prêt
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-[var(--text-muted)]">
            {selectedIdx.size} opération(s) sélectionnée(s) • {assets.length} actif(s) en base
          </span>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 rounded-xl panel-subtle text-xs">
              Annuler
            </button>
            <button
              onClick={handleCommit}
              disabled={selectedIdx.size === 0 || loading}
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold"
            >
              Importer la sélection
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
