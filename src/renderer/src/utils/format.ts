export function formatEur(val: number, decimals = 2): string {
  return new Intl.NumberFormat('fr-BE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(Number.isFinite(val) ? val : 0);
}

export function formatPct(val: number, showPlus = true): string {
  const n = Number.isFinite(val) ? val : 0;
  const sign = showPlus && n > 0 ? '+' : '';
  return `${sign}${n.toFixed(2).replace('.', ',')} %`;
}

export function formatDateFr(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-BE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export function formatNumber(val: number, decimals = 4): string {
  return new Intl.NumberFormat('fr-BE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals
  }).format(Number.isFinite(val) ? val : 0);
}
