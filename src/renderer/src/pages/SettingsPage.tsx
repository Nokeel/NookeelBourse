import React, { useState } from 'react';
import {
  RefreshCw,
  Building2,
  Database,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  Shield
} from 'lucide-react';
import {
  Account,
  BrokerType,
  CgtRegime,
  IbanType,
  SyncFrequency,
  SyncGranularity,
  SyncSettings,
  TaxYearSettings
} from '@shared/types';
import { formatEur } from '../utils/format';

interface SettingsPageProps {
  accounts: Account[];
  syncSettings: SyncSettings | null;
  taxSettings: TaxYearSettings | null;
  onRefresh: () => Promise<void>;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  accounts,
  syncSettings,
  taxSettings,
  onRefresh
}) => {
  const [freq, setFreq] = useState<SyncFrequency>(syncSettings?.frequency || '15m');
  const [dailyTime, setDailyTime] = useState(syncSettings?.daily_time || '22:15');
  const [granularity, setGranularity] = useState<SyncGranularity>(syncSettings?.granularity || '1d');
  const [syncStartup, setSyncStartup] = useState(syncSettings?.sync_on_startup ?? true);
  const [keepTray, setKeepTray] = useState(syncSettings?.keep_in_tray ?? true);
  const [statusMsg, setStatusMsg] = useState('');

  // Nouveau compte / édition
  const [accName, setAccName] = useState('');
  const [brokerType, setBrokerType] = useState<BrokerType>('trade_republic');
  const [ibanType, setIbanType] = useState<IbanType>('BE');
  const [iban, setIban] = useState('');
  const [migrationDate, setMigrationDate] = useState('2026-09-15');
  const [cgtRegime, setCgtRegime] = useState<CgtRegime>('opt_out');
  const [cashBalance, setCashBalance] = useState('0');
  const [isSavings, setIsSavings] = useState(false);

  const [isCouple, setIsCouple] = useState(taxSettings?.is_couple ?? false);
  const [carryforward, setCarryforward] = useState(
    String(taxSettings?.cgt_carryforward_eur ?? 0)
  );

  const handleSaveSync = async () => {
    await window.api.saveSyncSettings({
      frequency: freq,
      daily_time: dailyTime,
      granularity,
      sync_on_startup: syncStartup,
      keep_in_tray: keepTray
    });
    await onRefresh();
    setStatusMsg('Paramètres du service Yahoo Finance enregistrés.');
  };

  const handleSaveTax = async () => {
    if (!taxSettings) return;
    await window.api.saveTaxSettings({
      ...taxSettings,
      is_couple: isCouple,
      cgt_carryforward_eur: Math.min(5000, Math.max(0, Number(carryforward) || 0))
    });
    await onRefresh();
    setStatusMsg('Paramètres fiscaux belges mis à jour.');
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    await window.api.upsertAccount({
      id: '',
      name: accName.trim(),
      broker_type: isSavings ? 'regulated_savings' : brokerType,
      iban_type: ibanType,
      iban: iban || null,
      be_migration_date: isSavings ? null : migrationDate || null,
      cgt_regime: cgtRegime,
      is_regulated_savings: isSavings,
      savings_base_rate: isSavings ? 1.1 : 0,
      savings_fidelity_rate: isSavings ? 1.65 : 0,
      cash_balance_eur: Number(cashBalance) || 0,
      currency: 'EUR',
      created_at: new Date().toISOString()
    });
    setAccName('');
    setIban('');
    setCashBalance('0');
    await onRefresh();
    setStatusMsg('Compte ajouté.');
  };

  const handleDeleteAccount = async (id: string) => {
    await window.api.deleteAccount(id);
    await onRefresh();
  };

  const handleLoadDemo = async () => {
    await window.api.loadDemoData();
    await onRefresh();
    setStatusMsg('Jeu de données de démonstration belge chargé.');
  };

  const handleClearAll = async () => {
    await window.api.clearAllData();
    await onRefresh();
    setStatusMsg('Portefeuille vidé — prêt pour vos propres saisies.');
  };

  const handleBackup = async () => {
    const res = await window.api.backupSqlite();
    if (!res.canceled && res.filePath) {
      setStatusMsg(`Sauvegarde SQLite enregistrée : ${res.filePath}`);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Comptes, Service API & Paramètres</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Configurez le service de mise à jour Yahoo Finance, vos comptes Trade Republic / Épargne et vos préférences fiscales
        </p>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Service de synchronisation Yahoo Finance */}
        <div className="panel-card p-6 space-y-4 text-xs">
          <div className="flex items-center gap-2 font-semibold text-base">
            <RefreshCw className="w-4 h-4 text-emerald-400" />
            Service de synchronisation Yahoo Finance
          </div>
          <p className="text-[var(--text-muted)]">
            Choisissez la fréquence d’actualisation en arrière-plan (par ex. 1 fois par jour après clôture ou toutes les 15 minutes) et la granularité des cours.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Fréquence de synchro</label>
              <select
                value={freq}
                onChange={(e) => setFreq(e.target.value as SyncFrequency)}
                className="w-full px-3 py-2 rounded-xl panel-subtle"
              >
                <option value="daily">1 fois par jour (heure fixe)</option>
                <option value="5m">Toutes les 5 minutes</option>
                <option value="15m">Toutes les 15 minutes</option>
                <option value="30m">Toutes les 30 minutes</option>
                <option value="1h">Toutes les heures</option>
                <option value="manual">Manuel uniquement</option>
              </select>
            </div>

            {freq === 'daily' ? (
              <div>
                <label className="block text-[var(--text-muted)] mb-1">
                  Heure quotidienne (locale)
                </label>
                <input
                  type="time"
                  value={dailyTime}
                  onChange={(e) => setDailyTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl panel-subtle"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[var(--text-muted)] mb-1">
                  Granularité des points
                </label>
                <select
                  value={granularity}
                  onChange={(e) => setGranularity(e.target.value as SyncGranularity)}
                  className="w-full px-3 py-2 rounded-xl panel-subtle"
                >
                  <option value="1d">1 point par jour (1d — recommandé)</option>
                  <option value="1h">Intraday 1 heure + 1d</option>
                  <option value="15m">Intraday 15 minutes + 1d</option>
                </select>
              </div>
            )}
          </div>

          {freq === 'daily' && (
            <div>
              <label className="block text-[var(--text-muted)] mb-1">Granularité des points</label>
              <select
                value={granularity}
                onChange={(e) => setGranularity(e.target.value as SyncGranularity)}
                className="w-full px-3 py-2 rounded-xl panel-subtle"
              >
                <option value="1d">1 point par jour (1d — léger & rapide)</option>
                <option value="1h">Intraday 1 heure + 1d</option>
                <option value="15m">Intraday 15 minutes + 1d</option>
              </select>
            </div>
          )}

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={syncStartup}
                onChange={(e) => setSyncStartup(e.target.checked)}
              />
              Synchroniser automatiquement au lancement de l’application
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={keepTray}
                onChange={(e) => setKeepTray(e.target.checked)}
              />
              Maintenir le service actif dans la barre système (Mac / Windows) à la fermeture
            </label>
          </div>

          <button
            onClick={handleSaveSync}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Enregistrer la planification
          </button>
        </div>

        {/* Profil Fiscal Belge & Sauvegarde */}
        <div className="space-y-6">
          <div className="panel-card p-6 space-y-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-base">
              <Shield className="w-4 h-4 text-amber-400" />
              Profil Fiscal Belge ({taxSettings?.year || 2026})
            </div>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={isCouple}
                onChange={(e) => setIsCouple(e.target.checked)}
              />
              Déclaration commune (mariés / cohabitants légaux — double les franchises)
            </label>

            <div>
              <label className="block text-[var(--text-muted)] mb-1">
                Report de franchise plus-values d’années antérieures (€ — max 5 000 €)
              </label>
              <input
                type="number"
                value={carryforward}
                onChange={(e) => setCarryforward(e.target.value)}
                className="w-full px-3 py-2 rounded-xl panel-subtle tabular-nums"
              />
            </div>

            <button
              onClick={handleSaveTax}
              className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Enregistrer le profil fiscal
            </button>
          </div>

          <div className="panel-card p-6 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-base">
              <Database className="w-4 h-4 text-cyan-400" />
              Données locales SQLite
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleBackup}
                className="px-3.5 py-2 rounded-xl panel-subtle hover:border-emerald-500/40 font-medium cursor-pointer"
              >
                Sauvegarder (.db)
              </button>
              <button
                onClick={handleLoadDemo}
                className="px-3.5 py-2 rounded-xl panel-subtle hover:border-indigo-500/40 font-medium cursor-pointer"
              >
                Charger portefeuille démo BE
              </button>
              <button
                onClick={handleClearAll}
                className="px-3.5 py-2 rounded-xl bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 font-medium cursor-pointer"
              >
                Tout effacer (démarrer à zéro)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Comptes */}
      <div className="panel-card p-6 space-y-5 text-xs">
        <div className="flex items-center gap-2 font-semibold text-base">
          <Building2 className="w-4 h-4 text-emerald-400" />
          Comptes & Courtiers (Trade Republic DE → BE, Livrets d’épargne)
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className="panel-subtle rounded-xl p-4 flex items-start justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="font-semibold text-sm">{acc.name}</div>
                <div className="text-[var(--text-muted)]">
                  IBAN : <strong>{acc.iban_type}</strong> {acc.iban ? `(${acc.iban})` : ''}{' '}
                  {acc.be_migration_date ? `• Migration BE : ${acc.be_migration_date}` : ''}
                </div>
                <div className="text-[var(--text-muted)]">
                  Solde cash / épargne :{' '}
                  <strong className="text-[var(--text-primary)] tabular-nums">
                    {formatEur(acc.cash_balance_eur)}
                  </strong>{' '}
                  • {acc.is_regulated_savings ? 'Livret réglementé (15% > plafond)' : `Régime CGT : ${acc.cgt_regime}`}
                </div>
              </div>
              <button
                onClick={() => handleDeleteAccount(acc.id)}
                className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
                title="Supprimer ce compte"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleCreateAccount} className="panel-subtle rounded-xl p-4 space-y-3">
          <div className="font-semibold text-sm flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-400" />
            Ajouter un compte
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              placeholder="Nom (ex: Trade Republic Perso)"
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              required
              className="px-3 py-2 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
            />
            <select
              value={brokerType}
              onChange={(e) => setBrokerType(e.target.value as BrokerType)}
              className="px-3 py-2 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
            >
              <option value="trade_republic">Trade Republic</option>
              <option value="degiro">DEGIRO</option>
              <option value="bolero">Bolero (KBC)</option>
              <option value="saxo">Saxo Bank</option>
              <option value="regulated_savings">Livret épargne réglementé BE</option>
              <option value="other">Autre</option>
            </select>
            <select
              value={ibanType}
              onChange={(e) => setIbanType(e.target.value as IbanType)}
              className="px-3 py-2 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
            >
              <option value="BE">IBAN Belge (BE)</option>
              <option value="DE">IBAN Allemand (DE)</option>
              <option value="OTHER">Autre IBAN étranger</option>
            </select>
            <input
              type="number"
              step="any"
              placeholder="Solde cash/épargne (€)"
              value={cashBalance}
              onChange={(e) => setCashBalance(e.target.value)}
              className="px-3 py-2 rounded-lg bg-black/20 border border-[var(--border-subtle)] tabular-nums"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <input
              placeholder="IBAN (optionnel)"
              value={iban}
              onChange={(e) => setIban(e.target.value)}
              className="px-3 py-2 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
            />
            <div>
              <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">
                Date migration IBAN DE → BE
              </label>
              <input
                type="date"
                value={migrationDate}
                onChange={(e) => setMigrationDate(e.target.value)}
                disabled={isSavings}
                className="w-full px-3 py-1.5 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isSavings}
                  onChange={(e) => setIsSavings(e.target.checked)}
                />
                Livret réglementé BE
              </label>
              {!isSavings && (
                <select
                  value={cgtRegime}
                  onChange={(e) => setCgtRegime(e.target.value as CgtRegime)}
                  className="px-2 py-1.5 rounded-lg bg-black/20 border border-[var(--border-subtle)]"
                >
                  <option value="opt_out">CGT Opt-out</option>
                  <option value="opt_in">CGT Opt-in (10% retenu)</option>
                  <option value="manual">Déclaration manuelle</option>
                </select>
              )}
            </div>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold cursor-pointer"
          >
            Ajouter ce compte
          </button>
        </form>
      </div>
    </div>
  );
};
