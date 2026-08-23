// const DB_NAME = 'MutualFundPortfolioDB';
// const DB_VERSION = 1;
// const DB_STORE_NAME = 'portfolioData';

const DB_NAME = 'mf-portfolio-db';
const DB_VERSION = 1;
const DB_STORE_NAME = 'mf-portfolio-data';

const FILTERS_STORAGE_KEY = 'mf-portfolio-storage:filters';
const FILTERS_DEFAULT = {
  pans: [],
  holdingState: ['current'],
  categories: [],
  funds: [],
  folios: [],
};


const BENCHMARKS = [
  'NIFTY_500',
  'NIFTY_50',
  'NIFTY_NEXT_50',
  'NIFTY_100',
  'NIFTY_200',

  'NIFTY_LARGEMIDCAP_250',
  'NIFTY_MIDCAP_150',
  'NIFTY_MIDCAP_100',
  'NIFTY_MIDCAP_50',

  'NIFTY_SMALLCAP_250',
  'NIFTY_SMALLCAP250_QUALITY_50',
  'NIFTY_SMALLCAP250_MOMENTUM_QUALITY_100',
  'NIFTY_SMALLCAP_50',
  'NIFTY_SMALLCAP_100',
  'NIFTY_SMALLCAP_500',

  'NIFTY500_MULTICAP_50_25_25',
  'NIFTY500_FLEXICAP_QUALITY_30',
  'NIFTY100_LOW_VOLATILITY_30',

  'NIFTY50_EQUAL_WEIGHT',
  'NIFTY50_VALUE_20',
  'NIFTY100_ALPHA_30',
  'NIFTY200_ALPHA_30',
  'NIFTY200_MOMENTUM_30',
  'NIFTY200_VALUE_30',
  'NIFTY500_EQUAL_WEIGHT',
  'NIFTY500_MOMENTUM_50',
  'NIFTY500_QUALITY_50',
  'NIFTY500_VALUE_50',
  'NIFTY_TOP_10_EQUAL_WEIGHT',
  'NIFTY_TOP_15_EQUAL_WEIGHT',
  'NIFTY_TOP_20_EQUAL_WEIGHT',
  'NIFTY_TOTAL_MARKET',
  'NIFTY_TOTAL_MARKET_MOMENTUM_QUALITY_50',
  'NIFTY_ALPHA_50',
  'NIFTY_ALPHA_LOW_VOLATILITY_30',
  'NIFTY_ALPHA_QUALITY_LOW_VOLATILITY_30',
  'NIFTY_ALPHA_QUALITY_VALUE_LOW_VOLATILITY_30',

  // NOT IMPORTANT ?
  'NIFTY100_QUALITY_30',
  'NIFTY200_QUALITY_30',
  'NIFTY500_LARGEMIDSMALL_EQUAL_CAP_WEIGHTED',
  'NIFTY500_LOW_VOLATILITY_50',
  'NIFTY500_MULTICAP_MOMENTUM_QUALITY_50',
  'NIFTY500_MULTIFACTOR_MQVLV_50',
  'NIFTY_MICROCAP_250',
  'NIFTY_MIDCAP150_MOMENTUM_50',
  'NIFTY_MIDCAP150_QUALITY_50',
  'NIFTY_MIDCAP_SELECT',
  'NIFTY_MIDSMALLCAP400_50_50',
  'NIFTY_MIDSMALLCAP400_MOMENTUM_QUALITY_100',
  'NIFTY_MIDSMALLCAP_400',
];

const CATEGORY_BENCHMARKS = {
  'Large Cap Fund': [
    'NIFTY_100',
    'NIFTY_50',
    'NIFTY_NEXT_50',
    'NIFTY100_LOW_VOLATILITY_30',
  ],
  'Large & Mid Cap Fund': [
    'NIFTY_LARGEMIDCAP_250',
    'NIFTY_200',
  ],
  'Mid Cap Fund': [
    'NIFTY_MIDCAP_150',
    'NIFTY_MIDCAP_100',
    'NIFTY_MIDCAP_50',
  ],
  'Small Cap Fund': [
    'NIFTY_SMALLCAP_250',
    'NIFTY_SMALLCAP250_QUALITY_50',
    'NIFTY_SMALLCAP250_MOMENTUM_QUALITY_100',
    'NIFTY_SMALLCAP_50',
    'NIFTY_SMALLCAP_100',
    'NIFTY_SMALLCAP_500',
  ],
  'Flexi Cap Fund': [
    'NIFTY500_MULTICAP_50_25_25',
    'NIFTY_500',
    'NIFTY_LARGEMIDCAP_250',
    'NIFTY_200',
    'NIFTY500_FLEXICAP_QUALITY_30',
  ],
  'Multi Cap Fund': [
    'NIFTY500_MULTICAP_50_25_25',
    'NIFTY_500',
    'NIFTY_LARGEMIDCAP_250',
    'NIFTY_200',
  ],
  'ELSS': [
    'NIFTY_500',
    'NIFTY_100',
  ],
  'Value Fund': [
    'NIFTY_500',
    'NIFTY_LARGEMIDCAP_250',
    'NIFTY100_LOW_VOLATILITY_30',
  ],
  'Contra Fund': [
    'NIFTY_100',
    'NIFTY100_LOW_VOLATILITY_30',
    'NIFTY_500',
  ],
  'Focused Fund': [
    'NIFTY_500',
    'NIFTY_LARGEMIDCAP_250',
    'NIFTY_200',
  ],
  'International': [], // TODO
  'Sectoral/ Thematic': [],
  'Growth': [],
  'Balanced': [],
  'Aggressive Hybrid Fund': [],
  'Multi Assets Allocation': [],
};

const CATEGORY_COLORS_RANDOM = [
  '#2bc61d',
  '#3b82f6',
  '#efd725',
  '#e89435',
  '#8b5cf6',
  '#10b9a2',
  '#f97316',
  '#e09335',
  '#e91616',
  '#06b6d4',
  '#84cc16',
  '#ec4899',
  '#14b8a6',
  '#a855f7',
  // '#6366f1',
  // '#ef4444',
  // '#10b981',
];

const CATEGORY_COLORS_FIXED = {
  'Large Cap Fund': '#2bc61d',
  'Large & Mid Cap Fund': '#3b82f6',
  'Mid Cap Fund': '#efd725',
  'Small Cap Fund': '#e89435',
  'Flexi Cap Fund': '#8b5cf6',
  'Multi Cap Fund': '#10b9a2',
  'ELSS': '#f97316',
  'International': '#e09335',
  'Sectoral/ Thematic': '#e91616',
  'Growth': '#06b6d4',
  'Value Fund': '#84cc16',
  'Balanced': '#ec4899',
  'Aggressive Hybrid Fund': '#14b8a6',
  'Multi Assets Allocation': '#a855f7',
};



export {
  FILTERS_STORAGE_KEY,
  FILTERS_DEFAULT,
  DB_NAME,
  DB_VERSION,
  DB_STORE_NAME,
  BENCHMARKS,
  CATEGORY_BENCHMARKS,
  CATEGORY_COLORS_FIXED,
  CATEGORY_COLORS_RANDOM,
};
