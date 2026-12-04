import Papa from 'papaparse';
import { createHash } from 'crypto';
import { Account, Asset, TransactionType } from '@shared/types';
import {
  computeTobEur,
  determineTobRate,
  isAccountBelgianAtDate
} from '@shared/tax/belgianTaxEngine';

export interface ParsedTradeRepublicRow {
  external_id: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  isin?: string;
  title: string;
  quantity: number;
  unit_price: number;
  currency: string;
  gross_amount_eur: number;
  fee_eur: number;
  tob_eur: number;
  withholding_tax_eur: number;
  is_tob_auto_withheld: boolean;
  is_tax_auto_withheld: boolean;
  is_duplicate: boolean;
  matched_asset_id?: string;
  matched_ticker?: string;
  notes?: string;
}

function makeExternalId(parts: (string | number | undefined)[]): string {
  return createHash('sha256')
    .update(parts.map((p) => String(p ?? '')).join('|'))
    .digest('hex')
    .slice(0, 24);
}

function parseFrNumber(raw: unknown): number {
  if (typeof raw === 'number') return raw;
  if (!raw) return 0;
  let str = String(raw).trim().replace(/[€$£\s\u00A0]/g, '');
  // Format européen "1.234,56" -> "1234.56"
  if (str.includes(',') && str.includes('.')) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (str.includes(',')) {
    str = str.replace(',', '.');
  }
  const n = Number(str);
  return Number.isFinite(n) ? n : 0;
}

