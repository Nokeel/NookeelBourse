import { AssetExposure } from '../types';

export interface ExposurePreset {
  keywords: string[];
  isins?: string[];
  tickers?: string[];
  countries: { label: string; weight_pct: number }[];
  sectors: { label: string; weight_pct: number }[];
}

export const SECTOR_TRANSLATIONS_FR: Record<string, string> = {
  Technology: 'Technologie',
  'Information Technology': 'Technologie',
  technology: 'Technologie',
  'Financial Services': 'Services financiers',
  Financials: 'Services financiers',
  financial_services: 'Services financiers',
  Healthcare: 'Santé',
  'Health Care': 'Santé',
  healthcare: 'Santé',
  'Consumer Cyclical': 'Consommation discrétionnaire',
  'Consumer Discretionary': 'Consommation discrétionnaire',
  consumer_cyclical: 'Consommation discrétionnaire',
  'Consumer Defensive': 'Consommation de base',
  'Consumer Staples': 'Consommation de base',
  consumer_defensive: 'Consommation de base',
  Industrials: 'Industrie',
  industrials: 'Industrie',
  'Communication Services': 'Communication',
  communication_services: 'Communication',
  Energy: 'Énergie',
  energy: 'Énergie',
  Utilities: 'Services aux collectivités',
  utilities: 'Services aux collectivités',
  'Real Estate': 'Immobilier',
  realestate: 'Immobilier',
  'Basic Materials': 'Matériaux de base',
  Materials: 'Matériaux de base',
  basic_materials: 'Matériaux de base'
};

export const COUNTRY_TRANSLATIONS_FR: Record<string, string> = {
  'United States': 'États-Unis',
  USA: 'États-Unis',
  US: 'États-Unis',
  Belgium: 'Belgique',
  BE: 'Belgique',
  France: 'France',
  FR: 'France',
  Germany: 'Allemagne',
  DE: 'Allemagne',
  'United Kingdom': 'Royaume-Uni',
  UK: 'Royaume-Uni',
  GB: 'Royaume-Uni',
  Japan: 'Japon',
  JP: 'Japon',
  Switzerland: 'Suisse',
  CH: 'Suisse',
  Netherlands: 'Pays-Bas',
  NL: 'Pays-Bas',
  Canada: 'Canada',
  CA: 'Canada',
  China: 'Chine',
  CN: 'Chine',
  Taiwan: 'Taïwan',
  TW: 'Taïwan',
  India: 'Inde',
  IN: 'Inde',
  Ireland: 'Irlande',
  IE: 'Irlande',
  Luxembourg: 'Luxembourg',
  LU: 'Luxembourg'
};

export function translateSectorFr(raw?: string | null): string {
  if (!raw) return 'Non classé';
  return SECTOR_TRANSLATIONS_FR[raw] ?? raw;
}

export function translateCountryFr(raw?: string | null): string {
  if (!raw) return 'Non classé';
  return COUNTRY_TRANSLATIONS_FR[raw] ?? raw;
}

