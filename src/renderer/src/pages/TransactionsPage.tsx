import React, { useMemo, useState } from 'react';
import { Plus, Upload, Pencil, Trash2, Search } from 'lucide-react';
import { Account, Asset, Transaction, TransactionType } from '@shared/types';
import { formatDateFr, formatEur, formatNumber } from '../utils/format';

interface TransactionsPageProps {
  accounts: Account[];
  assets: Asset[];
  transactions: Transaction[];
  onAdd: () => void;
  onEdit: (tx: Transaction) => void;
  onOpenImport: () => void;
  onRefresh: () => Promise<void>;
}

const TYPE_BADGES: Record<TransactionType, { label: string; cls: string }> = {
  BUY: { label: 'Achat', cls: 'bg-emerald-500/15 text-emerald-400' },
  SELL: { label: 'Vente', cls: 'bg-rose-500/15 text-rose-400' },
  DIVIDEND: { label: 'Dividende', cls: 'bg-indigo-500/15 text-indigo-400' },
  INTEREST: { label: 'Intérêts', cls: 'bg-cyan-500/15 text-cyan-400' },
  DEPOSIT: { label: 'Dépôt', cls: 'bg-slate-500/15 text-slate-300' },
  WITHDRAWAL: { label: 'Retrait', cls: 'bg-amber-500/15 text-amber-400' },
  FEE: { label: 'Frais', cls: 'bg-slate-500/15 text-slate-400' }
};

export const TransactionsPage: React.FC<TransactionsPageProps> = ({
  accounts,
  assets,
  transactions,
  onAdd,
  onEdit,
  onOpenImport,
  onRefresh
}) => {
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [filterAccount, setFilterAccount] = useState<string>('ALL');

  const assetsMap = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets]);
  const accountsMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filterType !== 'ALL' && tx.type !== filterType) return false;
      if (filterAccount !== 'ALL' && tx.account_id !== filterAccount) return false;
      if (!q) return true;
      const asset = tx.asset_id ? assetsMap.get(tx.asset_id) : undefined;
      return (
        (asset?.name || '').toLowerCase().includes(q) ||
        (asset?.yahoo_ticker || '').toLowerCase().includes(q) ||
        (asset?.isin || '').toLowerCase().includes(q) ||
        (tx.notes || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, query, filterType, filterAccount, assetsMap]);

  const handleDelete = async (id: string) => {
    await window.api.deleteTransaction(id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Historique des transactions</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Ajoutez, modifiez ou importez vos ordres Trade Republic (achats, ventes, dividendes, intérêts)
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onOpenImport}
            className="px-4 py-2 rounded-xl panel-card hover:border-emerald-500/40 text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4 text-emerald-400" />
            Importer Trade Republic (CSV/PDF)
          </button>
          <button
            onClick={onAdd}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nouvelle opération
          </button>
        </div>
      </div>

      {/* Filtres */}
      <div className="panel-card p-3.5 flex flex-wrap items-center gap-3 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrer par actif, ticker, ISIN ou note…"
            className="w-full pl-9 pr-3 py-2 rounded-xl panel-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="px-3 py-2 rounded-xl panel-subtle"
        >
          <option value="ALL">Tous les types</option>
          <option value="BUY">Achats</option>
          <option value="SELL">Ventes</option>
          <option value="DIVIDEND">Dividendes</option>
          <option value="INTEREST">Intérêts</option>
          <option value="DEPOSIT">Dépôts</option>
          <option value="WITHDRAWAL">Retraits</option>
        </select>
        <select
          value={filterAccount}
          onChange={(e) => setFilterAccount(e.target.value)}
          className="px-3 py-2 rounded-xl panel-subtle"
        >
          <option value="ALL">Tous les comptes</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="panel-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-500/10 text-[var(--text-muted)] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4 text-left">Date</th>
                <th className="py-3 px-3 text-left">Type</th>
                <th className="py-3 px-3 text-left">Actif / Compte</th>
                <th className="py-3 px-3 text-right">Qté</th>
                <th className="py-3 px-3 text-right">Prix unit.</th>
                <th className="py-3 px-3 text-right">Montant brut (€)</th>
                <th className="py-3 px-3 text-right">Frais / TOB / Préc.</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((tx) => {
                const asset = tx.asset_id ? assetsMap.get(tx.asset_id) : undefined;
                const account = accountsMap.get(tx.account_id);
                const badge = TYPE_BADGES[tx.type];
                return (
                  <tr
                    key={tx.id}
                    className="border-t border-[var(--border-subtle)] hover:bg-slate-500/5 transition"
                  >
                    <td className="py-3 px-4 tabular-nums">{formatDateFr(tx.date)}</td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded-md font-semibold text-[10px] ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium">
                        {asset ? asset.name : tx.notes || account?.name}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {asset ? `${asset.yahoo_ticker} • ` : ''}
                        {account?.name}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {tx.type === 'BUY' || tx.type === 'SELL' ? formatNumber(tx.quantity, 4) : '—'}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {tx.type === 'BUY' || tx.type === 'SELL'
                        ? `${tx.unit_price.toFixed(2)} ${tx.currency}`
                        : '—'}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold">
                      {formatEur(tx.gross_amount_eur)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[var(--text-muted)]">
                      {tx.fee_eur > 0 && <span>Frais {formatEur(tx.fee_eur)} </span>}
                      {tx.tob_eur > 0 && (
                        <span>
                          TOB {formatEur(tx.tob_eur)} {tx.is_tob_auto_withheld ? '(BE)' : '(Man.)'}
                        </span>
                      )}
                      {tx.withholding_tax_eur > 0 && (
                        <span>Préc. {formatEur(tx.withholding_tax_eur)}</span>
                      )}
                      {tx.fee_eur === 0 && tx.tob_eur === 0 && tx.withholding_tax_eur === 0 && '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => onEdit(tx)}
                          className="p-1.5 rounded-lg hover:bg-slate-500/15 text-[var(--text-muted)] hover:text-emerald-400"
                          title="Modifier"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(tx.id)}
                          className="p-1.5 rounded-lg hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-400"
                          title="Supprimer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