function normalizeDate(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = s.match(/^(\d{2})[./-](\d{2})[./-](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return new Date().toISOString().slice(0, 10);
}

function mapTransactionType(rawType: string, desc: string, amount: number): TransactionType {
  const combined = `${rawType} ${desc}`.toLowerCase();
  if (combined.includes('dividend') || combined.includes('dividende')) return 'DIVIDEND';
  if (combined.includes('interest') || combined.includes('intérêt') || combined.includes('zins'))
    return 'INTEREST';
  if (
    combined.includes('sell') ||
    combined.includes('vente') ||
    combined.includes('verkauf') ||
    combined.includes('ced')
  )
    return 'SELL';
  if (
    combined.includes('buy') ||
    combined.includes('achat') ||
    combined.includes('kauf') ||
    combined.includes('sparplan') ||
    combined.includes('plan d') ||
    combined.includes('savings plan') ||
    combined.includes('trade')
  ) {
    return amount > 0 && combined.includes('vente') ? 'SELL' : 'BUY';
  }
  if (combined.includes('deposit') || combined.includes('dépôt') || combined.includes('einzahlung'))
    return 'DEPOSIT';
  if (
    combined.includes('withdrawal') ||
    combined.includes('retrait') ||
    combined.includes('auszahlung')
  )
    return 'WITHDRAWAL';
  return amount < 0 ? 'BUY' : 'DEPOSIT';
}

export function parseTradeRepublicCsv(
  csvText: string,
  account: Account,
  existingAssets: Asset[],
  existingExternalIds: Set<string>
): ParsedTradeRepublicRow[] {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true
  });

  const rows: ParsedTradeRepublicRow[] = [];

  for (const r of parsed.data) {
    const keys = Object.keys(r);
    const getCol = (candidates: string[]) => {
      const k = keys.find((key) =>
        candidates.some((c) => key.toLowerCase().includes(c.toLowerCase()))
      );
      return k ? r[k] : '';
    };

    const rawDate = getCol(['date', 'datum', 'time']);
    if (!rawDate) continue;
    const date = normalizeDate(rawDate);
    const rawType = getCol(['type', 'typ', 'opération', 'operation']);
    const desc = getCol(['description', 'titre', 'name', 'note', 'asset', 'wertpapier']);
    const isinMatch = `${getCol(['isin'])} ${desc}`.match(/\b([A-Z]{2}[A-Z0-9]{9}\d)\b/);
    const isin = isinMatch ? isinMatch[1] : undefined;

    const qty = Math.abs(parseFrNumber(getCol(['quantit', 'shares', 'stück', 'qty'])));
    const price = Math.abs(parseFrNumber(getCol(['cours', 'price', 'kurs', 'unit'])));
    const rawAmount = parseFrNumber(getCol(['montant', 'amount', 'betrag', 'total', 'value']));
    const fee = Math.abs(parseFrNumber(getCol(['frais', 'fee', 'gebühr'])));
    const taxPaid = Math.abs(parseFrNumber(getCol(['impôt', 'tax', 'précompte', 'steuer'])));
    const currency = (getCol(['devise', 'currency', 'währung']) || 'EUR').trim().toUpperCase();

    const type = mapTransactionType(rawType, desc, rawAmount);
    const grossEur =
      Math.abs(rawAmount) > 0 ? Math.abs(rawAmount) : Math.round(qty * price * 100) / 100;
    const unitPrice = price > 0 ? price : qty > 0 ? Math.round((grossEur / qty) * 10000) / 10000 : grossEur;

    const matchedAsset = existingAssets.find(
      (a) =>
        (isin && a.isin?.toUpperCase() === isin) ||
        (desc && a.name.toLowerCase().includes(desc.toLowerCase().slice(0, 12)))
    );

    const isBel = isAccountBelgianAtDate(account, date);
    let tobEur = 0;
    if ((type === 'BUY' || type === 'SELL') && matchedAsset) {
      const { rate, cap } = determineTobRate(matchedAsset);
      tobEur = computeTobEur(grossEur, rate, cap);
    }

    const external_id = makeExternalId(['TR-CSV', date, type, isin || desc, qty, grossEur]);

    rows.push({
      external_id,
      date,
      type,
      isin,
      title: desc || isin || rawType || 'Opération Trade Republic',
      quantity: qty || (type === 'DIVIDEND' || type === 'INTEREST' ? 1 : 0),
      unit_price: unitPrice,
      currency,
      gross_amount_eur: grossEur,
      fee_eur: fee,
      tob_eur: tobEur,
      withholding_tax_eur: taxPaid,
      is_tob_auto_withheld: isBel && (type === 'BUY' || type === 'SELL'),
      is_tax_auto_withheld: isBel && (type === 'DIVIDEND' || type === 'INTEREST'),
      is_duplicate: existingExternalIds.has(external_id),
      matched_asset_id: matchedAsset?.id,
      matched_ticker: matchedAsset?.yahoo_ticker,
      notes: `Import Trade Republic CSV (${rawType || type})`
    });
  }

  return rows;
}

export async function parseTradeRepublicPdfBuffer(
  buffer: Buffer,
  account: Account,
  existingAssets: Asset[],
  existingExternalIds: Set<string>
): Promise<ParsedTradeRepublicRow[]> {
  // Import direct du moteur interne pour éviter le bug test-file de pdf-parse
  const pdfParse = (await import('pdf-parse/lib/pdf-parse.js')).default;
  const data = await pdfParse(buffer);
  return parseTradeRepublicPdfText(data.text || '', account, existingAssets, existingExternalIds);
}

const FRENCH_MONTHS: Record<string, string> = {
  janv: '01',
  janvier: '01',
  jan: '01',
  févr: '02',
  fevr: '02',
  février: '02',
  fevrier: '02',
  feb: '02',
  mars: '03',
  mar: '03',
  avr: '04',
  avril: '04',
  apr: '04',
  mai: '05',
  may: '05',
  juin: '06',
  jun: '06',
  juil: '07',
  juillet: '07',
  jul: '07',
  août: '08',
  aout: '08',
  aug: '08',
  sept: '09',
  septembre: '09',
  sep: '09',
  oct: '10',
  octobre: '10',
  nov: '11',
  novembre: '11',
  déc: '12',
  dec: '12',
  décembre: '12',
  decembre: '12'
};