export const UCITS_ETF_EXPOSURE_PRESETS: ExposurePreset[] = [
  {
    keywords: ['MSCI WORLD', 'CORE MSCI WORLD', 'IWDA', 'EUNL', 'SWDA', 'LCWD'],
    isins: ['IE00B4L5Y983', 'IE00B4L5YC18', 'LU1781541179'],
    tickers: ['IWDA.AS', 'EUNL.DE', 'SWDA.L', 'LCWD.PA'],
    countries: [
      { label: 'États-Unis', weight_pct: 71.5 },
      { label: 'Japon', weight_pct: 5.5 },
      { label: 'Royaume-Uni', weight_pct: 3.6 },
      { label: 'Canada', weight_pct: 3.0 },
      { label: 'France', weight_pct: 2.8 },
      { label: 'Suisse', weight_pct: 2.4 },
      { label: 'Allemagne', weight_pct: 2.2 },
      { label: 'Autres marchés développés', weight_pct: 9.0 }
    ],
    sectors: [
      { label: 'Technologie', weight_pct: 25.0 },
      { label: 'Services financiers', weight_pct: 15.8 },
      { label: 'Industrie', weight_pct: 10.9 },
      { label: 'Santé', weight_pct: 10.8 },
      { label: 'Consommation discrétionnaire', weight_pct: 10.5 },
      { label: 'Communication', weight_pct: 8.0 },
      { label: 'Consommation de base', weight_pct: 6.2 },
      { label: 'Énergie', weight_pct: 3.9 },
      { label: 'Matériaux de base', weight_pct: 3.5 },
      { label: 'Services aux collectivités', weight_pct: 2.6 },
      { label: 'Immobilier', weight_pct: 2.8 }
    ]
  },
  {
    keywords: ['FTSE ALL-WORLD', 'ALL-WORLD', 'VWCE', 'VWRL', 'FWRA', 'ACWI'],
    isins: ['IE00BK5BQT80', 'IE00B3RBWM25', 'IE000716YHJ7', 'IE00B6R52259'],
    tickers: ['VWCE.DE', 'VWCE.AS', 'VWRL.AS', 'IUSQ.DE'],
    countries: [
      { label: 'États-Unis', weight_pct: 63.5 },
      { label: 'Japon', weight_pct: 5.6 },
      { label: 'Royaume-Uni', weight_pct: 3.4 },
      { label: 'Chine', weight_pct: 2.8 },
      { label: 'Canada', weight_pct: 2.7 },
      { label: 'France', weight_pct: 2.5 },
      { label: 'Suisse', weight_pct: 2.2 },
      { label: 'Inde', weight_pct: 2.1 },
      { label: 'Taïwan', weight_pct: 2.0 },
      { label: 'Allemagne', weight_pct: 2.0 },
      { label: 'Autres', weight_pct: 11.2 }
    ],
    sectors: [
      { label: 'Technologie', weight_pct: 24.5 },
      { label: 'Services financiers', weight_pct: 16.5 },
      { label: 'Industrie', weight_pct: 10.8 },
      { label: 'Consommation discrétionnaire', weight_pct: 10.6 },
      { label: 'Santé', weight_pct: 10.3 },
      { label: 'Communication', weight_pct: 7.9 },
      { label: 'Consommation de base', weight_pct: 6.1 },
      { label: 'Énergie', weight_pct: 4.1 },
      { label: 'Matériaux de base', weight_pct: 3.8 },
      { label: 'Services aux collectivités', weight_pct: 2.7 },
      { label: 'Immobilier', weight_pct: 2.7 }
    ]
  },
  {
    keywords: ['S&P 500', 'SNP 500', 'CSPX', 'SXR8', 'VUAA', 'VUSA', 'SPY', 'VOO'],
    isins: ['IE00B5BMR087', 'IE00BFMXXD54', 'IE00B3XXRP09', 'LU0496786574'],
    tickers: ['CSPX.AS', 'SXR8.DE', 'VUAA.DE', 'VUSA.AS', 'SPY', 'VOO', '^GSPC'],
    countries: [{ label: 'États-Unis', weight_pct: 100 }],
    sectors: [
      { label: 'Technologie', weight_pct: 31.8 },
      { label: 'Services financiers', weight_pct: 13.6 },
      { label: 'Santé', weight_pct: 10.9 },
      { label: 'Consommation discrétionnaire', weight_pct: 10.4 },
      { label: 'Communication', weight_pct: 9.2 },
      { label: 'Industrie', weight_pct: 8.5 },
      { label: 'Consommation de base', weight_pct: 5.7 },
      { label: 'Énergie', weight_pct: 3.4 },
      { label: 'Services aux collectivités', weight_pct: 2.4 },
      { label: 'Immobilier', weight_pct: 2.1 },
      { label: 'Matériaux de base', weight_pct: 2.0 }
    ]
  },
  {
    keywords: ['NASDAQ', 'EQQQ', 'CNDX', 'SXRV', 'QQQ'],
    isins: ['IE00B53SZB19', 'IE0032077012'],
    tickers: ['CNDX.AS', 'SXRV.DE', 'EQQQ.DE', 'QQQ'],
    countries: [{ label: 'États-Unis', weight_pct: 97.5 }, { label: 'Autres', weight_pct: 2.5 }],
    sectors: [
      { label: 'Technologie', weight_pct: 51.0 },
      { label: 'Communication', weight_pct: 16.0 },
      { label: 'Consommation discrétionnaire', weight_pct: 13.0 },
      { label: 'Santé', weight_pct: 6.2 },
      { label: 'Consommation de base', weight_pct: 5.8 },
      { label: 'Industrie', weight_pct: 4.8 },
      { label: 'Autres', weight_pct: 3.2 }
    ]
  },
  {
    keywords: ['EURO STOXX', 'STOXX EUROPE 600', 'MEUD', 'EXSA', 'SX5E', 'CSSX5E'],
    isins: ['LU0908500753', 'DE0002635307', 'IE00B53L3W79'],
    tickers: ['MEUD.PA', 'EXSA.DE', 'CSSX5E.AS'],
    countries: [
      { label: 'France', weight_pct: 23.0 },
      { label: 'Allemagne', weight_pct: 18.5 },
      { label: 'Royaume-Uni', weight_pct: 18.0 },
      { label: 'Suisse', weight_pct: 14.5 },
      { label: 'Pays-Bas', weight_pct: 8.5 },
      { label: 'Italie', weight_pct: 4.5 },
      { label: 'Espagne', weight_pct: 4.2 },
      { label: 'Autres Europe', weight_pct: 8.8 }
    ],
    sectors: [
      { label: 'Services financiers', weight_pct: 19.5 },
      { label: 'Industrie', weight_pct: 16.8 },
      { label: 'Santé', weight_pct: 15.2 },
      { label: 'Consommation discrétionnaire', weight_pct: 10.5 },
      { label: 'Consommation de base', weight_pct: 10.2 },
      { label: 'Technologie', weight_pct: 8.4 },
      { label: 'Énergie', weight_pct: 5.6 },
      { label: 'Matériaux de base', weight_pct: 5.5 },
      { label: 'Services aux collectivités', weight_pct: 4.3 },
      { label: 'Communication', weight_pct: 4.0 }
    ]
  },
  {
    keywords: ['EMERGING', 'EMIM', 'EIMI', 'IS3N', 'PAEEM'],
    isins: ['IE00BKM4GZ66', 'IE00B4L5YC18'],
    tickers: ['EMIM.AS', 'IS3N.DE', 'EIMI.L'],
    countries: [
      { label: 'Chine', weight_pct: 26.5 },
      { label: 'Taïwan', weight_pct: 19.0 },
      { label: 'Inde', weight_pct: 18.5 },
      { label: 'Corée du Sud', weight_pct: 10.5 },
      { label: 'Brésil', weight_pct: 4.5 },
      { label: 'Autres émergents', weight_pct: 21.0 }
    ],
    sectors: [
      { label: 'Technologie', weight_pct: 24.0 },
      { label: 'Services financiers', weight_pct: 22.5 },
      { label: 'Consommation discrétionnaire', weight_pct: 13.0 },
      { label: 'Communication', weight_pct: 9.0 },
      { label: 'Industrie', weight_pct: 7.5 },
      { label: 'Matériaux de base', weight_pct: 6.5 },
      { label: 'Consommation de base', weight_pct: 5.5 },
      { label: 'Énergie', weight_pct: 5.0 },
      { label: 'Autres', weight_pct: 7.0 }
    ]
  }
];

export function matchPresetExposures(
  assetId: string,
  name: string,
  ticker: string,
  isin?: string | null
): AssetExposure[] {
  const upperName = name.toUpperCase();
  const upperTicker = ticker.toUpperCase();
  const upperIsin = (isin || '').toUpperCase();

  const match = UCITS_ETF_EXPOSURE_PRESETS.find((preset) => {
    if (upperIsin && preset.isins?.includes(upperIsin)) return true;
    if (preset.tickers?.some((t) => t.toUpperCase() === upperTicker)) return true;
    return preset.keywords.some((kw) => upperName.includes(kw));
  });

  if (!match) return [];

  return [
    ...match.countries.map((c) => ({
      asset_id: assetId,
      dimension: 'country' as const,
      label: c.label,
      weight_pct: c.weight_pct,
      source: 'preset' as const
    })),
    ...match.sectors.map((s) => ({
      asset_id: assetId,
      dimension: 'sector' as const,
      label: s.label,
      weight_pct: s.weight_pct,
      source: 'preset' as const
    }))
  ];
}
