import React, { useEffect, useState } from 'react';
import { X, Search, Loader2 } from 'lucide-react';
import {
  Account,
  Asset,
  AssetClass,
  DistributionPolicy,
  Transaction,
  TransactionType
} from '@shared/types';
import {
  computeTobEur,
  determineTobRate,
  isAccountBelgianAtDate
} from '@shared/tax/belgianTaxEngine';
import { formatEur } from '../utils/format';

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  assets: Asset[];
  editingTx?: Transaction | null;
  defaultType?: TransactionType;
  defaultAssetId?: string;
  onSaved: () => Promise<void>;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  open,
  onClose,
  accounts,
  assets,
  editingTx,
  defaultType = 'BUY',
  defaultAssetId,
  onSaved
}) => {
  const [accountId, setAccountId] = useState(accounts[0]?.id || '');
  const [type, setType] = useState<TransactionType>(defaultType);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [assetId, setAssetId] = useState(defaultAssetId || '');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('100');
  const [currency, setCurrency] = useState('EUR');
  const [fxRate, setFxRate] = useState('1');
  const [feeEur, setFeeEur] = useState('1');
  const [tobEur, setTobEur] = useState('0');
  const [withholdingTaxEur, setWithholdingTaxEur] = useState('0');
  const [isTobAuto, setIsTobAuto] = useState(false);
  const [isTaxAuto, setIsTaxAuto] = useState(false);
  const [notes, setNotes] = useState('');

  // Recherche / création d'actif Yahoo
  const [showNewAsset, setShowNewAsset] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [newTicker, setNewTicker] = useState('');
  const [newIsin, setNewIsin] = useState('');
  const [newName, setNewName] = useState('');
  const [newClass, setNewClass] = useState<AssetClass>('etf');
  const [newCurrency, setNewCurrency] = useState('EUR');
  const [newDomicile, setNewDomicile] = useState('IE');
  const [newPolicy, setNewPolicy] = useState<DistributionPolicy>('acc');
  const [newFsmaBe, setNewFsmaBe] = useState(false);
  const [newBondRatio, setNewBondRatio] = useState('0');

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingTx) {
      setAccountId(editingTx.account_id);
      setType(editingTx.type);
      setDate(editingTx.date);
      setAssetId(editingTx.asset_id || '');
      setQuantity(String(editingTx.quantity));
      setUnitPrice(String(editingTx.unit_price));
      setCurrency(editingTx.currency);
      setFxRate(String(editingTx.fx_rate_to_eur));
      setFeeEur(String(editingTx.fee_eur));
      setTobEur(String(editingTx.tob_eur));
      setWithholdingTaxEur(String(editingTx.withholding_tax_eur));
      setIsTobAuto(editingTx.is_tob_auto_withheld);
      setIsTaxAuto(editingTx.is_tax_auto_withheld);
      setNotes(editingTx.notes || '');
      setShowNewAsset(false);
    } else {
      setAccountId(accounts[0]?.id || '');
      setType(defaultType);
      setDate(new Date().toISOString().slice(0, 10));
      setAssetId(defaultAssetId || assets[0]?.id || '');
      setQuantity('1');
      setUnitPrice('100');
      setFeeEur('1');
      setWithholdingTaxEur('0');
      setNotes('');
      setShowNewAsset(false);
    }
  }, [open, editingTx, defaultType, defaultAssetId, accounts, assets]);

  // Recalculer devise, TOB et retenue auto lorsque l'actif, le compte ou le montant change
  const selectedAsset = assets.find((a) => a.id === assetId);
  const selectedAccount = accounts.find((a) => a.id === accountId);

  useEffect(() => {
    if (editingTx) return;
    if (selectedAsset) {
      setCurrency(selectedAsset.currency || 'EUR');
      setFxRate(selectedAsset.currency === 'USD' ? '0.94' : '1');
      if (selectedAsset.current_price) {
        setUnitPrice(String(selectedAsset.current_price));
      }
    }
  }, [assetId, editingTx]);

  useEffect(() => {
    if (editingTx) return;
    const isBel = isAccountBelgianAtDate(selectedAccount, date);
    setIsTobAuto(isBel && (type === 'BUY' || type === 'SELL'));
    setIsTaxAuto(isBel && (type === 'DIVIDEND' || type === 'INTEREST'));

    const q = Number(quantity) || 0;
    const p = Number(unitPrice) || 0;
    const fx = Number(fxRate) || 1;
    const gross = q * p * fx;

    if ((type === 'BUY' || type === 'SELL') && selectedAsset) {
      const { rate, cap } = determineTobRate(selectedAsset);
      setTobEur(String(computeTobEur(gross, rate, cap)));
    } else {
      setTobEur('0');
    }
  }, [accountId, assetId, type, date, quantity, unitPrice, fxRate, editingTx]);

  if (!open) return null;

  const handleSearchYahoo = async () => {
    if (searchQuery.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await window.api.searchYahoo(searchQuery);
      setSearchResults(res);
    } finally {
      setSearching(false);
    }
  };

  const handleCreateAsset = async () => {
    if (!newTicker || !newName) return;
    const created = await window.api.upsertAsset({
      id: '',
      isin: newIsin || null,
      yahoo_ticker: newTicker.trim().toUpperCase(),
      name: newName.trim(),
      asset_class: newClass,
      currency: newCurrency.toUpperCase(),
      domicile_country: newDomicile.toUpperCase(),
      distribution_policy: newPolicy,
      is_fsma_registered_be: newFsmaBe,
      bond_ratio_pct: Number(newBondRatio) || 0
    });
    await window.api.fetchAssetProfile(created.id);
    await onSaved();
    setAssetId(created.id);
    setCurrency(created.currency);
    setShowNewAsset(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const q = Number(quantity) || 0;
      const p = Number(unitPrice) || 0;
      const fx = Number(fxRate) || 1;
      const gross = Math.round(q * p * fx * 100) / 100;
      const needsAsset = type === 'BUY' || type === 'SELL' || type === 'DIVIDEND';

      await window.api.upsertTransaction({
        id: editingTx?.id || '',
        account_id: accountId,
        asset_id: needsAsset ? assetId || null : assetId || null,
        type,
        date,
        quantity: q,
        unit_price: p,
        currency,
        fx_rate_to_eur: fx,
        gross_amount_eur: gross,
        fee_eur: Number(feeEur) || 0,
        tob_eur: Number(tobEur) || 0,
        withholding_tax_eur: Number(withholdingTaxEur) || 0,
        is_tob_auto_withheld: isTobAuto,
        is_tax_auto_withheld: isTaxAuto,
        notes: notes || null
      });
      await onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const grossPreview = (Number(quantity) || 0) * (Number(unitPrice) || 0) * (Number(fxRate) || 1);

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="panel-card w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            {editingTx ? 'Modifier la transaction' : 'Nouvelle opération'}
          </h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-500/15">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Compte</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl panel-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Type d’opération</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as TransactionType)}
                className="w-full px-3 py-2 rounded-xl panel-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="BUY">Achat (BUY)</option>
                <option value="SELL">Vente (SELL)</option>
                <option value="DIVIDEND">Dividende</option>
                <option value="INTEREST">Intérêts (Cash / Épargne)</option>
                <option value="DEPOSIT">Dépôt</option>
                <option value="WITHDRAWAL">Retrait</option>
              </select>
            </div>
          </div>

          {type !== 'INTEREST' && type !== 'DEPOSIT' && type !== 'WITHDRAWAL' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs text-[var(--text-muted)]">Actif financier</label>
                <button
                  type="button"
                  onClick={() => setShowNewAsset(!showNewAsset)}
                  className="text-xs text-emerald-400 hover:underline font-medium"
                >
                  {showNewAsset ? 'Choisir un actif existant' : '+ Ajouter un nouvel actif (Yahoo)'}
                </button>
              </div>

              {!showNewAsset ? (
                <select
                  value={assetId}
                  onChange={(e) => setAssetId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl panel-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.yahoo_ticker}) {a.isin ? `• ${a.isin}` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="panel-subtle rounded-xl p-3.5 space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Rechercher ticker ou ISIN (ex: IWDA.AS, NVDA, IE00B4L5Y983)..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="flex-1 px-3 py-1.5 rounded-lg bg-black/20 border border-[var(--border-subtle)] text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleSearchYahoo}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-white text-xs font-medium flex items-center gap-1.5"
                    >
                      {searching ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      Yahoo
                    </button>
                  </div>

                  {searchResults.length > 0 && (
                    <div className="max-h-32 overflow-y-auto space-y-1">
                      {searchResults.map((r) => (
                        <button
                          key={r.symbol}
                          type="button"
                          onClick={() => {
                            setNewTicker(r.symbol);
                            setNewName(r.name);
                            setNewCurrency(r.currency || 'EUR');
                            setNewClass(r.quoteType === 'ETF' ? 'etf' : 'stock');
                            setSearchResults([]);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-emerald-500/15 text-xs flex justify-between"
                        >
                          <span className="font-medium">
                            {r.symbol} — {r.name}
                          </span>
                          <span className="text-[var(--text-muted)]">
                            {r.exchange} ({r.currency || '?'})
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <input
                      placeholder="Ticker Yahoo *"
                      value={newTicker}
                      onChange={(e) => setNewTicker(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
                    />
                    <input
                      placeholder="ISIN (optionnel)"
                      value={newIsin}
                      onChange={(e) => setNewIsin(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
                    />
                    <input
                      placeholder="Nom complet *"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-xs">
                    <select
                      value={newClass}
                      onChange={(e) => setNewClass(e.target.value as AssetClass)}
                      className="px-2 py-1.5 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
                    >
                      <option value="etf">ETF</option>
                      <option value="stock">Action</option>
                      <option value="bond">Obligation</option>
                    </select>
                    <input
                      placeholder="Devise (EUR/USD)"
                      value={newCurrency}
                      onChange={(e) => setNewCurrency(e.target.value)}
                      className="px-2 py-1.5 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
                    />
                    <input
                      placeholder="Domicile (IE, LU, US)"
                      value={newDomicile}
                      onChange={(e) => setNewDomicile(e.target.value)}
                      className="px-2 py-1.5 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
                    />
                    <select
                      value={newPolicy}
                      onChange={(e) => setNewPolicy(e.target.value as DistributionPolicy)}
                      className="px-2 py-1.5 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
                    >
                      <option value="acc">Capitalisant</option>
                      <option value="dist">Distribuant</option>
                      <option value="na">N/A</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={newFsmaBe}
                        onChange={(e) => setNewFsmaBe(e.target.checked)}
                      />
                      Enregistré FSMA en Belgique (TOB 1,32 % si ETF cap)
                    </label>
                    <div className="flex items-center gap-2">
                      <span>% Oblig. (Reynders) :</span>
                      <input
                        type="number"
                        value={newBondRatio}
                        onChange={(e) => setNewBondRatio(e.target.value)}
                        className="w-16 px-2 py-1 rounded bg-black/20 border border-[var(--border-subtle)]"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCreateAsset}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 text-white text-xs font-medium"
                  >
                    Créer et sélectionner cet actif
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl panel-subtle"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Quantité (fractionnable)
              </label>
              <input
                type="number"
                step="any"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl panel-subtle tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Prix / Montant ({currency})
              </label>
              <input
                type="number"
                step="any"
                required
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-xl panel-subtle tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Taux → EUR</label>
              <input
                type="number"
                step="any"
                value={fxRate}
                onChange={(e) => setFxRate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl panel-subtle tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Frais courtier (€)</label>
              <input
                type="number"
                step="any"
                value={feeEur}
                onChange={(e) => setFeeEur(e.target.value)}
                className="w-full px-3 py-2 rounded-xl panel-subtle tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">TOB (€)</label>
              <input
                type="number"
                step="any"
                value={tobEur}
                onChange={(e) => setTobEur(e.target.value)}
                className="w-full px-3 py-2 rounded-xl panel-subtle tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Précompte (€)</label>
              <input
                type="number"
                step="any"
                value={withholdingTaxEur}
                onChange={(e) => setWithholdingTaxEur(e.target.value)}
                className="w-full px-3 py-2 rounded-xl panel-subtle tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 panel-subtle rounded-xl px-4 py-2.5 text-xs">
            <span>
              Montant brut estimé : <strong className="tabular-nums">{formatEur(grossPreview)}</strong>
            </span>
            {(type === 'BUY' || type === 'SELL') && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isTobAuto}
                  onChange={(e) => setIsTobAuto(e.target.checked)}
                />
                TOB prélevée automatiquement (IBAN BE)
              </label>
            )}
            {(type === 'DIVIDEND' || type === 'INTEREST') && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isTaxAuto}
                  onChange={(e) => setIsTaxAuto(e.target.checked)}
                />
                Précompte retenu à la source
              </label>
            )}
          </div>

          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Plan d'investissement programmé Trade Republic"
              className="w-full px-3 py-2 rounded-xl panel-subtle"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl panel-subtle text-xs font-medium"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
            >
              {saving ? 'Enregistrement…' : editingTx ? 'Mettre à jour' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