export function parseTradeRepublicPdfText(
  text: string,
  account: Account,
  existingAssets: Asset[],
  existingExternalIds: Set<string>
): ParsedTradeRepublicRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: ParsedTradeRepublicRow[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Détection date type "14 mai 2026" ou "14.05.2026" ou "2026-05-14"
    let dateStr: string | null = null;
    const isoMatch = line.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const dmyMatch = line.match(/\b(\d{2})[./](\d{2})[./](\d{4})\b/);
    const frDateMatch = line.match(/\b(\d{1,2})\s+([a-zéû.]+)\s+(\d{4})\b/i);

    if (isoMatch) {
      dateStr = isoMatch[1];
    } else if (dmyMatch) {
      dateStr = `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
    } else if (frDateMatch) {
      const mKey = frDateMatch[2].replace('.', '').toLowerCase();
      const month = FRENCH_MONTHS[mKey];
      if (month) {
        dateStr = `${frDateMatch[3]}-${month}-${frDateMatch[1].padStart(2, '0')}`;
      }
    }

    if (!dateStr) continue;

    // Contexte sur 2 lignes autour (Trade Republic coupe souvent description/montant sur 2 lignes)
    const block = [line, lines[i + 1] || '', lines[i + 2] || ''].join(' ');
    const isinMatch = block.match(/\b([A-Z]{2}[A-Z0-9]{9}\d)\b/);
    const amountMatch = block.match(/([+-]?\s*\d[\d\s.]*,\d{2})\s*€/);
    const qtyMatch = block.match(/quantity[:\s]+([\d.,]+)|([\d.,]+)\s*(?:shares|actions|parts|titres)/i);

    const hasKeyword =
      /achat|vente|buy|sell|dividende|dividend|intérêt|interest|plan d'épargne|savings plan|sparplan/i.test(
        block
      );
    if (!hasKeyword && !isinMatch) continue;
    if (!amountMatch) continue;

    const grossEur = Math.abs(parseFrNumber(amountMatch[1]));
    if (grossEur <= 0) continue;

    const isin = isinMatch ? isinMatch[1] : undefined;
    const qty = qtyMatch ? parseFrNumber(qtyMatch[1] || qtyMatch[2]) : 1;
    const type = mapTransactionType('', block, -grossEur);
    const matchedAsset = existingAssets.find((a) => isin && a.isin?.toUpperCase() === isin);
    const isBel = isAccountBelgianAtDate(account, dateStr);
    let tobEur = 0;
    if ((type === 'BUY' || type === 'SELL') && matchedAsset) {
      const { rate, cap } = determineTobRate(matchedAsset);
      tobEur = computeTobEur(grossEur, rate, cap);
    }

    const title = isin ? matchedAsset?.name || `Titre ${isin}` : line.slice(0, 60);
    const external_id = makeExternalId(['TR-PDF', dateStr, type, isin || title, qty, grossEur]);

    rows.push({
      external_id,
      date: dateStr,
      type,
      isin,
      title,
      quantity: qty > 0 ? qty : 1,
      unit_price: qty > 0 ? Math.round((grossEur / qty) * 10000) / 10000 : grossEur,
      currency: 'EUR',
      gross_amount_eur: grossEur,
      fee_eur: type === 'BUY' || type === 'SELL' ? (/plan|sparplan/i.test(block) ? 0 : 1) : 0,
      tob_eur: tobEur,
      withholding_tax_eur: 0,
      is_tob_auto_withheld: isBel && (type === 'BUY' || type === 'SELL'),
      is_tax_auto_withheld: isBel && (type === 'DIVIDEND' || type === 'INTEREST'),
      is_duplicate: existingExternalIds.has(external_id),
      matched_asset_id: matchedAsset?.id,
      matched_ticker: matchedAsset?.yahoo_ticker,
      notes: 'Import relevé PDF Trade Republic'
    });
  }

  return rows;
}
