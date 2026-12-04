import { BrowserWindow, dialog } from 'electron';
import { writeFile } from 'fs/promises';
import { BelgianTaxReport } from '@shared/types';

function fmtEur(v: number): string {
  return new Intl.NumberFormat('fr-BE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(v);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildTaxReportHtml(report: BelgianTaxReport): string {
  const generatedAt = new Date().toLocaleDateString('fr-BE', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const tobRows =
    report.tob.periods.length > 0
      ? report.tob.periods
          .map(
            (p) => `
        <tr>
          <td>${escapeHtml(p.period_label)}</td>
          <td>${escapeHtml(p.deadline_date)}</td>
          <td class="num">${p.transactions_count}</td>
          <td class="num">${fmtEur(p.auto_withheld_tob_eur)}</td>
          <td class="num bold">${fmtEur(p.manual_declaration_tob_eur)}</td>
          <td class="num">${fmtEur(p.total_tob_eur)}</td>
        </tr>`
          )
          .join('')
      : `<tr><td colspan="6" class="empty">Aucune opération soumise à la TOB sur l'année ${report.year}.</td></tr>`;

  const cgtRows =
    report.cgt.sales.length > 0
      ? report.cgt.sales
          .map(
            (s) => `
        <tr>
          <td>${escapeHtml(s.date)}</td>
          <td>${escapeHtml(s.asset_name)} <span class="muted">(${escapeHtml(s.ticker)})</span></td>
          <td class="num">${s.quantity_sold.toFixed(4)}</td>
          <td class="num">${fmtEur(s.gross_proceeds_eur)}</td>
          <td class="num">${fmtEur(s.fiscal_cost_basis_eur)}</td>
          <td class="num">${fmtEur(s.reynders_tax_eur)}</td>
          <td class="num bold ${s.cgt_taxable_base_eur >= 0 ? 'pos' : 'neg'}">${fmtEur(s.cgt_taxable_base_eur)}</td>
        </tr>`
          )
          .join('')
      : `<tr><td colspan="7" class="empty">Aucune cession réalisée en ${report.year}.</td></tr>`;

  const foreignRows = report.foreign_accounts.accounts_concerned
    .map(
      (a) =>
        `<li><strong>${escapeHtml(a.name)}</strong> ${a.iban ? `(${escapeHtml(a.iban)})` : ''} — ${escapeHtml(a.period_note)}</li>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8" />
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 28px; font-size: 11px; line-height: 1.45; }
  h1 { font-size: 20px; margin: 0 0 4px 0; color: #0f172a; }
  h2 { font-size: 13px; margin: 20px 0 8px 0; padding-bottom: 4px; border-bottom: 1.5px solid #e2e8f0; color: #1e293b; text-transform: uppercase; letter-spacing: 0.04em; }
  .subtitle { color: #64748b; font-size: 11px; margin-bottom: 18px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
  .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; }
  .kpi-label { font-size: 9.5px; color: #64748b; text-transform: uppercase; }
  .kpi-value { font-size: 15px; font-weight: 700; margin-top: 3px; color: #0f172a; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th { background: #f1f5f9; text-align: left; padding: 6px 8px; font-size: 10px; color: #475569; border-bottom: 1px solid #cbd5e1; }
  td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .bold { font-weight: 700; }
  .pos { color: #047857; }
  .neg { color: #be123c; }
  .muted { color: #64748b; font-size: 10px; }
  .empty { text-align: center; color: #64748b; padding: 12px; }
  .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; margin-top: 8px; }
  .disclaimer { margin-top: 24px; font-size: 9.5px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 10px; }
</style>
</head>
<body>
  <h1>Rapport Fiscal Belge — Année de revenus ${report.year}</h1>
  <div class="subtitle">Généré par BelgeFolio le ${escapeHtml(generatedAt)} • Régime applicable : ${report.year >= 2026 ? 'Législation belge 2026 (Plus-values 10 %, TOB, Reynders, Précompte)' : 'Législation belge 2025 (TOB, Précompte, Épargne)'}</div>

  <div class="grid">
    <div class="kpi">
      <div class="kpi-label">TOB à déclarer (MyMinfin)</div>
      <div class="kpi-value">${fmtEur(report.tob.total_manual_tob_eur)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Plus-values taxables (10 %)</div>
      <div class="kpi-value">${fmtEur(report.cgt.estimated_cgt_tax_eur)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Précompte récupérable (1437)</div>
      <div class="kpi-value">${fmtEur(report.dividends.reclaimable_withholding_eur)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Intérêts non retenus (30 %)</div>
      <div class="kpi-value">${fmtEur(report.interest_and_savings.non_regulated_due_eur)}</div>
    </div>
  </div>

  <h2>1. Taxe sur les Opérations de Bourse (TOB) — Périodes bimestrielles</h2>
  <table>
    <thead>
      <tr>
        <th>Période</th>
        <th>Échéance DivTax</th>
        <th class="num">Opérations</th>
        <th class="num">Retenue courtier BE</th>
        <th class="num">À déclarer manuellement</th>
        <th class="num">Total TOB</th>
      </tr>
    </thead>
    <tbody>${tobRows}</tbody>
  </table>

  <h2>2. Taxe sur les Plus-Values (10 %) & Taxe Reynders (30 %)</h2>
  ${
    report.cgt.applicable
      ? `<div class="box">
          <strong>Synthèse 2026 :</strong> Plus-values brutes : ${fmtEur(report.cgt.total_gross_gains_eur)} •
          Moins-values déduites : ${fmtEur(report.cgt.total_gross_losses_eur)} •
          Assiette nette : ${fmtEur(report.cgt.net_cgt_base_eur)} •
          Franchise disponible : ${fmtEur(report.cgt.total_exemption_available_eur)} (utilisée : ${fmtEur(report.cgt.exemption_used_eur)}, restante : ${fmtEur(report.cgt.exemption_remaining_eur)}) •
          Report année suivante : ${fmtEur(report.cgt.carryforward_next_year_eur)} •
          <strong>Impôt 10 % estimé : ${fmtEur(report.cgt.estimated_cgt_tax_eur)}</strong> (déjà retenu opt-in : ${fmtEur(report.cgt.already_withheld_cgt_eur)}) •
          Taxe Reynders (30 %) : ${fmtEur(report.reynders.total_tax_eur)}
        </div>`
      : `<div class="box">Pour l'année 2025, la taxe fédérale de 10 % sur les plus-values n'était pas encore en vigueur (entrée en vigueur le 01/01/2026).</div>`
  }
  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th>Actif</th>
        <th class="num">Quantité</th>
        <th class="num">Produit brut</th>
        <th class="num">Base fiscale (FIFO/Photo)</th>
        <th class="num">Reynders (30%)</th>
        <th class="num">Base CGT nette</th>
      </tr>
    </thead>
    <tbody>${cgtRows}</tbody>
  </table>

  <h2>3. Dividendes (Exonération ${fmtEur(report.dividends.exemption_limit_eur)}) & Intérêts / Épargne</h2>
  <div class="box">
    <strong>Dividendes d'actions individuelles :</strong> ${fmtEur(report.dividends.individual_stocks_gross_eur)} (ETF exclus : ${fmtEur(report.dividends.etf_funds_gross_eur)}) •
    Précompte payé : ${fmtEur(report.dividends.total_withholding_paid_eur)} •
    <strong>À récupérer (codes 1437 / 2437) : ${fmtEur(report.dividends.reclaimable_withholding_eur)}</strong> •
    Précompte étranger à déclarer : ${fmtEur(report.dividends.remaining_tax_to_declare_eur)}
  </div>
  <div class="box">
    <strong>Intérêts liquidités non réglementées (ex. Trade Republic Cash, 30 %) :</strong>
    Brut : ${fmtEur(report.interest_and_savings.non_regulated_gross_eur)} •
    Déjà retenu : ${fmtEur(report.interest_and_savings.non_regulated_withheld_eur)} •
    <strong>Solde à déclarer (30 %) : ${fmtEur(report.interest_and_savings.non_regulated_due_eur)}</strong><br/>
    <strong>Livrets d'épargne réglementés belges (exonération ${fmtEur(report.interest_and_savings.regulated_exemption_limit_eur)}) :</strong>
    Intérêts perçus : ${fmtEur(report.interest_and_savings.regulated_gross_eur)} •
    Excédent taxable (15 %) : ${fmtEur(report.interest_and_savings.regulated_taxable_excess_eur)} •
    Impôt 15 % : ${fmtEur(report.interest_and_savings.regulated_tax_15_eur)}
  </div>

  <h2>4. Comptes à l'étranger (BNB PCC & Cadre XIII) & Comptes-Titres</h2>
  <div class="box">
    ${
      report.foreign_accounts.requires_bnb_and_cadre_xiii
        ? `<strong>Déclaration requise :</strong><ul>${foreignRows}</ul>`
        : `Aucun compte étranger actif à déclarer pour l'année ${report.year}.`
    }
    <div><strong>Taxe annuelle sur les comptes-titres (0,30 % au-delà de ${fmtEur(report.securities_account_tax.threshold_eur)}) :</strong>
      Valeur actuelle : ${fmtEur(report.securities_account_tax.portfolio_value_eur)} (${report.securities_account_tax.is_above_threshold ? `Seuil dépassé — taxe estimée : ${fmtEur(report.securities_account_tax.estimated_annual_tax_eur)}` : 'Sous le seuil'})</div>
  </div>

  <div class="disclaimer">
    Document préparatoire informatif généré automatiquement selon les règles fiscales belges connues en 2025–2026 (photo 31/12/2025, FIFO post-2026, non-déductibilité légale des frais/TOB). Vérifiez toujours les montants finaux sur MyMinfin / Tax-on-web avant validation de votre déclaration.
  </div>
</body>
</html>`;
}

export function buildTaxReportCsv(report: BelgianTaxReport): string {
  const lines: string[] = [
    'Section;Date/Periode;Actif/Detail;MontantBrutEUR;BaseFiscaleEUR;TaxeTotaleEUR;TaxeAutoRetenueEUR;TaxeADeclarerEUR'
  ];

  for (const p of report.tob.periods) {
    lines.push(
      `TOB;${p.period_label};Echeance ${p.deadline_date} (${p.transactions_count} ops);;;${p.total_tob_eur.toFixed(2)};${p.auto_withheld_tob_eur.toFixed(2)};${p.manual_declaration_tob_eur.toFixed(2)}`
    );
  }
  for (const s of report.cgt.sales) {
    lines.push(
      `PlusValue;${s.date};${s.asset_name} (${s.ticker});${s.gross_proceeds_eur.toFixed(2)};${s.fiscal_cost_basis_eur.toFixed(2)};${s.cgt_taxable_base_eur.toFixed(2)};${s.is_auto_withheld ? 'OUI' : 'NON'};`
    );
  }
  lines.push(
    `SyntheseCGT;${report.year};Assiette nette apres franchise ${report.cgt.exemption_used_eur.toFixed(2)};${report.cgt.net_cgt_base_eur.toFixed(2)};;${report.cgt.estimated_cgt_tax_eur.toFixed(2)};${report.cgt.already_withheld_cgt_eur.toFixed(2)};${report.cgt.net_cgt_due_or_refund_eur.toFixed(2)}`
  );
  lines.push(
    `Dividendes;${report.year};Actions individuelles (recup codes 1437/2437);${report.dividends.individual_stocks_gross_eur.toFixed(2)};;${report.dividends.total_withholding_paid_eur.toFixed(2)};;-${report.dividends.reclaimable_withholding_eur.toFixed(2)}`
  );
  lines.push(
    `InteretsCash;${report.year};Liquidites non reglementees (30%);${report.interest_and_savings.non_regulated_gross_eur.toFixed(2)};;;${report.interest_and_savings.non_regulated_withheld_eur.toFixed(2)};${report.interest_and_savings.non_regulated_due_eur.toFixed(2)}`
  );
  lines.push(
    `EpargneReglementee;${report.year};Livret reglemente BE (15% au-dela de ${report.interest_and_savings.regulated_exemption_limit_eur});${report.interest_and_savings.regulated_gross_eur.toFixed(2)};${report.interest_and_savings.regulated_taxable_excess_eur.toFixed(2)};${report.interest_and_savings.regulated_tax_15_eur.toFixed(2)};;`
  );
  return lines.join('\n');
}

export async function exportTaxReportPdf(
  parentWindow: BrowserWindow | null,
  report: BelgianTaxReport
): Promise<{ canceled: boolean; filePath?: string }> {
  const res = await dialog.showSaveDialog(parentWindow ?? undefined as any, {
    title: `Exporter le rapport fiscal belge ${report.year} (PDF)`,
    defaultPath: `rapport-fiscal-belge-${report.year}.pdf`,
    filters: [{ name: 'Document PDF', extensions: ['pdf'] }]
  });
  if (res.canceled || !res.filePath) return { canceled: true };

  const html = buildTaxReportHtml(report);
  const hiddenWin = new BrowserWindow({
    show: false,
    webPreferences: {
      sandbox: true
    }
  });
  try {
    await hiddenWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const pdfBuffer = await hiddenWin.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 }
    });
    await writeFile(res.filePath, pdfBuffer);
    return { canceled: false, filePath: res.filePath };
  } finally {
    hiddenWin.destroy();
  }
}

export async function exportTaxReportCsv(
  parentWindow: BrowserWindow | null,
  report: BelgianTaxReport
): Promise<{ canceled: boolean; filePath?: string }> {
  const res = await dialog.showSaveDialog(parentWindow ?? undefined as any, {
    title: `Exporter le rapport fiscal belge ${report.year} (CSV)`,
    defaultPath: `rapport-fiscal-belge-${report.year}.csv`,
    filters: [{ name: 'Fichier CSV', extensions: ['csv'] }]
  });
  if (res.canceled || !res.filePath) return { canceled: true };

  const csv = '\uFEFF' + buildTaxReportCsv(report); // BOM UTF-8 pour Excel Windows & Mac
  await writeFile(res.filePath, csv, 'utf-8');
  return { canceled: false, filePath: res.filePath };
}
