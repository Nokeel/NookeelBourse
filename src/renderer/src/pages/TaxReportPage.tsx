import React, { useState } from 'react';
import { FileDown, FileSpreadsheet, ShieldAlert, CheckCircle2, Info } from 'lucide-react';
import { BelgianTaxReport } from '@shared/types';
import { formatDateFr, formatEur } from '../utils/format';

interface TaxReportPageProps {
  year: number;
  onChangeYear: (y: number) => void;
  report: BelgianTaxReport | null;
}

export const TaxReportPage: React.FC<TaxReportPageProps> = ({ year, onChangeYear, report }) => {
  const [exportMsg, setExportMsg] = useState('');

  const handleExportPdf = async () => {
    setExportMsg('');
    const res = await window.api.exportTaxPdf(year);
    if (!res.canceled && res.filePath) {
      setExportMsg(`PDF enregistré : ${res.filePath}`);
    }
  };

  const handleExportCsv = async () => {
    setExportMsg('');
    const res = await window.api.exportTaxCsv(year);
    if (!res.canceled && res.filePath) {
      setExportMsg(`CSV enregistré : ${res.filePath}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Centre Fiscal Belge</h1>
          <p className="text-sm text-[var(--text-muted)]">
            TOB bimestrielle (MyMinfin), Plus-values 2026 (10 % + photo 31/12/2025 + FIFO), Reynders, Dividendes (833 €) & Épargne
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex bg-slate-500/10 p-1 rounded-xl">
            {[2025, 2026].map((y) => (
              <button
                key={y}
                onClick={() => onChangeYear(y)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  year === y ? 'bg-emerald-500 text-white' : 'text-[var(--text-muted)]'
                }`}
              >
                Revenus {y}
              </button>
            ))}
          </div>
          <button
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl panel-card hover:border-emerald-500/40 text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            Export CSV
          </button>
          <button
            onClick={handleExportPdf}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            Générer Rapport PDF
          </button>
        </div>
      </div>

      {exportMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {exportMsg}
        </div>
      )}

      {report && (
        <>
          {/* Synthèse 4 cartes */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="panel-card p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)]">TOB à déclarer soi-même</div>
              <div className="text-2xl font-bold tabular-nums text-amber-400">
                {formatEur(report.tob.total_manual_tob_eur)}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Déjà retenue (IBAN BE) : {formatEur(report.tob.total_auto_tob_eur)}
              </div>
            </div>

            <div className="panel-card p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)]">Impôt Plus-Values (10 %)</div>
              <div className="text-2xl font-bold tabular-nums">
                {formatEur(report.cgt.estimated_cgt_tax_eur)}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Franchise restante : {formatEur(report.cgt.exemption_remaining_eur, 0)}
              </div>
            </div>

            <div className="panel-card p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)]">Précompte à récupérer (1437/2437)</div>
              <div className="text-2xl font-bold tabular-nums text-emerald-400">
                {formatEur(report.dividends.reclaimable_withholding_eur)}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Plafond : {formatEur(report.dividends.exemption_limit_eur, 0)} de dividendes actions
              </div>
            </div>

            <div className="panel-card p-4 space-y-1">
              <div className="text-xs text-[var(--text-muted)]">Intérêts à déclarer (30% / 15%)</div>
              <div className="text-2xl font-bold tabular-nums">
                {formatEur(
                  report.interest_and_savings.non_regulated_due_eur +
                    report.interest_and_savings.regulated_tax_15_eur
                )}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Livret BE : {formatEur(report.interest_and_savings.regulated_gross_eur)} /{' '}
                {formatEur(report.interest_and_savings.regulated_exemption_limit_eur, 0)}
              </div>
            </div>
          </div>

          {/* 1. TOB Bimestrielle */}
          <div className="panel-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base">
                1. Taxe sur les Opérations de Bourse (TOB) — Périodes bimestrielles
              </h2>
              <span className="text-xs text-[var(--text-muted)]">
                Déclaration MyMinfin / DivTax (IBAN DE uniquement)
              </span>
            </div>
            <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-slate-500/10 text-[var(--text-muted)]">
                  <tr>
                    <th className="p-3 text-left">Période</th>
                    <th className="p-3 text-left">Date limite paiement</th>
                    <th className="p-3 text-right">Opérations</th>
                    <th className="p-3 text-right">Retenue courtier BE</th>
                    <th className="p-3 text-right">À déclarer soi-même</th>
                    <th className="p-3 text-right">Total TOB</th>
                  </tr>
                </thead>
                <tbody>
                  {report.tob.periods.map((p) => (
                    <tr key={p.period_key} className="border-t border-[var(--border-subtle)]">
                      <td className="p-3 font-medium">{p.period_label}</td>
                      <td className="p-3 tabular-nums">{formatDateFr(p.deadline_date)}</td>
                      <td className="p-3 text-right tabular-nums">{p.transactions_count}</td>
                      <td className="p-3 text-right tabular-nums text-emerald-400">
                        {formatEur(p.auto_withheld_tob_eur)}
                      </td>
                      <td className="p-3 text-right tabular-nums font-bold text-amber-400">
                        {formatEur(p.manual_declaration_tob_eur)}
                      </td>
                      <td className="p-3 text-right tabular-nums font-semibold">
                        {formatEur(p.total_tob_eur)}
                      </td>
                    </tr>
                  ))}
                  {report.tob.periods.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-[var(--text-muted)]">
                        Aucune opération soumise à la TOB en {year}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2. Plus-values 2026 & Reynders */}
          <div className="panel-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-base">
                2. Taxe sur les Plus-Values (10 %) & Taxe Reynders (30 %)
              </h2>
              {report.cgt.applicable ? (
                <span className="text-xs px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 font-medium">
                  Report franchise année {year + 1} : {formatEur(report.cgt.carryforward_next_year_eur, 0)}
                </span>
              ) : (
                <span className="text-xs px-2.5 py-1 rounded-lg panel-subtle text-[var(--text-muted)]">
                  Non applicable en {year} (entrée en vigueur 01/01/2026)
                </span>
              )}
            </div>

            {report.cgt.applicable && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div className="panel-subtle rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">Plus-values brutes</div>
                  <div className="font-bold text-sm tabular-nums mt-0.5 text-emerald-400">
                    {formatEur(report.cgt.total_gross_gains_eur)}
                  </div>
                </div>
                <div className="panel-subtle rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">Moins-values {year}</div>
                  <div className="font-bold text-sm tabular-nums mt-0.5 text-rose-400">
                    -{formatEur(report.cgt.total_gross_losses_eur)}
                  </div>
                </div>
                <div className="panel-subtle rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">Base nette</div>
                  <div className="font-bold text-sm tabular-nums mt-0.5">
                    {formatEur(report.cgt.net_cgt_base_eur)}
                  </div>
                </div>
                <div className="panel-subtle rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">Franchise utilisée</div>
                  <div className="font-bold text-sm tabular-nums mt-0.5">
                    {formatEur(report.cgt.exemption_used_eur)}
                  </div>
                </div>
                <div className="panel-subtle rounded-xl p-3">
                  <div className="text-[var(--text-muted)]">Taxe Reynders (30%)</div>
                  <div className="font-bold text-sm tabular-nums mt-0.5">
                    {formatEur(report.reynders.total_tax_eur)}
                  </div>
                </div>
              </div>
            )}

            <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-slate-500/10 text-[var(--text-muted)]">
                  <tr>
                    <th className="p-3 text-left">Date</th>
                    <th className="p-3 text-left">Actif</th>
                    <th className="p-3 text-right">Produit brut</th>
                    <th className="p-3 text-right">Base fiscale (FIFO/Photo)</th>
                    <th className="p-3 text-right">Reynders</th>
                    <th className="p-3 text-right">Plus-value fiscale</th>
                    <th className="p-3 text-right">Gain réel (après frais)</th>
                  </tr>
                </thead>
                <tbody>
                  {report.cgt.sales.map((s) => (
                    <tr key={s.transaction_id} className="border-t border-[var(--border-subtle)]">
                      <td className="p-3 tabular-nums">{formatDateFr(s.date)}</td>
                      <td className="p-3 font-medium">
                        {s.asset_name} <span className="text-[var(--text-muted)]">({s.ticker})</span>
                      </td>
                      <td className="p-3 text-right tabular-nums">{formatEur(s.gross_proceeds_eur)}</td>
                      <td className="p-3 text-right tabular-nums">{formatEur(s.fiscal_cost_basis_eur)}</td>
                      <td className="p-3 text-right tabular-nums">{formatEur(s.reynders_tax_eur)}</td>
                      <td
                        className={`p-3 text-right tabular-nums font-bold ${
                          s.cgt_taxable_base_eur >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatEur(s.cgt_taxable_base_eur)}
                      </td>
                      <td className="p-3 text-right tabular-nums text-[var(--text-muted)]">
                        {formatEur(s.economic_capital_gain_eur)}
                      </td>
                    </tr>
                  ))}
                  {report.cgt.sales.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-[var(--text-muted)]">
                        Aucune vente réalisée sur l’année {year}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3. Dividendes, Intérêts & Compte étranger */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="panel-card p-5 space-y-3 text-xs">
              <h2 className="font-semibold text-base">3. Dividendes & Intérêts (Précompte mobilier)</h2>
              <div className="panel-subtle rounded-xl p-3.5 space-y-1.5">
                <div className="font-semibold text-sm">Dividendes d’actions (Exonération {formatEur(report.dividends.exemption_limit_eur, 0)})</div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Actions individuelles (éligibles)</span>
                  <span className="tabular-nums font-medium">{formatEur(report.dividends.individual_stocks_gross_eur)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">ETF / Fonds (exclus de l’exonération)</span>
                  <span className="tabular-nums">{formatEur(report.dividends.etf_funds_gross_eur)}</span>
                </div>
                <div className="flex justify-between text-emerald-400 font-semibold pt-1">
                  <span>À récupérer (Tax-on-web codes 1437 / 2437)</span>
                  <span className="tabular-nums">{formatEur(report.dividends.reclaimable_withholding_eur)}</span>
                </div>
                {report.dividends.remaining_tax_to_declare_eur > 0 && (
                  <div className="flex justify-between text-amber-400 font-semibold">
                    <span>Précompte 30 % étranger à déclarer</span>
                    <span className="tabular-nums">{formatEur(report.dividends.remaining_tax_to_declare_eur)}</span>
                  </div>
                )}
              </div>

              <div className="panel-subtle rounded-xl p-3.5 space-y-1.5">
                <div className="font-semibold text-sm">Intérêts Cash (30 %) & Livrets Réglementés (15 %)</div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Intérêts non réglementés (Trade Republic Cash)</span>
                  <span className="tabular-nums">{formatEur(report.interest_and_savings.non_regulated_gross_eur)}</span>
                </div>
                <div className="flex justify-between text-amber-400 font-semibold">
                  <span>Solde 30 % à déclarer à l’IPP</span>
                  <span className="tabular-nums">{formatEur(report.interest_and_savings.non_regulated_due_eur)}</span>
                </div>
                <div className="flex justify-between pt-1">
                  <span className="text-[var(--text-muted)]">
                    Livret réglementé BE (seuil {formatEur(report.interest_and_savings.regulated_exemption_limit_eur, 0)})
                  </span>
                  <span className="tabular-nums">{formatEur(report.interest_and_savings.regulated_gross_eur)}</span>
                </div>
              </div>
            </div>

            <div className="panel-card p-5 space-y-3 text-xs">
              <h2 className="font-semibold text-base">4. Comptes à l’étranger & Taxe Comptes-Titres</h2>
              {report.foreign_accounts.requires_bnb_and_cadre_xiii ? (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-amber-300">
                    <ShieldAlert className="w-4 h-4" />
                    Déclaration BNB (PCC) & Tax-on-web Cadre XIII requise
                  </div>
                  <ul className="space-y-1 text-[var(--text-muted)] list-disc pl-4">
                    {report.foreign_accounts.accounts_concerned.map((acc, i) => (
                      <li key={i}>
                        <strong className="text-[var(--text-primary)]">{acc.name}</strong> — {acc.period_note}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-2 text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  Aucun compte étranger actif à déclarer pour {year}.
                </div>
              )}

              <div className="panel-subtle rounded-xl p-3.5 space-y-1.5">
                <div className="font-semibold text-sm flex items-center gap-2">
                  <Info className="w-4 h-4 text-indigo-400" />
                  Taxe sur les comptes-titres (0,30 % &gt; 1 000 000 €)
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Valeur actuelle des titres</span>
                  <span className="tabular-nums font-semibold">
                    {formatEur(report.securities_account_tax.portfolio_value_eur)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Statut</span>
                  <span
                    className={
                      report.securities_account_tax.is_above_threshold
                        ? 'text-rose-400 font-semibold'
                        : 'text-emerald-400'
                    }
                  >
                    {report.securities_account_tax.is_above_threshold
                      ? `Taxe estimée : ${formatEur(report.securities_account_tax.estimated_annual_tax_eur)}`
                      : 'Exonéré (sous le seuil d’1 M€)'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
