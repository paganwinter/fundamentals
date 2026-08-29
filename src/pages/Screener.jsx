import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';

import { Chart } from '@highcharts/react';
// ESM masters share one Highcharts core instance, so highcharts-more can register the boxplot series on it.
import HighStock from 'highcharts/esm/highstock.js';
import 'highcharts/esm/highcharts-more.js';

import {
  Amt,
  Pct,
} from '../components/Utils.jsx';

import screenerStats from '../utils/screener-stats.js';
import {
  dateToStr,
  formatNumber,
  formatFundName,
  roundOff,
  getCustomCategory,
} from '../utils/utils.js';
import { BENCHMARKS } from '../utils/constants.js';

import './Screener.css';


const BASE = 'https://paganwinter.github.io/mf-data/data';
const FUNDS_URL = `${BASE}/funds-all.json`;
const NAV_URL = (code) => `${BASE}/navs/${code}.json`;
const INDEX_URL = (name) => `${BASE}/indices/${name}.json`;

const TRAILING_RETURNS_MONTHS = [1, 3, 6];
const TRAILING_RETURNS_YEARS = [1, 3, 5, 7, 10, 15];

// ⭐ ✅ 📌 🩵 💙 ♥️ 🟢 🔵 ❇️
// Text-presentation glyphs (VS15) - the emoji forms render as heavy colored boxes that
// clash with the outline ♡ / ✓ off-states; color comes from CSS instead.
const icons = {
  shortlist: '✔︎',
  favourite: '♥︎',
};

const HC_ACCENT = '#2563eb'; // the repo's --primary blue

// Theme-aware: Highcharts' default button/navigator colors ignore the app theme.
const rangeSelectorHC = (c) => ({
  enabled: true,
  selected: 10,         // index of the button active on load ('All' here)
  inputEnabled: false,  // hides the from/to date pickers
  buttons: [
    { type: 'ytd', text: 'YTD' },
    { type: 'month', count: 1, text: '1M' },
    { type: 'month', count: 3, text: '3M' },
    { type: 'month', count: 6, text: '6M' },
    { type: 'year', count: 1, text: '1Y' },
    { type: 'year', count: 3, text: '3Y' },
    { type: 'year', count: 5, text: '5Y' },
    { type: 'year', count: 7, text: '7Y' },
    { type: 'year', count: 10, text: '10Y' },
    { type: 'all', text: 'All' },
  ],
  labelStyle: { color: c.text },
  buttonTheme: {
    fill: c.bg,
    stroke: c.border,
    'stroke-width': 1,
    r: 4,
    style: { color: c.text },
    states: {
      hover: { fill: c.gridLine, style: { color: c.text } },
      select: { fill: HC_ACCENT, stroke: HC_ACCENT, style: { color: '#fff', fontWeight: '600' } },
      disabled: { style: { color: c.gray400 } },
    },
  },
});

const navigatorHC = (c) => ({
  enabled: true,
  height: 28,
  outlineColor: c.border,
  maskFill: 'rgba(37, 99, 235, 0.14)',
  series: { lineWidth: 1 },
  handles: { backgroundColor: c.bg, borderColor: c.gray400 },
  xAxis: { labels: { style: { color: c.text } }, gridLineColor: c.gridLine },
});

const {
  colorGradient,
  returnsColor,

  getNavOnOrAfter,
  getNavOnOrBefore,
  getMonthEndNavs,

  mean,
  calculateAbsReturn,
  calculateCagr,
  // calculateYearToDateReturn,
  // calculateSinceInceptionReturn,
  // calculateAnnualizedTrailingReturn,

  calculateLumpsumReturns,
  calculateSipReturns,
  calculateXirr,

  // generateRollingReturnLumpsumEntries_V0: generateRollingReturnLumpsumEntries,
  // generateRollingReturnLumpsumEntries_V1: generateRollingReturnLumpsumEntries,
  generateRollingReturnLumpsumEntries,
  generateRollingReturnSipEntries,
  calculateRollingReturnStats,

  generateMonthlyReturns,
  calculateCaptureRatios,
  calculateStandardDeviationTrailing,
  calculateRatios,
  calculateDrawdown,
} = screenerStats;



let fundNavCache = {};
let indexNavCache = {};
async function getFundNav(fundCode) {
  if (fundNavCache[fundCode]) return fundNavCache[fundCode];
  const res = await fetch(NAV_URL(fundCode));
  const data = await res.json();

  const sortedNavsMap = {};
  Object.entries(data.navs)
    .map(([date, nav]) => ({ date, nav }))
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .forEach(({ date, nav }) => {
      sortedNavsMap[date] = nav;
    });

  fundNavCache[fundCode] = sortedNavsMap;
  return sortedNavsMap;
}
async function getIndexNav(index) {
  if (indexNavCache[index]) return indexNavCache[index];
  const res = await fetch(INDEX_URL(index));
  const data = await res.json();

  // Index files use { tris: { "YYYY-MM-DD": { tri: number } } }, not { navs: ... }
  // const navs = data.navs
  //   ?? Object.fromEntries(Object.entries(data.tris || {}).filter(([, v]) => v.tri != null).map(([d, v]) => [d, v.tri]));
  const sortedNavsMap = {};
  Object.entries(data.tris)
    .map(([date, item]) => ({ date, nav: item.tri }))
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .forEach(({ date, nav }) => {
      sortedNavsMap[date] = nav;
    });

  indexNavCache[index] = sortedNavsMap;
  return sortedNavsMap;
}
function toNavsSorted(navsMap) {
  return Object.entries(navsMap).map(([date, nav]) => ({ date: new Date(date), nav })).sort((a, b) => a.date - b.date);
}


function subtractMonths(date, months) {
  const result = new Date(date);
  const month = result.getMonth();
  result.setMonth(month - months);
  // If the month skipped ahead due to day mismatch, set to last day of previous month
  if (result.getMonth() === month) {
    result.setDate(0);
  }

  return result;
}
function subtractYears(date, years) {
  const result = new Date(date);
  result.setFullYear(result.getFullYear() - years);
  return result;
}
function getLastMonthEndDate() {
  const today = new Date();
  return dateToStr(new Date(today.getFullYear(), today.getMonth(), 0)); // last day of previous (complete) month
}



function logTime(label, startTime) {
  console.log(`${label}:`, (new Date() - startTime) / 1000, 'sec');
}


function processFund(fund) {
  // console.log(fund);
  const {
    amc,
    schemeCode,
    schemeName,
    categoryRaw,
    categoryFull,
    navCount,
    navOldestDate,
    navLatestDate,
    isinDivReinvestment,
    isinGrowth,
  } = fund;

  // const assetClass = categoryFull.split(' - ')[0];
  // const categoryShort = categoryFull.split(' - ')[1] ?? categoryFull.split(' - ')[0];
  const customCategory = getCustomCategory(fund);

  // const equity = assetClass.match(/equity/i) || assetClass.match(/elss/i) || assetClass.match(/Fund of Funds/i);
  // const etf = categoryFull.match(/etf/i);
  // const index = categoryFull.match(/index/i);

  const growth = !!schemeName.match(/growth/i);
  const dividend = !!schemeName.match(/idcw|dividend|Income Distribution CUM Capital Withdrawal/i); 

  const regular = !!schemeName.match(/regular/i); 
  const direct = !!schemeName.match(/direct/i);
  const planType = regular ? 'regular' : direct ? 'direct' : null;

  const benchmark = 'TODO';

  const age =  (new Date() - new Date(navOldestDate)) / (365.25 * 24 * 60 * 60 * 1000); // in years
  // const age = (new Date().getTime() - new Date(oldestNavDate).getTime()) / msInYear;
  const ageYears = Math.floor(age);
  const ageMonths = Math.floor((age - ageYears) * 12);

  return {
    amc,
    name: schemeName,
    amfiCode: schemeCode,
    isinDivReinvestment,
    isinGrowth,
    oldestNavDate: navOldestDate,
    latestNavDate: navLatestDate,
    navCount,
    age,
    ageYears,
    ageMonths,

    categoryFull,
    amfiCategory: categoryFull,
    customCategory: customCategory.key,
    category: categoryFull,
    // assetClass,
    // categoryShort,
    // etf,
    // index,

    growth,
    dividend,

    regular,
    direct,
    // planType,

    // benchmark,
  };
}




function CheckboxGroup(props) {
  let { options, values, onChange, onlyOne = false, showClear = true } = props;

  // const [selectedValues, setSelectedValues] = useState([]);

  const handleCheckboxChange = (event) => {
    const { value, checked } = event.target;
    if (onlyOne) {
      // Unchecking the active one clears the selection (nothing plotted until picked).
      onChange(checked ? [value] : []);
    } else {
      if (checked) {
        // Add the item if checked
        onChange([...values, value]);
      } else {
        // Remove the item if unchecked
        onChange(values.filter((item) => item !== value));
      }
    }
  };

  // const containerStyle = {
  //   display: 'flex',
  //   flexDirection: direction,
  //   gap: direction === 'row' ? '16px' : '8px',
  //   marginTop: label ? '8px' : '0px',
  // };

  return (<>
    <span className="scr-chips">
      {showClear && <button onClick={() => { onChange([]); }}>Clear</button>}
      {options.map((option, i) => {
        const isChecked = values.includes(option.value);
        return (<React.Fragment key={i}>
          <label key={option.value} title={option.title}>
            <input
              type="checkbox"
              value={option.value}
              checked={isChecked}
              onChange={handleCheckboxChange}
            />
            <span>{option.label}</span>
          </label>
        </React.Fragment>);
      })}
    </span>
    {/* {error && <p style={{ color: 'red', fontSize: '0.85rem', marginTop: '4px' }}>{error}</p>} */}
  </>);
}


// Textbook definitions surfaced as tooltips on labels and column headers.
const DEFS = {
  rolling: 'Rolling returns: the return over EVERY possible N-year window in the period (rolled forward daily), not one fixed start-to-end. Shows consistency and removes start-date luck.',
  trailing: 'Trailing return: point-to-point return from exactly N ago to the latest NAV. Annualised (CAGR) for periods over a year.',
  trailingSip: 'XIRR of a monthly SIP started N years ago and held to the latest NAV.',
  annual: 'Calendar-year return: 31 Dec to 31 Dec.',
  ytd: 'Year-to-date: return from 31 Dec of last year to the latest NAV.',
  lifetime: 'CAGR from the fund’s first available NAV to the latest.',
  customLumpsum: 'CAGR and final value of a one-time investment on your chosen buy/sell dates (Personalise).',
  customSip: 'XIRR and final value of your monthly SIP over your chosen dates (Personalise). XIRR = internal rate of return for irregular cashflows, the standard measure for SIPs.',
  std: 'Standard deviation: how widely returns swing around their average (total volatility). Lower = steadier.',
  alpha: 'Alpha: return above what the fund’s beta says it should earn given the benchmark’s move (CAPM excess return). Positive = the fund added value. Higher is better.',
  beta: 'Beta: sensitivity to the benchmark. 1 moves in line with it, above 1 amplifies its moves, below 1 dampens them.',
  sharpe: 'Sharpe ratio: (return − risk-free rate) ÷ standard deviation. Return earned per unit of total risk. Higher is better.',
  sortino: 'Sortino ratio: like Sharpe but divides by downside deviation only, so upside swings aren’t penalised. Higher is better.',
  rsquared: 'R-squared: how much of the fund’s movement is explained by the benchmark (0–100). High = index-like, low = independent of the benchmark.',
  capture: 'Capture ratio: upside capture ÷ downside capture. Upside = % of benchmark gains kept in rising months; downside = % of benchmark losses taken in falling ones. Above 1 = gains more than it loses vs the index.',
  maxdd: 'Max drawdown: the deepest peak-to-trough fall in the period, and how long it lasted. Smaller is better.',
  benchmark: 'Index used as the reference for alpha, beta, R², capture ratios and outperformance stats.',
  vintage: 'Keep only funds whose NAV history starts on or before this date — i.e. funds at least this old.',
  // rolling-stat columns
  rrAvg: 'Mean of all rolling-window returns.',
  rrMedian: 'Middle value of all rolling-window returns — the typical outcome, robust to outliers.',
  rrMin: 'Worst single rolling window.',
  rrMax: 'Best single rolling window.',
  rrRange: 'Max − min across windows. Smaller = more consistent.',
  rrP25: '25% of windows returned less than this.',
  rrP75: '75% of windows returned less than this.',
  rrIqr: 'P75 − P25: spread of the middle half of outcomes. Smaller = more consistent.',
  rrStd: 'Standard deviation across windows — consistency of outcomes.',
  rrNegRate: '% of rolling windows that ended with a negative return.',
  rrOutperf: '% of rolling windows that beat the benchmark over the same window.',
  rrCount: 'Number of rolling windows measured.',
};

// Tooltips for the column-group toggles in Visualise.
const GROUP_TIPS = {
  trailing_short: 'Short-horizon point-to-point returns: 1 day, 1 week, 1/3/6 months back from the latest NAV.',
  trailing_long: 'Longer trailing returns: YTD, lifetime, and N-year CAGRs plus N-year SIP XIRRs.',
  annual: 'Calendar-year returns — each column is one year, 31 Dec to 31 Dec.',
  custom: 'Your Personalise scenario: the custom lumpsum CAGR and custom SIP XIRR columns.',
  rolling_lumpsum: 'Rolling lumpsum returns — CAGR over every possible N-year window, rolled daily. Shows consistency, not start-date luck.',
  rolling_sip: 'Rolling SIP returns — XIRR of a monthly SIP over every possible N-year window.',
  ratios: 'Risk & ratio columns: capture ratio, std dev, beta, R², alpha, Sharpe, Sortino, max drawdown.',
};

const COLUMN_TIPS = [
  ['ret_trail_sip', DEFS.trailingSip],
  ['ret_trail', DEFS.trailing],
  ['ret_annual', DEFS.annual],
  ['ret_lifetime', DEFS.lifetime],
  ['ret_ytd', DEFS.ytd],
  ['ret_cust_lump', DEFS.customLumpsum],
  ['ret_cust_sip', DEFS.customSip],
  ['capture_ratio', DEFS.capture],
  ['std_', DEFS.std],
  ['beta_', DEFS.beta],
  ['rsquared_', DEFS.rsquared],
  ['alpha_', DEFS.alpha],
  ['sharpe_', DEFS.sharpe],
  ['sortino_', DEFS.sortino],
  ['max_dd', DEFS.maxdd],
];
const RR_STAT_TIPS = {
  avg: DEFS.rrAvg, median: DEFS.rrMedian, min: DEFS.rrMin, max: DEFS.rrMax,
  range: DEFS.rrRange, p25: DEFS.rrP25, p75: DEFS.rrP75, iqr: DEFS.rrIqr,
  std: DEFS.rrStd, negativeRate: DEFS.rrNegRate, bmOutperfRate: DEFS.rrOutperf, count: DEFS.rrCount,
};
function columnTip(id) {
  if (id.startsWith('rr_')) {
    const stat = Object.keys(RR_STAT_TIPS).find(key => id.endsWith(`_${key}`) || id.endsWith(key));
    return stat ? `${RR_STAT_TIPS[stat]}\n\n${DEFS.rolling}` : DEFS.rolling;
  }
  const hit = COLUMN_TIPS.find(([prefix]) => id.startsWith(prefix));
  return hit ? hit[1] : undefined;
}


// Heat map cell color: diverge around the cohort AVERAGE - green above it, red below
// (direction-aware; `rel` and `center` are both 0..1 with 1 = best). Alpha colors read
// correctly over both themes, so cell text keeps the theme color.
function heatColor(rel, center) {
  if (!Number.isFinite(rel) || !Number.isFinite(center)) return undefined;
  const up = rel >= center;
  const span = up ? (1 - center) : center;
  const t = span > 0 ? Math.min(1, Math.abs(rel - center) / span) : 0;
  const alpha = 0.05 + t * 0.4;
  return up ? `rgba(16, 185, 129, ${alpha.toFixed(3)})` : `rgba(239, 68, 68, ${alpha.toFixed(3)})`;
}

function Section({ title, hint, defaultOpen = false, summary, id, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details id={id} className="scr-section" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary title={hint}>
        {title}
        {!open && summary && <span className="scr-sum">{summary}</span>}
      </summary>
      <div className="scr-section-body">{children}</div>
    </details>
  );
}

// Drag handle between the rails; width is written straight to the aside and remembered.
const STORAGE_KEY_RAIL_WIDTH = 'mf-screener-storage:railWidth';
function RailResizer({ railRef }) {
  const onPointerDown = (e) => {
    e.preventDefault();
    const rail = railRef.current;
    if (!rail) return;
    const startX = e.clientX;
    const startWidth = rail.getBoundingClientRect().width;
    const move = (ev) => {
      const width = Math.min(560, Math.max(240, startWidth + ev.clientX - startX));
      rail.style.width = `${width}px`;
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      try { localStorage.setItem(STORAGE_KEY_RAIL_WIDTH, rail.style.width); } catch { /* ignore */ }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return <div className="scr-resizer" onPointerDown={onPointerDown} />;
}

// Collapsible sub-section inside a Section - shows a one-line recap when closed.
function SubSection({ title, tip, summary, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details className="scr-subsec" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>
        <span className={tip ? 'tip' : undefined} title={tip}>{title}</span>
        {!open && summary && <span className="scr-sum">{summary}</span>}
      </summary>
      <div className="scr-sub">{children}</div>
    </details>
  );
}

function Field({ label, tip, action, children }) {
  return (
    <div className="scr-field">
      <span className="scr-label">
        <span className={tip ? 'tip' : undefined} title={tip}>{label}</span>
        {action}
      </span>
      {children}
    </div>
  );
}

function RadioChips({ name, options, value, onChange }) {
  return (
    <div className="scr-chips">
      {options.map(option => (
        <label key={option.value}>
          <input type="radio" name={name} checked={value === option.value} onChange={() => onChange(option.value)} />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );
}

// One fund's two-line label: mark buttons + name, then code + age. Used in the table and the
// pre-calculate category blocks.
function FundLabel({ info, favourites, shortlist, toggleFavourites, toggleShortlist }) {
  const code = info.amfiCode;
  const isFav = favourites.has(code);
  const isShort = shortlist.has(code);
  return (<>
    <div>
      <button className={`scr-mark ${isFav ? 'fav-on' : 'off'}`} onClick={() => toggleFavourites(code)}
        title={isFav ? 'Favourited — click to remove' : 'Add to favourites (favourites can be charted)'}>{isFav ? icons.favourite : '♡'}</button>
      <button className={`scr-mark ${isShort ? 'short-on' : 'off'}`} onClick={() => toggleShortlist(code)}
        title={isShort ? 'Shortlisted — click to remove' : 'Add to shortlist'}>{isShort ? icons.shortlist : '✓'}</button>
      <span>{formatFundName(info.name)}</span>
    </div>
    <div className="scr-fund-meta">
      <span>{code}</span> <span>({info.ageYears}Y {info.ageMonths}M)</span>
    </div>
  </>);
}

// Fixed-height list of saved funds; fills up as you shortlist/favourite in the table.
// Removing here strikes the row with an undo link for a few seconds, then it disappears.
function SavedFundsPanel({ allFunds, shortlist, favourites, toggleShortlist, toggleFavourites }) {
  const [tab, setTab] = useState('shortlist');
  const [removed, setRemoved] = useState([]); // [{ code, list }]

  const codes = tab === 'shortlist' ? shortlist : favourites;
  const toggle = tab === 'shortlist' ? toggleShortlist : toggleFavourites;
  const removedCodes = new Set(removed.filter(r => r.list === tab).map(r => r.code));
  const funds = allFunds.filter(f => codes.has(f.amfiCode) || removedCodes.has(f.amfiCode));

  const remove = (code) => {
    const list = tab;
    toggle(code);
    setRemoved(prev => [...prev, { code, list }]);
    setTimeout(() => setRemoved(prev => prev.filter(r => !(r.code === code && r.list === list))), 6000);
  };
  const undo = (code) => {
    toggle(code);
    setRemoved(prev => prev.filter(r => !(r.code === code && r.list === tab)));
  };

  return (
    <div className="scr-saved">
      <div className="scr-saved-tabs">
        <button className={`scr-tab scr-tab--sm ${tab === 'shortlist' ? 'active' : ''}`} onClick={() => setTab('shortlist')}>Shortlist ({shortlist.size})</button>
        <button className={`scr-tab scr-tab--sm ${tab === 'favourites' ? 'active' : ''}`} onClick={() => setTab('favourites')}>Favourites ({favourites.size})</button>
      </div>
      <div className="scr-saved-list">
        {funds.length === 0 && <div className="scr-saved-empty">
          {tab === 'shortlist' ? 'Nothing shortlisted yet — tick funds in the table' : 'No favourites yet — heart funds in the table'}
        </div>}
        {funds.map(fund => {
          const isRemoved = removedCodes.has(fund.amfiCode);
          return (
            <div key={fund.amfiCode} className={`scr-saved-item ${isRemoved ? 'removed' : ''}`} title={fund.name}>
              <span className="scr-saved-dot" style={{ background: fundColor(fund) }} />
              <span className="scr-saved-name">{formatFundName(fund.name)}</span>
              {isRemoved
                ? <button className="scr-saved-undo" onClick={() => undo(fund.amfiCode)}>undo</button>
                : <button className="scr-saved-x" title={`Remove from ${tab}`} onClick={() => remove(fund.amfiCode)}>✕</button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}



// #region CHARTS
// const CHART_COLORS = ['#FF5733', '#33FF57', '#3357FF', '#F3FF33', '#FF33F3'];
// const CHART_COLORS = ['#2563eb', '#16a34a', '#dc2626', '#d97706', '#7c3aed', '#0891b2', '#0d9488', '#e11d48', '#ea580c', '#6366f1', '#FF33F3'];

// const CHART_COLORS = [ // low contrast
//   '#e41a1c', '#377eb8', '#4daf4a', '#984ea3', '#ff7f00',
//   '#ffff33', '#a65628', '#f781bf', '#999999', '#66c2a5',
//   '#fc8d62', '#8da0cb', '#e78ac3', '#a6d854', '#ffd92f', '#e5c494', '#b3b3b3',
// ];
// const CHART_COLORS = [ // low contrast
//   '#003a7d', '#377eb8', '#4daf4a', '#984ea3', '#ff7f00',
//   '#ffff33', '#a65628', '#f781bf', '#999999', '#66c2a5',
//   '#fc8d62', '#8da0cb', '#e78ac3', '#a6d854', '#ffd92f', '#e5c494', '#b3b3b3',
// ];

// const CHART_COLORS = [
//   '#3f51b5', '#4caf50', '#c62828', '#ff9800', '#9c27b0',
//   '#29b6f6', '#009688', '#f44336', '#795548', '#3f51b5',
//   '#673ab7', '#607d8b', '#006064',
// ];
// const CHART_COLORS = [ // https://www.simplifiedsciencepublishing.com/resources/best-color-palettes-for-scientific-figures-and-data-visualizations
//   '#003a7d', '#008dff', '#ff73b6', '#c701ff', '#4ecb8d',
//   '#ff9d3a', '#f4a022', '#d83034', '#7e4794', '#59a89c',
//   '#36b700', '#9d2c00', '#0b81a2',
// ];
// Heavier, deeper hues - readable lines on both themes without the neon glare.
const CHART_COLORS = [
  '#b91c1c', '#1d4ed8', '#047857', '#7c3aed', '#b45309',
  '#0e7490', '#be185d', '#4d7c0f', '#6d28d9', '#c2410c',
  '#0f766e', '#a21caf', '#92400e',
];
function stringToColor(str, customColorPalette) {
  const colorPalette = customColorPalette ?? CHART_COLORS; // Use provided palette or default palette
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    // Simple polynomial rolling hash
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  // Ensure the index is positive and within bounds
  const index = Math.abs(hash) % colorPalette.length;
  return colorPalette[index];
}
function getHCColors(isDark) {
  return isDark ? {
    bg: '#0f1117', text: '#c9c5d0', border: '#2a2835',
    gridLine: '#2a2835', gray400: '#6b6880',
  } : {
    bg: '#ffffff', text: '#6b6375', border: '#e5e4e7',
    gridLine: '#e5e4e7', gray400: '#9ca3af',
  };
}
function fundColor(fund) {
  if (fund.name) return stringToColor(fund.name.split(' ')[0]);
  return null;
}
function useIsDark() {
  const [isDark, setIsDark] = useState(() =>
    document.documentElement.getAttribute('data-theme') === 'dark',
  );
  useEffect(() => {
    const obs = new MutationObserver(() =>
      setIsDark(document.documentElement.getAttribute('data-theme') === 'dark'),
    );
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return isDark;
}
const toTs = dateStr => new Date(dateStr).getTime();

// A trimmed, ample set of window-year choices; any already-saved selection outside it stays visible.
const YEAR_OPTIONS = [1, 2, 3, 5, 7, 10, 15];
const yearOptionsWith = (selected = []) => [...new Set([...YEAR_OPTIONS, ...selected.filter(Number.isFinite)])].sort((a, b) => a - b);

// How-to-read definitions for the distribution/box-plot visuals (surfaced as tooltips).
const CHART_DEFS = {
  distribution: 'Takes every rolling window\'s return and buckets it into ranges, showing how often each outcome happened. Tall where outcomes cluster; a wide spread means inconsistent results.',
  histogram: 'Counts how many rolling windows landed in each return bucket. Tall bars = common outcomes. A narrow cluster means consistent returns; bars far left are windows that lost money.',
  smooth: 'The same histogram drawn as a smooth curve — easier to compare several funds\' shapes on one chart. Peaks = typical outcomes, width = consistency.',
  cumulative: 'For each return level: what share of rolling windows earned THAT MUCH OR LESS. Read it like a report card — where a curve crosses 50% is that fund\'s median; a steeper curve = more consistent; a curve sitting further RIGHT beats the other at every percentile. Where it crosses 0% return tells you how often the fund lost money.',
  boxplot: 'Five-number summary of all rolling windows. The box is the middle half of outcomes (P25 to P75), the line inside is the median, whiskers reach the best and worst single windows. Higher box = better returns; shorter box = more consistent.',
};

const DIST_MODES = [
  { id: 'column', label: 'Histogram (columns)', tip: CHART_DEFS.histogram, seriesType: 'column', cumulative: false },
  { id: 'spline', label: 'Histogram (smooth)', tip: CHART_DEFS.smooth, seriesType: 'spline', cumulative: false },
  { id: 'cumulative', label: 'Cumulative frequency', tip: CHART_DEFS.cumulative, seriesType: 'spline', cumulative: true },
];

const STORAGE_KEY_FILTERS = 'mf-screener-storage:filters';
const STORAGE_KEY_OPTIONS_INPUTS = 'mf-screener-storage:inputOptions';
const STORAGE_KEY_OPTIONS_CHARTS = 'mf-screener-storage:chartOptions';
const STORAGE_KEY_SHORTLIST = 'mf-screener-storage:shortlist';
const STORAGE_KEY_SHORTLIST_LEGACY = 'mf-screener-storage:shortlist-'; // old key had a stray hyphen
const STORAGE_KEY_FAVORITES = 'mf-screener-storage:favorites';
const STORAGE_KEY_BENCHMARK = 'mf-screener-storage:benchmark';

const CHART_DEFAULTS = {
  type: 'lumpsum',
  windowYears: 5,
  // rollingStartDate: '2015-01-01',
  relative: false,
  bucketSize: 3,
  // Both start unselected - nothing plots until the user picks, and picking means reading the tooltip.
  distMode: null,
  metricsToShow: [],
};

// Kept separate from `optionsInput` so changing a chart control never re-renders the funds table.
function useChartOptions() {
  const [options, setOptions] = useState(() => {
    try { return { ...CHART_DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY_OPTIONS_CHARTS) || '{}') }; }
    catch { return CHART_DEFAULTS; }
  });
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_OPTIONS_CHARTS, JSON.stringify(options));
  }, [options]);
  const setOption = useCallback((key, value) => setOptions(prev => ({ ...prev, [key]: value })), []);
  return [options, setOption];
}

// Lumpsum entries are { sellDate, cagr }, SIP entries are { endDate, xirr } - normalise both.
const rrDate = entry => dateToStr(entry.endDate);
const rrValue = entry => entry.returns;

function generateRollingReturnEntries({ type, navsMap, startDate, endDate, years, sipAmount }) {
  const navsSorted = toNavsSorted(navsMap);
  return type === 'sip'
    ? generateRollingReturnSipEntries({ navsMap, navsSorted, frequency: 'daily', startDate, endDate, sipAmount, years })
    : generateRollingReturnLumpsumEntries({ navsMap, navsSorted, frequency: 'daily', startDate, endDate, years });
}

// Merges every series onto one date axis. Values stay absolute - the line chart applies `relative` itself,
// so toggling it never invalidates this.
function buildRollingReturnsChartData({ entriesByKey, seriesMeta }) {
  const benchPoints = (entriesByKey.benchmark ?? []).map(e => ({ date: rrDate(e), value: rrValue(e), startDate: e.startDate })).sort((a, b) => a.date.localeCompare(b.date));
  const fundValues = seriesMeta
    .filter(s => s.key !== 'benchmark')
    .map(s => ({ key: s.key, entries: new Map((entriesByKey[s.key] ?? []).map(e => [rrDate(e), e])) }));

  const dates = [...new Set([
    ...fundValues.flatMap(f => [...f.entries.keys()]),
    ...benchPoints.map(p => p.date),
  ])].sort();

  // Fund and benchmark windows rarely end on the same day, so carry the last known benchmark value forward.
  let bi = -1;
  return dates.map(date => {
    while (bi + 1 < benchPoints.length && benchPoints[bi + 1].date <= date) bi++;
    const point = { date, benchmark: bi >= 0 ? benchPoints[bi].value : null };
    fundValues.forEach(f => {
      const entry = f.entries.get(date);
      point[f.key] = entry ? rrValue(entry) : null;
      // Every series shares the same window length, so any one buy date labels the whole point.
      if (entry && !point.startDate) point.startDate = entry.startDate;
    });
    point.startDate ??= bi >= 0 ? benchPoints[bi].startDate : null;
    return point;
  });
}

// Buckets the raw entries rather than the line chart's merged points, so the forward-filled benchmark
// values aren't counted once per fund date.
function buildDistribution({ entriesByKey, seriesMeta, bucketSize, cumulative }) {
  // Bucket by integer index (anchored at 0) - multiplying back out only for labels avoids float drift.
  let minIdx = Infinity;
  let maxIdx = -Infinity;
  const countsByKey = new Map();
  seriesMeta.forEach(({ key }) => {
    const counts = new Map();
    (entriesByKey[key] ?? []).forEach(entry => {
      const value = rrValue(entry);
      if (!Number.isFinite(value)) return;
      const idx = Math.floor(value / bucketSize);
      counts.set(idx, (counts.get(idx) ?? 0) + 1);
      if (idx < minIdx) minIdx = idx;
      if (idx > maxIdx) maxIdx = idx;
    });
    countsByKey.set(key, counts);
  });

  if (minIdx === Infinity) return { categories: [], series: [] };

  const bucketIdxs = [];
  for (let i = minIdx; i <= maxIdx; i++) bucketIdxs.push(i);

  return {
    categories: bucketIdxs.map(i => `${i * bucketSize} to ${(i + 1) * bucketSize}`),
    series: seriesMeta.map(({ key, name, color, dashStyle }) => {
      const counts = countsByKey.get(key);
      const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
      let running = 0;
      return {
        name,
        color,
        dashStyle,
        lineWidth: 2,
        marker: { enabled: false },
        data: bucketIdxs.map(i => {
          const pct = total ? ((counts.get(i) ?? 0) / total) * 100 : 0;
          running += pct;
          return cumulative ? running : pct;
        }),
      };
    }),
  };
}

// Highcharts boxplot point order: low, q1, median, q3, high.
const BOX_PLOT_STATS = ['min', 'p25', 'median', 'p75', 'max'];

function buildBoxPlotSeries({ entriesByKey, seriesMeta }) {
  return seriesMeta.map(({ key, name, color }) => {
    const entries = entriesByKey[key] ?? [];
    const stats = entries.length ? calculateRollingReturnStats({ fundReturns: entries, benchmarkReturns: [] }) : {};
    const values = BOX_PLOT_STATS.map(stat => stats[stat]);
    return {
      name,
      color,
      // A partially-null boxplot point makes Highcharts throw, so drop the whole point.
      data: [values.every(Number.isFinite) ? values : null],
    };
  });
}

function RollingReturnsLineChart({ data, seriesMeta, relative }) {
  const isDark = useIsDark();

  const options = useMemo(() => {
    const c = getHCColors(isDark);
    const series = seriesMeta.map(({ key, name, color, dashStyle }) => ({
      type: 'line', name, color, dashStyle,
      data: data.map(pt => {
        const value = pt[key];
        if (!relative) return [toTs(pt.date), value ?? null];
        // The benchmark is its own baseline, so relative mode flattens it to zero.
        if (key === 'benchmark') return [toTs(pt.date), value == null ? null : 0];
        return [toTs(pt.date), value == null || pt.benchmark == null ? null : value - pt.benchmark];
      }),
      lineWidth: 2, marker: { enabled: false }, animation: false, connectNulls: true,
    }));

    // Looked up in the tooltip so the series can stay as cheap [x, y] arrays.
    const buyDateByTs = new Map(data.map(pt => [toTs(pt.date), pt.startDate]));

    return {
      chart: { height: 500, backgroundColor: c.bg, style: { fontFamily: 'inherit' }, animation: false, zooming: { mouseWheel: { enabled: false } } },
      title: { text: '' },
      credits: { enabled: false },
      rangeSelector: rangeSelectorHC(c),
      scrollbar: { enabled: false },
      navigator: navigatorHC(c),
      xAxis: {
        type: 'datetime',
        dateTimeLabelFormats: { month: '%b %Y', year: '%Y' },
        labels: { style: { fontSize: '11px', color: c.text } },
        lineColor: c.border, tickLength: 0,
        gridLineWidth: 1, gridLineDashStyle: 'Dash', gridLineColor: c.gridLine,
      },
      yAxis: {
        // align left = outside the plot; Highstock's default draws the labels over the series
        labels: { align: 'left', formatter() { return `${this.value.toFixed(0)}%`; }, style: { fontSize: '11px', color: c.text } },
        gridLineColor: c.gridLine, gridLineDashStyle: 'Dash',
        plotLines: [{ value: 0, color: c.gray400, width: 1.2, dashStyle: 'ShortDot' }],
        title: { text: '' },
      },
      tooltip: {
        useHTML: true, shared: true,
        backgroundColor: c.bg, borderColor: c.border, borderRadius: 6,
        style: { fontSize: '12px', color: c.text },
        formatter() {
          const sellDate = this.x ? dateToStr(new Date(this.x)) : '';
          const buyDate = buyDateByTs.get(this.x);
          let html = `<div style="margin-bottom:6px;font-weight:600">${buyDate ? `${buyDate} → ${sellDate}` : sellDate}</div>`;
          this.points?.forEach(pt => {
            if (pt.y != null) html += `<div style="display:flex;justify-content:space-between;gap:14px;margin-bottom:2px"><span style="color:${pt.color}">${pt.series.name}</span><strong>${pt.y.toFixed(2)}%</strong></div>`;
          });
          return html;
        },
      },
      legend: { enabled: true, itemStyle: { color: c.text, fontWeight: 'normal', fontSize: '11px' } },
      series,
    };
  }, [data, seriesMeta, relative, isDark]);

  if (!data.length || !seriesMeta.length) return <div style={{ padding: 24, color: 'var(--gray-500)' }}>No data — save funds (♡ / ✓) or adjust dates</div>;
  return <Chart highcharts={HighStock} chartConstructor="stockChart" options={options} />;
}


function RollingReturnsDistributionChart({ entriesByKey, seriesMeta, bucketSize, distMode }) {
  const isDark = useIsDark();

  const options = useMemo(() => {
    const c = getHCColors(isDark);
    const mode = DIST_MODES.find(m => m.id === distMode) ?? DIST_MODES[0];
    const { categories, series } = buildDistribution({ entriesByKey, seriesMeta, bucketSize, cumulative: mode.cumulative });
    return {
      chart: { type: mode.seriesType, height: 400, backgroundColor: c.bg, style: { fontFamily: 'inherit' }, animation: false },
      title: { text: '' },
      credits: { enabled: false },
      xAxis: {
        categories,
        labels: { style: { fontSize: '11px', color: c.text } },
        lineColor: c.border, tickLength: 0,
        title: { text: '' },
      },
      yAxis: {
        labels: { formatter() { return `${this.value.toFixed(0)}%`; }, style: { fontSize: '11px', color: c.text } },
        gridLineColor: c.gridLine, gridLineDashStyle: 'Dash',
        max: mode.cumulative ? 100 : undefined,
        title: { text: '' },
      },
      tooltip: {
        useHTML: true, shared: true,
        backgroundColor: c.bg, borderColor: c.border, borderRadius: 6,
        style: { fontSize: '12px', color: c.text },
        formatter() {
          let html = `<div style="margin-bottom:6px;font-weight:600">Returns: ${this.x}%</div>`;
          this.points?.forEach(pt => {
            html += `<div style="display:flex;justify-content:space-between;gap:14px;margin-bottom:2px"><span style="color:${pt.color}">${pt.series.name}</span><strong>${pt.y.toFixed(1)}%</strong></div>`;
          });
          return html;
        },
      },
      legend: { enabled: true, itemStyle: { color: c.text, fontWeight: 'normal', fontSize: '11px' } },
      plotOptions: { series: { animation: false }, column: { borderWidth: 0, groupPadding: 0.08 } },
      series,
    };
  }, [entriesByKey, seriesMeta, bucketSize, distMode, isDark]);

  if (!seriesMeta.length || !options.series.length) return <div style={{ padding: 24, color: 'var(--gray-500)' }}>No data</div>;
  return <Chart highcharts={HighStock} options={options} />;
}


function RollingReturnsBoxPlot({ entriesByKey, seriesMeta, windowYears }) {
  const isDark = useIsDark();

  const options = useMemo(() => {
    const c = getHCColors(isDark);
    return {
      chart: { type: 'boxplot', height: 400, backgroundColor: c.bg, style: { fontFamily: 'inherit' }, animation: false },
      title: { text: '' },
      credits: { enabled: false },
      xAxis: {
        categories: [`${windowYears}Y rolling`],
        labels: { style: { fontSize: '11px', color: c.text } },
        lineColor: c.border, tickLength: 0,
        title: { text: '' },
      },
      yAxis: {
        labels: { formatter() { return `${this.value.toFixed(0)}%`; }, style: { fontSize: '11px', color: c.text } },
        gridLineColor: c.gridLine, gridLineDashStyle: 'Dash',
        plotLines: [{ value: 0, color: c.gray400, width: 1.2, dashStyle: 'ShortDot' }],
        title: { text: '' },
      },
      tooltip: {
        useHTML: true,
        backgroundColor: c.bg, borderColor: c.border, borderRadius: 6,
        style: { fontSize: '12px', color: c.text },
        headerFormat: '<div style="margin-bottom:6px;font-weight:600">{point.key}</div>',
        pointFormatter() {
          const line = (label, value) => `<div style="display:flex;justify-content:space-between;gap:14px"><span>${label}</span><strong>${value.toFixed(2)}%</strong></div>`;
          return `<div style="color:${this.series.color};margin-bottom:2px">${this.series.name}</div>`
            + line('Max', this.high) + line('P75', this.q3) + line('Median', this.median) + line('P25', this.q1) + line('Min', this.low);
        },
      },
      legend: { enabled: true, itemStyle: { color: c.text, fontWeight: 'normal', fontSize: '10px' } },
      plotOptions: {
        boxplot: {
          fillColor: c.bg,
          lineWidth: 1.5,
          medianWidth: 3,
          stemWidth: 1.5,
          whiskerWidth: 1.5,
          whiskerLength: '60%',
          animation: false,
        },
      },
      series: buildBoxPlotSeries({ entriesByKey, seriesMeta }),
    };
  }, [entriesByKey, seriesMeta, windowYears, isDark]);

  if (!seriesMeta.length || !options.series.some(s => s.data.some(Boolean))) {
    return <div style={{ padding: 24, color: 'var(--gray-500)' }}>No data</div>;
  }
  return <Chart highcharts={HighStock} options={options} />;
}


// Timelines normalise CAGR (lumpsum) and XIRR (SIP) to `rate` so one checkbox group drives both charts.
// yAxis 1 is the percentage axis - the tooltip keys its formatting off that.
const PERFORMANCE_METRICS = [
  { key: 'invested', label: 'Invested', lineWidth: 1, yAxis: 0 },
  { key: 'value', label: 'Value', lineWidth: 2, yAxis: 0 },
  { key: 'returns', label: 'Returns', lineWidth: 2, yAxis: 0 },
  { key: 'rate', label: 'CAGR / XIRR', lumpsumLabel: 'CAGR', sipLabel: 'XIRR', lineWidth: 2, yAxis: 1 },
];

function buildTimeline({ type, navsMap, navsSorted, amount, startDate, endDate }) {
  return type === 'lumpsum'
    ? buildLumpsumTimeline({ navsMap, navsSorted, amount, startDate, endDate })
    : buildSipTimeline({ navsMap, navsSorted, amount, startDate, endDate });
}

// One buy, then daily mark-to-market of the units held.
function buildLumpsumTimeline({ navsMap, navsSorted, amount, startDate, endDate }) {
  const invested = Number(amount);
  const buy = startDate ? getNavOnOrAfter(navsMap, new Date(startDate)) : null;
  if (!invested || !buy?.nav) return [];

  const buyDate = new Date(buy.date);
  const sellDate = endDate ? new Date(endDate) : navsSorted[navsSorted.length - 1].date;
  const units = invested / buy.nav;
  const msInYear = 365.25 * 24 * 60 * 60 * 1000;

  return navsSorted
    .filter(({ date }) => date >= buyDate && date <= sellDate)
    .map(({ date, nav }) => {
      const value = units * nav;
      const years = (date - buyDate) / msInYear;
      return {
        date: dateToStr(date),
        invested,
        value,
        returns: value - invested,
        // Annualising less than a year produces wild CAGRs that would swamp the axis.
        rate: years >= 1 ? calculateCagr(buy.nav, nav, years) : null,
      };
    });
}

// Replays the installments from calculateSipReturns, so the totals match the Custom SIP column exactly.
function buildSipTimeline({ fund, navsMap, navsSorted, amount, startDate, endDate }) {
  // calculateSipReturns rejects a start date before the first NAV, so start each fund at its own
  // inception instead - matching how the lumpsum timeline snaps its buy date forward.
  const firstNavDate = navsSorted[0]?.date;
  if (!firstNavDate) return [];
  const sipStart = new Date(startDate) < firstNavDate ? dateToStr(firstNavDate) : startDate;

  const sip = calculateSipReturns({ fund, navsMap, navsSorted, amount, startDate: sipStart, endDate });
  if (!sip) return [];

  const cashflows = [];
  return Object.values(sip.installments).map((inst, i) => {
    cashflows.push({ date: inst.date, amount: -amount });
    // Annualising fewer than 12 installments produces wild XIRRs that would swamp the axis.
    const xirr = i >= 11 ? calculateXirr([...cashflows, { date: inst.date, amount: inst.currentValue }]) : null;
    return {
      date: inst.date,
      invested: inst.invested,
      value: inst.currentValue,
      returns: inst.currentValue - inst.invested,
      rate: xirr == null ? null : xirr * 100,
    };
  });
}

// Each series spans its own full history - Highcharts' `compare` re-anchors them to the visible range start.
function NavChart({ title, funds, benchmark, setStartDate, setEndDate }) {
  const isDark = useIsDark();
  const [navSeries, setNavSeries] = useState([]);
  const [relative, setRelative] = useState(true);

  // function

  const fundsKey = funds.map(f => f.amfiCode).join(',');
  const fundNames = funds.map(f => f.name).join('|');

  useEffect(() => {
    const fundCodes = fundsKey ? fundsKey.split(',') : [];
    if (!fundCodes.length) return;

    let cancelled = false;
    (async () => {
      const names = fundNames.split('|');
      const toPoints = navsMap => toNavsSorted(navsMap).map(({ date, nav }) => [date.getTime(), nav]);

      const series = await Promise.all(fundCodes.map(async (amfiCode, i) => ({
        amfiCode,
        name: names[i],
        points: toPoints(await getFundNav(amfiCode)),
      })));
      const oldestFundDates = series.map(s => s.points[0][0]);
      const oldestFundDate = new Date(Math.min(...oldestFundDates));

      if (benchmark) {
        series.push({
          amfiCode: 'benchmark',
          name: benchmark,
          color: '#6b7280',
          dashStyle: 'ShortDot',
          points: toPoints(await getIndexNav(benchmark)).filter(p => p[0] >= oldestFundDate.getTime()),
        });
      }

      if (cancelled) return;
      setNavSeries(series);
    })();

    return () => { cancelled = true; };
  }, [fundsKey, fundNames, benchmark]);

  const options = useMemo(() => {
    const c = getHCColors(isDark);
    return {
      chart: {
        height: 500,
        backgroundColor: c.bg,
        style: { fontFamily: 'inherit' },
        animation: false,
        zooming: {
          mouseWheel: { enabled: false }, // Disables zooming with the mouse wheel or trackpad
        },
      },
      title: { text: '' },
      credits: { enabled: false },
      rangeSelector: rangeSelectorHC(c),
      scrollbar: { enabled: false },
      navigator: navigatorHC(c),
      xAxis: {
        type: 'datetime',
        dateTimeLabelFormats: { month: '%b %Y', year: '%Y' },
        labels: { style: { fontSize: '11px', color: c.text } },
        lineColor: c.border, tickLength: 0,
        gridLineWidth: 1, gridLineDashStyle: 'Dash', gridLineColor: c.gridLine,
        events: {
          // Fires after the slider movement or zoom completes
          afterSetExtremes: function (e) {
            let windowStartDate = new Date(e.min);
            let windowEndDate = new Date(e.max);
            // console.log('Window Start Date:', windowStartDate);
            // console.log('Window End Date:', windowEndDate);
            // console.log('Triggered by:', e.trigger); // (e.g., 'navigator', 'scrollbar', 'rangeSelectorButton')
            setStartDate(dateToStr(windowStartDate));
            setEndDate(dateToStr(windowEndDate));
          },
        },
      },
      yAxis: {
        labels: {
          align: 'left', // outside the plot; Highstock's default draws them over the series
          formatter() { return relative ? `${this.value.toFixed(0)}%` : formatNumber(this.value, 0); },
          style: { fontSize: '11px', color: c.text },
        },
        gridLineColor: c.gridLine, gridLineDashStyle: 'Dash',
        plotLines: relative ? [{ value: 0, color: c.gray400, width: 1.2, dashStyle: 'ShortDot' }] : [],
        title: { text: '' },
      },
      tooltip: {
        useHTML: true, shared: true,
        backgroundColor: c.bg, borderColor: c.border, borderRadius: 6,
        style: { fontSize: '12px', color: c.text },
        formatter() {
          const date = this.x ? new Date(this.x).toISOString().slice(0, 10) : '';
          let html = `<div style="margin-bottom:6px;font-weight:600">${date}</div>`;
          this.points?.forEach(pt => {
            if (pt.y == null) return;
            const value = relative ? `${(pt.point.change ?? 0).toFixed(2)}%` : formatNumber(pt.y, 2);
            html += `<div style="display:flex;justify-content:space-between;gap:14px;margin-bottom:2px"><span style="color:${pt.color}">${pt.series.name}</span><strong>${value}</strong></div>`;
          });
          return html;
        },
      },
      legend: { enabled: true, itemStyle: { color: c.text, fontWeight: 'normal', fontSize: '11px' } },
      plotOptions: {
        series: {
          compare: relative ? 'percent' : undefined,
          compareStart: true,
          showInNavigator: true,
        },
      },
      series: navSeries.map(s => ({
        type: 'line',
        name: s.name,
        color: s.color ?? fundColor({ code: s.amfiCode, name: s.name }),
        dashStyle: s.dashStyle ?? 'Solid',
        lineWidth: 2,
        data: s.points,
        marker: { enabled: false }, animation: false, connectNulls: true,
      })),
    };
  }, [isDark, relative, navSeries, setStartDate, setEndDate]);

  if (!funds.length) return <div style={{ padding: 24, color: 'var(--gray-500)' }}>No data — save funds (♡ / ✓) in the table</div>;
  return (<div style={{ marginTop: 0 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 15 }}>
      <strong>{title}</strong>
      <label>
        <input type="checkbox" checked={relative} onChange={e => setRelative(e.target.checked)} />
        <span>Relative (% return)</span>
      </label>
    </div>
    <Chart highcharts={HighStock} chartConstructor="stockChart" options={options} />
  </div>);
}


function PerformanceChart({ title, subtitle, type, funds, benchmark, amount, startDate, endDate, metricsToShow }) {
  const isDark = useIsDark();
  const [fundTimelines, setFundTimelines] = useState([]);

  const fundsKey = funds.map(f => f.amfiCode).join(',');
  const fundNames = funds.map(f => f.name).join('|');

  useEffect(() => {
    const fundCodes = fundsKey ? fundsKey.split(',') : [];
    if (!fundCodes.length || !amount || !startDate) return;

    let cancelled = false;
    (async () => {
      const names = fundNames.split('|');
      const timelines = await Promise.all(fundCodes.map(async (amfiCode, i) => {
        const navsMap = await getFundNav(amfiCode);
        return {
          amfiCode,
          name: names[i],
          points: buildTimeline({ type, navsMap, navsSorted: toNavsSorted(navsMap), amount, startDate, endDate }),
        };
      }));

      if (benchmark) {
        const navsMap = await getIndexNav(benchmark);
        timelines.push({
          amfiCode: 'benchmark',
          name: benchmark,
          color: '#6b7280',
          dashStyle: 'ShortDot',
          points: buildTimeline({ type, navsMap, navsSorted: toNavsSorted(navsMap), amount, startDate, endDate }),
        });
      }

      // console.log(timelines);

      if (cancelled) return;
      setFundTimelines(timelines);
    })();

    return () => { cancelled = true; };
  }, [type, fundsKey, fundNames, benchmark, amount, startDate, endDate]);

  const options = useMemo(() => {
    const c = getHCColors(isDark);

    // Looked up in the tooltip so the series can stay as cheap [x, y] arrays.
    // const buyDateByTs = new Map(data.map(pt => [toTs(pt.date), pt.startDate]));

    const metrics = PERFORMANCE_METRICS.filter(metric => metricsToShow.includes(metric.key));
    const series = fundTimelines.flatMap(fund => metrics.map(metric => ({
      type: 'line',
      name: `${fund.name} - ${metric[`${type}Label`] ?? metric.label}`,
      color: fund.color ?? fundColor({ code: fund.amfiCode, name: fund.name }),
      dashStyle: fund.dashStyle ?? 'Solid',
      lineWidth: metric.lineWidth,
      yAxis: metric.yAxis,
      data: fund.points.map(pt => [toTs(pt.date), pt[metric.key]]),
      marker: { enabled: false }, animation: false, connectNulls: true,
    })));

    return {
      chart: { height: 500, backgroundColor: c.bg, style: { fontFamily: 'inherit' }, animation: false, zooming: { mouseWheel: { enabled: false } } },
      title: { text: '' },
      credits: { enabled: false },
      rangeSelector: rangeSelectorHC(c),
      scrollbar: { enabled: false },
      navigator: navigatorHC(c),
      xAxis: {
        type: 'datetime',
        dateTimeLabelFormats: { month: '%b %Y', year: '%Y' },
        labels: { style: { fontSize: '11px', color: c.text } },
        lineColor: c.border, tickLength: 0,
        gridLineWidth: 1, gridLineDashStyle: 'Dash', gridLineColor: c.gridLine,
      },
      yAxis: [
        {
          // amounts on the left, outside the plot (Highstock defaults draw labels over the series)
          opposite: false,
          labels: { align: 'right', x: -4, formatter() { return formatNumber(this.value, 0); }, style: { fontSize: '11px', color: c.text } },
          gridLineColor: c.gridLine, gridLineDashStyle: 'Dash',
          plotLines: [{ value: 0, color: c.gray400, width: 1.2, dashStyle: 'ShortDot' }],
          title: { text: '' },
        },
        {
          opposite: true,
          labels: { align: 'left', formatter() { return `${this.value.toFixed(0)}%`; }, style: { fontSize: '11px', color: c.text } },
          gridLineWidth: 0,
          title: { text: '' },
        },
      ],
      tooltip: {
        useHTML: true, shared: true,
        backgroundColor: c.bg, borderColor: c.border, borderRadius: 6,
        style: { fontSize: '12px', color: c.text },
        formatter() {
          // const date = this.x ? new Date(this.x).toISOString().slice(0, 10) : '';
          const date = this.x ? dateToStr(new Date(this.x)) : '';
          // const startDt = buyDateByTs.get(this.x); // TODO

          let html = `<div style="margin-bottom:6px;font-weight:600">${date}</div>`;
          this.points?.forEach(pt => {
            if (pt.y == null) return;
            const value = pt.series.options.yAxis === 1 ? `${pt.y.toFixed(2)}%` : formatNumber(pt.y, 0);
            html += `<div style="display:flex;justify-content:space-between;gap:14px;margin-bottom:2px"><span style="color:${pt.color}">${pt.series.name}</span><strong>${value}</strong></div>`;
          });
          return html;
        },
      },
      legend: { enabled: true, itemStyle: { color: c.text, fontWeight: 'normal', fontSize: '11px' } },
      series,
    };
  }, [fundTimelines, metricsToShow, type, isDark]);

  if (!funds.length) return <div style={{ padding: 24, color: 'var(--gray-500)' }}>No data — save funds (♡ / ✓) or adjust dates</div>;
  return (<div style={{ marginTop: 0 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 15 }}>
      {/* <strong>{title}</strong> */}
      <span>{subtitle}</span>
    </div>
    <Chart highcharts={HighStock} chartConstructor="stockChart" options={options} />
  </div>);
}


// Owns every chart control, so tweaking one never re-renders the funds table above it.
// The rolling entries are calculated once here and shared by the line, distribution and box plot charts.
function ChartsSection({ funds, benchmark, optionsInput }) {
  const [opts, setOpt] = useChartOptions();
  const [entriesByKey, setEntriesByKey] = useState({});
  const [calculating, setCalculating] = useState(false);
  // Tracking hidden rather than shown means newly shortlisted funds are charted without extra clicks.
  const [hiddenCodes, setHiddenCodes] = useState([]);

  // Amounts and the initial window come from the left rail (Personalise / Analyse) - the charts
  // deliberately have no inputs of their own for values that already exist there.
  const rollingSipAmount = Number(optionsInput?.rollingReturnsSipAmount) || 1000;
  const perfSipAmount = Number(optionsInput?.customSipAmount) || 0;
  const perfLumpsumAmount = Number(optionsInput?.customLumpsumAmount) || 0;

  const [startDate, setStartDate] = useState(() => optionsInput?.rollingReturnsStartDate || '');
  const [endDate, setEndDate] = useState(dateToStr(new Date()));

  const shownFunds = funds.filter(f => !hiddenCodes.includes(f.amfiCode));

  // `funds` is a fresh array on every Screener render, so key everything on its contents instead.
  const fundsKey = shownFunds.map(f => f.amfiCode).join(',');
  const fundNames = shownFunds.map(f => f.name).join('|');

  const seriesMeta = useMemo(() => {
    const codes = fundsKey ? fundsKey.split(',') : [];
    const names = fundNames ? fundNames.split('|') : [];
    const meta = codes.map((code, i) => ({
      key: code, name: names[i], color: fundColor({ name: names[i] }), dashStyle: 'Solid',
    }));
    if (benchmark) meta.push({ key: 'benchmark', name: benchmark, color: '#6b7280', dashStyle: 'ShortDot' });
    return meta;
  }, [fundsKey, fundNames, benchmark]);

  // `relative` is deliberately absent - it is applied when building the line series, so toggling it
  // never re-runs this.
  useEffect(() => {
    const codes = fundsKey ? fundsKey.split(',') : [];
    // Stale entries are harmless when there are no funds - an empty seriesMeta renders the placeholder.
    if (!codes.length || !opts.windowYears) return;

    let cancelled = false;
    (async () => {
      setCalculating(true);
      try {
        const params = {
          type: opts.type,
          // startDate: opts.rollingStartDate,
          startDate,
          endDate,
          years: opts.windowYears,
          sipAmount: rollingSipAmount,
        };
        const pairs = await Promise.all(codes.map(async code => [code, generateRollingReturnEntries({ ...params, navsMap: await getFundNav(code) })]));
        if (benchmark) pairs.push(['benchmark', generateRollingReturnEntries({ ...params, navsMap: await getIndexNav(benchmark) })]);
        if (cancelled) return;
        setEntriesByKey(Object.fromEntries(pairs));
      } finally {
        if (!cancelled) setCalculating(false);
      }
    })();

    return () => { cancelled = true; };
  }, [fundsKey, benchmark, opts.type, opts.windowYears, opts.rollingStartDate, rollingSipAmount, startDate, endDate]);

  const lineData = useMemo(() => buildRollingReturnsChartData({ entriesByKey, seriesMeta }), [entriesByKey, seriesMeta]);

  const isSip = opts.type === 'sip';
  const typeLabel = isSip ? 'SIP' : 'Lumpsum';
  const today = dateToStr(new Date());

  // The classic dead end: zoom the NAV chart (which writes Start/End back) to a span shorter
  // than the rolling window and every rolling chart goes blank. Name the cause instead.
  const spanYears = startDate && endDate
    ? (new Date(endDate) - new Date(startDate)) / (365.25 * 24 * 3600 * 1000)
    : Infinity;
  const spanTooNarrow = shownFunds.length > 0 && spanYears < opts.windowYears;
  const spanMsg = (
    <div style={{ padding: 24, color: 'var(--gray-500)' }}>
      The Start–End span ({Math.max(0, spanYears).toFixed(1)}y) is shorter than the {opts.windowYears}Y window — every point here is a full {opts.windowYears}-year hold, so no window fits.
      Widen the dates (Start/End above, or drag the NAV timeline) or pick a smaller window.
    </div>
  );

  return (<>
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', margin: '10px 0' }}>
      <strong>Funds</strong>
      {funds.length === 0 && <span style={{ color: 'var(--gray-500)' }}>Save funds to chart them — ♡ or ✓ in the table</span>}
      {funds.length > 0 && <>
        <button onClick={() => setHiddenCodes([])}>All</button>
        <button onClick={() => setHiddenCodes(funds.map(f => f.amfiCode))}>None</button>
      </>}
      {funds.map(fund => {
        const color = fundColor(fund);
        const shown = !hiddenCodes.includes(fund.amfiCode);
        return (<button
          key={fund.amfiCode}
          onClick={() => setHiddenCodes(prev => shown ? [...prev, fund.amfiCode] : prev.filter(code => code !== fund.amfiCode))}
          title={fund.name}
          style={{
            border: `1px solid ${color}`, borderRadius: 6, padding: '5px 10px', cursor: 'pointer', fontSize: 12,
            background: shown ? color : 'transparent',
            color: shown ? '#fff' : color,
          }}>{formatFundName(fund.name)}</button>);
      })}
    </div>

    <details open>
      <summary><strong>NAV</strong></summary>
      <NavChart title="NAV Movement" funds={shownFunds} benchmark={benchmark} setStartDate={setStartDate} setEndDate={setEndDate} />
    </details>

    <div style={{ display: 'flex', alignItems: 'center', gap: 15, flexWrap: 'wrap', margin: '10px 0' }}>
      <span style={{ display: 'flex', gap: 4 }}>
        {[['lumpsum', 'Lumpsum'], ['sip', 'SIP']].map(([id, label]) => (
          <button key={id} onClick={() => setOpt('type', id)}
            style={{ fontWeight: opts.type === id ? 700 : 400, opacity: opts.type === id ? 1 : 0.6 }}>{label}</button>
        ))}
      </span>
      <label>
        <span>Window </span>
        <select value={opts.windowYears} onChange={e => setOpt('windowYears', Number(e.target.value))}>
          {yearOptionsWith([opts.windowYears]).map(year => <option key={year} value={year}>{year}Y</option>)}
        </select>
      </label>
      <label>
        <span>Start</span>
        {/* <input type="date" value={startDate} onChange={e => setOpt('rollingStartDate', e.target.value)} /> */}
        <input type="date" value={startDate ? dateToStr(startDate) : ''} onChange={e => setStartDate(e.target.value)} />
      </label>
      <label>
        <span>End</span>
        <input type="date" value={endDate ? dateToStr(endDate) : ''} onChange={e => setEndDate(e.target.value)} />
      </label>
      {isSip && <span style={{ color: 'var(--gray-500)' }} title="From Analyse → Rolling returns → SIP amount">SIP {formatNumber(rollingSipAmount, 0)}/m</span>}
      <label>
        <input type="checkbox" checked={opts.relative} onChange={e => setOpt('relative', e.target.checked)} />
        <span>Relative to benchmark</span>
      </label>
      {calculating && <span style={{ color: 'var(--gray-500)' }}>Calculating…</span>}
    </div>

    <details open>
      <summary><strong className="tip" title={DEFS.rolling}>Rolling Returns ({typeLabel} {opts.windowYears}Y){opts.relative ? ' — relative to benchmark' : ''}</strong></summary>
      {spanTooNarrow ? spanMsg : <RollingReturnsLineChart data={lineData} seriesMeta={seriesMeta} relative={opts.relative} />}
    </details>

    <details style={{ marginTop: 12 }} open>
      <summary><strong className="tip" title={CHART_DEFS.distribution}>Distribution & Box Plot</strong></summary>
      <div>
        <label>
          <span>Bucket size </span>
          <input type="number" min="0.5" step="0.5" style={{ width: 60 }} value={opts.bucketSize} onChange={e => setOpt('bucketSize', Number(e.target.value) || 1)} />
        </label>
        <label>
          <span>Distribution </span>
          <CheckboxGroup
            options={DIST_MODES.map(mode => ({ value: mode.id, label: mode.label, title: mode.tip }))}
            values={[opts.distMode]}
            onlyOne={true}
            showClear={false}
            onChange={selected => {setOpt('distMode', selected[0] ?? null);}} />
        </label>
      </div>
      {/* minWidth:0 lets the flex children shrink below their content width, otherwise the charts overflow. */}
      <div style={{ display: 'flex', gap: 15, alignItems: 'flex-start', marginTop: 12 }}>
        <div style={{ flex: 3, minWidth: 0 }}>
          <strong>Distribution ({typeLabel} {opts.windowYears}Y)</strong>
          {spanTooNarrow ? spanMsg : opts.distMode
            ? <RollingReturnsDistributionChart
              entriesByKey={entriesByKey}
              seriesMeta={seriesMeta}
              bucketSize={opts.bucketSize}
              distMode={opts.distMode} />
            : <div style={{ padding: 24, color: 'var(--gray-500)' }}>Pick a distribution style above — hover each for how to read it</div>}
        </div>
        <div style={{ flex: 2, minWidth: 0 }}>
          <strong className="tip" title={CHART_DEFS.boxplot}>Box Plot</strong> <span style={{ color: 'var(--gray-500)' }}>min / p25 / median / p75 / max</span>
          {spanTooNarrow ? spanMsg : <RollingReturnsBoxPlot
            entriesByKey={entriesByKey}
            seriesMeta={seriesMeta}
            windowYears={opts.windowYears} />}
        </div>
      </div>
    </details>

    <details style={{ marginTop: 12 }} open>
      <summary><strong>Performance</strong></summary>
      <div style={{ display: 'flex', alignItems: 'center', gap: 15, margin: '8px 0' }}>
        <span>Series</span>
        <CheckboxGroup
          options={PERFORMANCE_METRICS.map(metric => ({ value: metric.key, label: metric.label }))}
          values={opts.metricsToShow}
          onChange={selected => setOpt('metricsToShow', selected)} />
        {!opts.metricsToShow?.length && <span style={{ color: 'var(--gray-500)' }}>Pick a series to plot</span>}
      </div>

      {opts.metricsToShow?.length > 0 && <><details style={{ marginTop: 12 }} open>
        <summary><strong>Lumpsum Performance</strong></summary>
        <PerformanceChart
          title="Lumpsum Performance"
          subtitle={`${formatNumber(perfLumpsumAmount, 0)} (Personalise) between ${dateToStr(startDate)} and ${dateToStr(endDate)}`}
          type="lumpsum"
          funds={shownFunds}
          benchmark={benchmark}
          amount={perfLumpsumAmount}
          // startDate={opts.rollingStartDate}
          // endDate={today}
          startDate={startDate}
          endDate={endDate}
          metricsToShow={opts.metricsToShow} />
      </details>
      <details style={{ marginTop: 12 }} open>
        <summary><strong>SIP Performance</strong></summary>
        <PerformanceChart
          title="SIP Performance"
          subtitle={`${formatNumber(perfSipAmount, 0)}/month (Personalise) from ${dateToStr(startDate)} to ${dateToStr(endDate)}`}
          type="sip"
          funds={shownFunds}
          benchmark={benchmark}
          amount={perfSipAmount}
          // startDate={opts.rollingStartDate}
          // endDate={today}
          startDate={startDate}
          endDate={endDate}
          metricsToShow={opts.metricsToShow} />
      </details></>}
    </details>
  </>);
}
// #endregion CHARTS


function filterFund(fund, filters, shortlist, favourites) {
  // Checking both means "on either list" (union), not the overlap.
  if (filters.onlyFavourites || filters.onlyShortlist) {
    const saved = (filters.onlyFavourites && favourites.has(fund.amfiCode))
      || (filters.onlyShortlist && shortlist.has(fund.amfiCode));
    if (!saved) return false;
  }

  if (filters.amfiCategories.length > 0) {
    const match = filters.amfiCategories.some(cat => fund.amfiCategory === cat);
    if (!match) return false;
  }
  if (filters.customCategories.length > 0) {
    const match = filters.customCategories.some(cat => fund.customCategory === cat);
    if (!match) return false;
  }

  if (filters.directRegular) {
    if (filters.directRegular === 'direct' && !fund.direct) return false;
    if (filters.directRegular === 'regular' && !fund.regular) return false;
    if (filters.directRegular === 'exclude-direct' && fund.direct) return false;
    if (filters.directRegular === 'exclude-regular' && fund.regular) return false;
  }

  if (filters.growthDividend) {
    if (filters.growthDividend === 'growth' && !fund.growth) return false;
    if (filters.growthDividend === 'dividend' && !fund.dividend) return false;
    if (filters.growthDividend === 'exclude-growth' && fund.growth) return false;
    if (filters.growthDividend === 'exclude-dividend' && fund.dividend) return false;
  }

  if (filters.startDate) {
    if (new Date(fund.oldestNavDate) > new Date(filters.startDate)) return false;
  }

  if (filters.name) {
    if (!new RegExp(filters.name, 'i').test(fund.name)) return false;
  }

  if (filters.expression?.endsWith(';')) {
    function evaluateExpression(fund, expression) {
      try {
        const statement = expression.startsWith ('return ') ? expression : `return ${expression}`;
        const func = new Function('f', statement);
        return func(fund);
      } catch (error) {
        console.error('Error evaluating expression:', error);
        return false;
      }
    }
    if (!evaluateExpression(fund, filters.expression)) return false;
  }

  return true;
}



const rollingReturnsStatsOptions = [
  // sort: stat.sort,
  // type: stat.type,
  // color: stat.color,
  // { label: 'Color', value: 'color' },
  { id: 'avg', label: 'Average', tip: DEFS.rrAvg, sort: 'desc', type: 'returns_perc', color: 'returns' },
  { id: 'median', label: 'Median', tip: DEFS.rrMedian, sort: 'desc', type: 'returns_perc', color: 'returns' },
  { id: 'min', label: 'Min', tip: DEFS.rrMin, sort: 'desc', type: 'returns_perc', color: 'returns' },
  { id: 'max', label: 'Max', tip: DEFS.rrMax, sort: 'desc', type: 'returns_perc', color: 'returns' },
  { id: 'range', label: 'Range', tip: DEFS.rrRange, sort: 'asc' },
  { id: 'p25', label: 'P25', tip: DEFS.rrP25, sort: 'desc', type: 'returns_perc', color: 'returns' },
  { id: 'p75', label: 'P75', tip: DEFS.rrP75, sort: 'desc', type: 'returns_perc', color: 'returns' },
  { id: 'iqr', label: 'IQR', tip: DEFS.rrIqr, sort: 'asc' },
  { id: 'std', label: 'Std Dev', tip: DEFS.rrStd, sort: 'asc' },
  // { id: 'dist', label: 'Distrib' },
  { id: 'negativeRate', label: '-ve Ret %', tip: DEFS.rrNegRate, sort: 'asc' },
  { id: 'bmOutperfRate', label: 'Bench Outperf %', tip: DEFS.rrOutperf, sort: 'desc' },
  { id: 'count', label: 'Count', tip: DEFS.rrCount },
];
const ratioStatsOptions = [
  { id: 'capture_ratio', label: 'Capture Ratio', tip: DEFS.capture },
  // { id: 'capture_ratio_up', label: 'Up Cap Ratio' },
  // { id: 'capture_ratio_down', label: 'Down Cap Ratio' },
  { id: 'std', label: 'Standard Deviation', tip: DEFS.std },
  { id: 'beta', label: 'Beta', tip: DEFS.beta },
  { id: 'rsquared', label: 'R-Squared', tip: DEFS.rsquared },
  { id: 'alpha', label: 'Alpha', tip: DEFS.alpha },
  { id: 'sharpe', label: 'Sharpe Ratio', tip: DEFS.sharpe },
  { id: 'sortino', label: 'Sortino Ratio', tip: DEFS.sortino },
  // { id: 'treynor', label: 'Treynor Ratio' },
  // { id: 'info_ratio', label: 'Information Ratio' },
  { id: 'max_dd_perc', label: 'Max Drawdown %', tip: DEFS.maxdd },
];

// return <RRStats stats={row.stats} type="sip" statsToShow={optionsInput.rollingReturnsStatsToShow} cellStyle={cellStyle} />;
function RRStats({ stats, prefix, statsToShow = [], cellStyle }) {
  const GLOBAL_MIN = -50;
  const GLOBAL_MAX = 50;
  const GLOBAL_RANGE = GLOBAL_MAX - GLOBAL_MIN;
  const getPct = (val) => ((val - GLOBAL_MIN) / GLOBAL_RANGE) * 100;

  // Calculate layout component blocks using the static scale 
  const outerSpacerW  = getPct(stats[`${prefix}_min`]);
  const leftWhiskerW  = getPct(stats[`${prefix}_p25`]) - getPct(stats[`${prefix}_min`]);
  const leftBoxW      = getPct(stats[`${prefix}_median`]) - getPct(stats[`${prefix}_p25`]);
  const rightBoxW     = getPct(stats[`${prefix}_p75`]) - getPct(stats[`${prefix}_median`]);
  const rightWhiskerW = getPct(stats[`${prefix}_max`]) - getPct(stats[`${prefix}_p75`]);
  const combinedBoxW  = leftBoxW + rightBoxW;
  console.log({outerSpacerW});

  // const color = statsToShow.includes('color') ? returnsColor(stats[`${prefix}_median`]) : '';
  const color = returnsColor(stats[`${prefix}_median`]);
  return (<div style={{ ...cellStyle, background: color }}>
    {statsToShow.includes('avg') && <Pct val={stats[`${prefix}_avg`]} dec={2} perc={false} />} {statsToShow.includes('median') && <Pct val={stats[`${prefix}_median`]} dec={2} perc={false} />}

    {(statsToShow.includes('min') || statsToShow.includes('max') || statsToShow.includes('range')) && <div style={{fontSize: 12}}>
      {statsToShow.includes('min') && <><Pct val={stats[`${prefix}_min`]} perc={false} /></>} {statsToShow.includes('max') && <><Pct val={stats[`${prefix}_max`]} perc={false} /></>} {statsToShow.includes('range') && <><Pct val={stats[`${prefix}_range`]} perc={false} /></>}
    </div>}
    {(statsToShow.includes('p25') || statsToShow.includes('p75') || statsToShow.includes('iqr')) && <div style={{fontSize: 12}}>
      {statsToShow.includes('p25') && <><Pct val={stats[`${prefix}_p25`]} perc={false} /></>} {statsToShow.includes('p75') && <><Pct val={stats[`${prefix}_p75`]} perc={false} /></>} {statsToShow.includes('iqr') && <><Pct val={stats[`${prefix}_iqr`]} perc={false} /></>}
    </div>}


    <div style={{fontSize: 12}}>{statsToShow.includes('std') && <><Pct val={stats[`${prefix}_std`]} perc={false} /></>}</div>
    <div style={{fontSize: 12}}>{statsToShow.includes('negativeRate') && <Pct val={stats[`${prefix}_negativeRate`]} perc={true} />}</div>
    <div style={{fontSize: 12}}>{statsToShow.includes('bmOutperfRate') && <Pct val={stats[`${prefix}_bmOutperfRate`]} perc={true} />}</div>
    <div style={{fontSize: 12}}>{statsToShow.includes('count') && <>{formatNumber(stats[`${prefix}_count`], 0)}</>}</div>
  </div>);
}


function Timer(label) {
  this.label = label || '';
  this.start = performance.now();
  this.duration = 0;
  this.stop = function() {
    const end = performance.now();
    this.duration = end - this.start;
    console.log(`Timer${this.label ? ` (${this.label})` : ''}: ms`, +this.duration.toFixed(2));
  };
}

function calculateStats(opts) {
  const {
    fund,

    navsMap,
    navsSorted,
    benchmarkNavsMap,
    benchmarkNavsSorted,

    benchmarkLumpsumRR,
    benchmarkSipRR,
    benchmarkMonthlyReturns,

    today,
  } = opts;
  const {
    // show,
    statsGroupsToShow,
    rrLumpsumStartDate,
    rrLumpsumWindows,

    rrSipStartDate,
    rrSipAmount,
    rrSipWindows,
    rrStatsToShow,

    ratiosYears,

    customLumpsumAmount,
    customLumpsumBuyDate,
    customLumpsumSellDate,

    customSipAmount,
    customSipStartDate,
    customSipEndDate,
  } = opts.options;


  const { date: latestNavDate, nav: latestNav } = navsSorted[navsSorted.length - 1];
  // const { date: oldestNavDate, nav: oldestNav } = navsSorted[0];
  const { date: oldestNavDate, nav: oldestNav } = navsSorted.find(i => i.nav > 0); // some funds have nav=0 for first few entries
  const currentYear = new Date(latestNavDate).getFullYear();


  const msInYear = 365.25 * 24 * 60 * 60 * 1000;

  const stats = {};

  // stats['category'] = fund.category;
  // stats['launch_date'] = oldestNavDate;
  // const age = (new Date().getTime() - new Date(oldestNavDate).getTime()) / msInYear;
  // stats['age'] = age;
  // stats['age_y'] = Math.floor(age);
  // stats['age_m'] = Math.round((age - Math.floor(age)) * 12);


  // if (statsGroupsToShow.includes('trailing_short')) {}

  // TRAILING SHORT
  stats['ret_trail_1d'] = calculateAbsReturn(navsSorted[navsSorted.length - 2]?.nav, latestNav); // matches morningstar
  stats['ret_trail_1w'] = calculateAbsReturn(navsSorted[navsSorted.length - 6]?.nav, latestNav); // matches morningstar
  TRAILING_RETURNS_MONTHS.forEach(months => {
    // matches morningstar
    stats[`ret_trail_${months}m`] = calculateAbsReturn(getNavOnOrBefore(navsMap, subtractMonths(latestNavDate, months))?.nav, latestNav);
  });


  // TRAILING LONG
  stats['ret_lifetime'] = calculateCagr(oldestNav, latestNav, (new Date(latestNavDate) - new Date(oldestNavDate)) / msInYear); // matches advisorkhoj
  // stats['ret_sinceInception'] = calculateSinceInceptionReturn(fund1, fund1Navs);
  stats['ret_ytd'] = calculateAbsReturn(getNavOnOrBefore(navsMap, `${new Date(latestNavDate).getFullYear() - 1}-12-31`)?.nav, latestNav); // matches morningstar
  // stats['ret_trail_ytd'] = calculateYearToDateReturn(fund1, fund1Navs);

  TRAILING_RETURNS_YEARS.forEach(years => {
    // stats[`ret_trail_${years}y`] = calculateAnnualizedTrailingReturn(fund1, fund1Navs, years);
    stats[`ret_trail_${years}y`] = calculateCagr(getNavOnOrBefore(navsMap, subtractYears(latestNavDate, years))?.nav, latestNav, years); // matches morningstar
  });

  TRAILING_RETURNS_YEARS.forEach(years => {
    // matches valueresearchonline
    stats[`ret_trail_sip_${years}y`] = calculateSipReturns({ fund, navsMap, navsSorted, amount: customSipAmount, startDate: getNavOnOrBefore(navsMap, subtractYears(latestNavDate, years))?.date, endDate: null })?.xirr;
  });

  // ANNUAL
  for (let year = currentYear - 10; year < currentYear; year++) {
    stats[`ret_annual_${year}`] = calculateAbsReturn(getNavOnOrBefore(navsMap, `${year - 1}-12-31`)?.nav, getNavOnOrBefore(navsMap, `${year}-12-31`)?.nav); // matches valueresearchonline
  }

  // CUSTOM
  const lumpsumReturns = calculateLumpsumReturns({ fund, navsMap, navsSorted, amount: customLumpsumAmount, buyDate: customLumpsumBuyDate, sellDate: customLumpsumSellDate });
  stats['ret_cust_lump_cagr'] = lumpsumReturns?.cagr; // matches advisorkhoj
  stats['ret_cust_lump_abs'] = lumpsumReturns?.abs;
  stats['ret_cust_lump_value'] = lumpsumReturns?.value;
  stats['ret_cust_lump_returns'] = lumpsumReturns?.returns;

  const sipReturns = calculateSipReturns({ fund, navsMap, navsSorted, amount: customSipAmount, startDate: customSipStartDate, endDate: customSipEndDate });
  stats['ret_cust_sip_entries'] = sipReturns;
  stats['ret_cust_sip_xirr'] = sipReturns?.xirr; // matches advisorkhoj
  stats['ret_cust_sip_installments'] = sipReturns?.installmentsCount;
  stats['ret_cust_sip_invested'] = sipReturns?.invested;
  stats['ret_cust_sip_value'] = sipReturns?.value;
  stats['ret_cust_sip_returns'] = sipReturns?.returns;



  // const tRRL = new Timer('rr lumpsum');
  // ROLLING
  // if (statsGroupsToShow.includes('rolling_lumpsum')) {}
  rrLumpsumWindows.forEach(years => {
    const fundReturns = generateRollingReturnLumpsumEntries({
      fund,
      navsMap,
      navsSorted,
      frequency: 'daily',
      startDate: rrLumpsumStartDate,
      years,
    });

    // const t2 = new Timer('rr lumpsum stats');
    const rrStats = calculateRollingReturnStats({ fund, fundReturns, benchmarkReturns: benchmarkLumpsumRR[years] });
    // t2.stop();

    // if (rrStatsToShow.includes('count')) stats[`rr_lump_${years}y_count`] = rrStats.count;
    stats[`rr_lump_${years}y_count`] = rrStats.count;
    stats[`rr_lump_${years}y_avg`] = rrStats.avg;
    stats[`rr_lump_${years}y_median`] = rrStats.median;
    stats[`rr_lump_${years}y_min`] = rrStats.min;
    stats[`rr_lump_${years}y_max`] = rrStats.max;
    stats[`rr_lump_${years}y_range`] = rrStats.range;
    stats[`rr_lump_${years}y_p25`] = rrStats.p25;
    stats[`rr_lump_${years}y_p75`] = rrStats.p75;
    stats[`rr_lump_${years}y_iqr`] = rrStats.iqr;
    stats[`rr_lump_${years}y_std`] = rrStats.std;
    stats[`rr_lump_${years}y_negativeRate`] = rrStats.negativeRate;
    stats[`rr_lump_${years}y_bmOutperfRate`] = rrStats.bmOutperfRate;
    rrStats.dist.forEach(dist => { stats[`rr_lump_${years}y_dist_${dist.label}`] = dist.percentage; });
  });
  // tRRL.stop();


  // const tRRS = new Timer('rr sip');
  // if (statsGroupsToShow.includes('rolling_sip')) {}
  rrSipWindows.forEach(years => {
    const fundReturns = generateRollingReturnSipEntries({
      fund,
      navsMap,
      navsSorted,
      frequency: 'daily',
      startDate: rrSipStartDate,
      sipAmount: rrSipAmount,
      years,
    });

    const rrStats = calculateRollingReturnStats({ fund, fundReturns, benchmarkReturns: benchmarkSipRR[years] });

    // if (rrStatsToShow.includes('count')) stats[`rr_sip_${years}y_count`] = rrStats.count;
    stats[`rr_sip_${years}y_count`] = rrStats.count;
    stats[`rr_sip_${years}y_avg`] = rrStats.avg;
    stats[`rr_sip_${years}y_median`] = rrStats.median;
    stats[`rr_sip_${years}y_min`] = rrStats.min;
    stats[`rr_sip_${years}y_max`] = rrStats.max;
    stats[`rr_sip_${years}y_range`] = rrStats.range;
    stats[`rr_sip_${years}y_p25`] = rrStats.p25;
    stats[`rr_sip_${years}y_p75`] = rrStats.p75;
    stats[`rr_sip_${years}y_iqr`] = rrStats.iqr;
    stats[`rr_sip_${years}y_std`] = rrStats.std;
    stats[`rr_sip_${years}y_negativeRate`] = rrStats.negativeRate;
    stats[`rr_sip_${years}y_bmOutperfRate`] = rrStats.bmOutperfRate;
    rrStats.dist.forEach(dist => { stats[`rr_sip_${years}y_dist_${dist.label}`] = dist.percentage; });
  });
  // tRRS.stop();




  // const tRatios = new Timer('ratios');
  // for capture ratio and risk stats:
  // Use month-end NAVs only, excluding the current (potentially incomplete) month.
  // E.g. for 3Y on 2026-07-20: window is 2023-06 → 2026-06 (36 monthly returns).
  // End = one completed month before the latest data month
  // Start = same month, `years` years earlier
  // Require data for the full period: first available month must be ≤ startYM
  // if (!allMonthEnds[startYM]) return null;

  // RISK
  // if (statsGroupsToShow.includes('risk')) {}
  ratiosYears.forEach(years => {
    // const endDate = getLastMonthEndDate(); // last day of previous (complete) month
    // const startDate = dateToStr(new Date(today.getFullYear() - years, today.getMonth(), 0)); // last day of previous month, n years back

    // 3 years = 2023-07 -> 2026-07
    const endMonth = dateToStr(subtractMonths(today, 1)).substring(0, 7); // previous (complete) month
    const startMonth = `${Number(endMonth.split('-')[0]) - years}-${endMonth.split('-')[1]}`; // previous month, n years back
    const fundMonthlyReturns = generateMonthlyReturns({ fund, navsSorted, startMonth, endMonth });

    const captureRatios = calculateCaptureRatios({ fund, fundMonthlyReturns, benchmarkMonthlyReturns: benchmarkMonthlyReturns[years] });
    stats[`capture_ratio_up_${years}y`] = captureRatios.upsideCaptureRatio;
    stats[`capture_ratio_down_${years}y`] = captureRatios.downsideCaptureRatio;
    stats[`capture_ratio_${years}y`] = captureRatios.captureRatio;

    // stats[`std_${years}y`] = calculateStandardDeviationTrailing({ fund, monthlyReturns: fundMonthlyReturns }); // matches morningstar, valueresearchonline
    // stats['std_3y'] = calculateStandardDeviationTrailing({ fund, navsSorted, years: 3 }); // matches morningstar, valueresearchonline
    const ratios = calculateRatios({ fund, fundMonthlyReturns, benchmarkMonthlyReturns: benchmarkMonthlyReturns[years] });
    // console.log(fund.info.name, years, ratios);
    stats[`std_${years}y`] = ratios.std;
    stats[`alpha_${years}y`] = ratios.alpha;
    stats[`beta_${years}y`] = ratios.beta;
    stats[`sharpe_${years}y`] = ratios.sharpe;
    stats[`sortino_${years}y`] = ratios.sortino;
    stats[`treynor_${years}y`] = ratios.treynor;
    stats[`rsquared_${years}y`] = ratios.rsquared;
    stats[`info_ratio_${years}y`] = ratios.info_ratio;

    // TODO: daily (sharpely) vs monthly (morningstar)
    // const drawDown = calculateDrawdown({ fund, navsSorted, fundMonthlyReturns, startDate: '', endDate: '' });
    // const drawDown = calculateDrawdown({ fund, navsSorted, fundMonthlyReturns, startDate: subtractYears(new Date(), years), endDate: new Date() });
    const drawDown = calculateDrawdown({ fund, navsSorted, fundMonthlyReturns });
    stats[`max_dd_perc_${years}y`] = drawDown.maxDrawdownPercent;
    stats[`max_dd_peak_date_${years}y`] = drawDown.peakDate;
    stats[`max_dd_valley_date_${years}y`] = drawDown.valleyDate;
    // stats[`max_dd_recovery_date_${years}y`] = drawDown.recoveryDate;
    stats[`max_dd_duration_days_${years}y`] = drawDown.maxDurationDays;
    stats[`max_dd_duration_months_${years}y`] = drawDown.maxDurationMonths;
  });
  // tRatios.stop();

  return stats;
}


// Blanks sink to the bottom in BOTH directions - stats are empty until Calculate runs.
function compareValues(a, b, dir) {
  const aBlank = a == null || (typeof a === 'number' && !Number.isFinite(a));
  const bBlank = b == null || (typeof b === 'number' && !Number.isFinite(b));
  if (aBlank || bBlank) return aBlank && bBlank ? 0 : aBlank ? 1 : -1;

  const sign = dir === 'asc' ? 1 : -1;
  if (typeof a === 'string' || typeof b === 'string') return sign * String(a).localeCompare(String(b));
  return sign * (Number(a) - Number(b));
}




function Screener() {
  if (new URL(window.location.href).searchParams.has('reset')) {
    localStorage.setItem(STORAGE_KEY_FILTERS, '');
    localStorage.setItem(STORAGE_KEY_OPTIONS_INPUTS, '');
    localStorage.setItem(STORAGE_KEY_OPTIONS_CHARTS, '');
    localStorage.removeItem(STORAGE_KEY_BENCHMARK);
  };

  const [allFunds, setAllFunds] = useState([]);
  const [fundStats, setFundStats] = useState([]);
  const [benchmarkStats, setBenchmarkStats] = useState({});
  const [averageStats, setAverageStats] = useState({});
  // The pinned aggregate row can show the mean or the median of each column.
  const [avgMode, setAvgMode] = useState('avg');

  // const [filters, setFilters] = useState({
  //   categories: ['Equity Scheme - Large & Mid Cap Fund'],
  //   directRegular: 'exclude-regular',
  //   growthDividend: 'exclude-dividend',
  //   startDate: '2023-01-01',
  //   name: '',
  //   expression: '',
  //   onlyShortlist: false,
  //   onlyFavourites: false,
  // });
  const [filters, setFilters] = useState(() => {
    if (localStorage.getItem(STORAGE_KEY_FILTERS)) {
      try {
        const value = JSON.parse(localStorage.getItem(STORAGE_KEY_FILTERS));
        console.log(value);
        return value;
      } catch {
        // 
      }
    }
    return {
      amfiCategories: ['Equity Scheme - Large Cap Fund'],
      customCategories: [],
      directRegular: 'exclude-regular',
      growthDividend: 'exclude-dividend',
      startDate: `${new Date().getFullYear() - 3}-01-01`,
      name: '',
      expression: '',
      onlyShortlist: false,
      onlyFavourites: false,
    };
  });
  const [optionsInput, setOptionsInput] = useState(() => {
    if (new URL(window.location.href).searchParams.has('resetOptions')) localStorage.setItem(STORAGE_KEY_OPTIONS_INPUTS, '');

    if (localStorage.getItem(STORAGE_KEY_OPTIONS_INPUTS)) {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY_OPTIONS_INPUTS));
      } catch {
        // 
      }
    }

    return {
      // Only amounts and dates come preselected - windows, stats and ratios start empty
      // so the first visit walks through them (tooltips carry the definitions).
      rollingReturnsStartDate: '2015-01-01',
      rollingReturnsSipAmount: 1000,
      rollingReturnsYearsLumpsum: [],
      rollingReturnsYearsSip: [],
      ratiosYears: [],

      customLumpsumAmount: 1000,
      customLumpsumBuyDate: '2015-01-01',
      customLumpsumSellDate: dateToStr(new Date()),

      customSipAmount: 10000,
      customSipStartDate: '2015-01-01',
      customSipEndDate: dateToStr(new Date()),

      heatMap: true,

      // All column groups on by default - the Visualise section is for hiding, not discovering.
      statsGroupsToShow: [
        'trailing_short',
        'trailing_long',
        'annual',
        'custom',
        'rolling_lumpsum',
        'rolling_sip',
        'ratios',
      ],

      rollingReturnsStatsToShow: [],
      ratioStatsToShow: [],
    };
  });
  // Broad default; the picker sits at the top of Analyse. Persisted - '' (explicitly cleared) too.
  const [benchmark, setBenchmark] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY_BENCHMARK) ?? 'NIFTY_LARGEMIDCAP_250'; }
    catch { return 'NIFTY_LARGEMIDCAP_250'; }
  });

  const [shortlist, setShortlist] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY_SHORTLIST)
        ?? localStorage.getItem(STORAGE_KEY_SHORTLIST_LEGACY) ?? '[]'));
    }
    catch { return new Set(); }
  });
  const [favourites, setFavourites] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY_FAVORITES) || '[]')); }
    catch { return new Set(); }
  });
  const [sort, setSort] = useState({ by: null, dir: 'desc' });

  const [calculating, setCalculating] = useState(false);
  const [message, setMessage] = useState(null);
  const [progress, setProgress] = useState(null); // { done, total } while calculating

  const [rightTab, setRightTab] = useState('tables');
  // Snapshot of the calc-relevant inputs at the last completed calculation - drives Calculate's enabled state.
  const [calculatedSignature, setCalculatedSignature] = useState(null);

  const [collapsedCats, setCollapsedCats] = useState(() => new Set());
  function toggleCat(cat) {
    setCollapsedCats(prev => {
      const next = new Set(prev);
      next.has(cat) ? next.delete(cat) : next.add(cat);
      return next;
    });
  }

  const railRef = useRef(null);
  const [railWidth] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY_RAIL_WIDTH) || undefined; } catch { return undefined; }
  });

  // Sticky offsets for the two header rows and the pinned benchmark/average rows.
  const tableRef = useRef(null);
  useEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    const measure = () => {
      const headRows = table.querySelectorAll('thead tr');
      const h1 = headRows[0]?.offsetHeight ?? 0;
      const theadH = h1 + (headRows[1]?.offsetHeight ?? 0);
      const bmH = table.querySelector('.scr-pin-bm')?.offsetHeight ?? 0;
      table.style.setProperty('--h1', `${h1}px`);
      table.style.setProperty('--h2', `${theadH}px`);
      table.style.setProperty('--h3', `${theadH + bmH}px`);
      // name-column width: sticky group labels park just right of it
      const w1 = headRows[1]?.querySelector('th')?.offsetWidth ?? 300;
      table.style.setProperty('--w1', `${w1}px`);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  });

  // Fill the viewport below the nav so the two rails scroll independently.
  const shellRef = useRef(null);
  useEffect(() => {
    const el = shellRef.current;
    if (!el) return;
    const setHeight = () => { el.style.height = `${window.innerHeight - el.getBoundingClientRect().top - 12}px`; };
    setHeight();
    window.addEventListener('resize', setHeight);
    return () => window.removeEventListener('resize', setHeight);
  }, []);



  useEffect(() => {
    async function loadFunds() {
      const res = await fetch(FUNDS_URL);
      const data = await res.json();
      let fundsData = data.funds;

      fundsData = fundsData.map(processFund);

      // Drop funds whose latest NAV isn't from the current month (inactive / wound up)
      // const currentYM = new Date().toISOString().slice(0, 7); // "YYYY-MM"
      const today = new Date();
      fundsData = fundsData.filter(fund => (today - new Date(fund.latestNavDate)) <= 30 * 24 * 60 * 60 * 1000); // more than 30 days old

      setAllFunds(fundsData);
    }
    loadFunds();

    // async function loadFunds() {
    //   let fetchedFunds = (await fetch(FUNDS_URL).then(res => res.json())).funds
    //     .filter(f => f.category.match(/Large.*Mid/i))
    //     .filter(f => f.schemeName.match(/growth/i))
    //     .filter(f => f.schemeName.match(/direct/i))
    //     .map(f => ({ name: f.schemeName, amfiCode: f.schemeCode, category: f.category }));
    //   fetchedFunds = [
    //     { amfiCode: '118834', name: 'Mirae Asset Large & Midcap' },
    //     // { amfiCode: '120596', name: 'ICICI Prudential Large & Mid Cap' },
    //     // { amfiCode: '120357', name: 'Invesco India Large & Mid Cap' },
    //   ];
    //   console.log(fetchedFunds);
    //   setFunds(fetchedFunds);
    //   setFundStats(fetchedFunds.map(f => ({ fund: f, stats: {} })));
    // }
    // loadFunds();
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_FILTERS, JSON.stringify(filters));
  }, [filters]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_OPTIONS_INPUTS, JSON.stringify(optionsInput));
  }, [optionsInput]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_BENCHMARK, benchmark);
  }, [benchmark]);

  function toggleShortlist(amfiCode) {
    setShortlist(prev => {
      const next = new Set(prev);
      next.has(amfiCode) ? next.delete(amfiCode) : next.add(amfiCode);
      localStorage.setItem(STORAGE_KEY_SHORTLIST, JSON.stringify([...next]));
      return next;
    });
  }
  function toggleFavourites(amfiCode) {
    setFavourites(prev => {
      const next = new Set(prev);
      next.has(amfiCode) ? next.delete(amfiCode) : next.add(amfiCode);
      localStorage.setItem(STORAGE_KEY_FAVORITES, JSON.stringify([...next]));
      return next;
    });
  }

  function toggleSort(colId) {
    setSort(prev => {
      if (prev.by !== colId) return { by: colId, dir: 'desc' };
      if (prev.dir === 'desc') return { by: colId, dir: 'asc' };
      return { by: null, dir: 'desc' };
    });
  }
  const sortArrow = (colId) => (sort.by === colId ? (sort.dir === 'desc' ? ' ▾' : ' ▴') : '');
  const sortableTh = { cursor: 'pointer', _userSelect: 'none', padding: '10px'};


  // #region COLUMNS
  const cellStyle = {
    // height: '100%',
    // width: '100%',
    // boxSizing: 'border-box',
    // Text color comes from the row: dark ink only when a heat-map background is painted behind it.
    padding: 10,
    // fontWeight: 500,
  };
  const ALL_COLUMNS = [
    // group: null keeps it out of the dynamic columns, but makes the fixed Name header sortable
    { id: 'name', name: 'Name', group: null,
      value: row => row.info.name,
    },
    // { id: 'category', name: 'Category', group: 'info',
    //   value: row => row.fund.category,
    //   cell: row => <div>{row.info.category}</div>,
    // },
    // { id: 'launch', name: 'Launch Date', group: 'info',
    //   value: row => row.stats.launch_date,
    //   cell: row => {
    //     const years = Math.floor(row.stats.age);
    //     return <div>{dateToStr(row.stats?.launch_date)} ({years}Y {Math.round((row.stats?.age - years) * 12)}M)</div>;
    //   },
    // },
  ];

  ALL_COLUMNS.push({ id: 'ret_trail_1d', name: '1 D', group: 'trailing_short',
    sort: 'desc',
    type: 'returns_perc',
    color: 'returns',
    value: row => row.stats['ret_trail_1d'],
    cell: row => {
      const value = row.stats['ret_trail_1d'];
      return <div style={{ ...cellStyle }}><Amt val={value} /></div>;
    },
  });
  ALL_COLUMNS.push({ id: 'ret_trail_1w', name: '1 W', group: 'trailing_short',
    sort: 'desc',
    type: 'returns_perc',
    color: 'returns',
    value: row => row.stats['ret_trail_1w'],
    cell: row => {
      const value = row.stats['ret_trail_1w'];
      return <div style={{ ...cellStyle }}><Amt val={value} /></div>;
    },
  });
  TRAILING_RETURNS_MONTHS.forEach(months => {
    ALL_COLUMNS.push({
      id: `ret_trail_${months}m`,
      name: `${months}M`,
      group: 'trailing_short',
      sort: 'desc',
      type: 'returns_perc',
      color: 'returns',
      value: row => row.stats[`ret_trail_${months}m`],
      cell: row => {
        const value = row.stats[`ret_trail_${months}m`];
        return <div style={{ ...cellStyle }}><Amt val={value} /></div>;
      },
    });
  });


  ALL_COLUMNS.push({ id: 'ret_lifetime', name: 'Lifetime', group: 'trailing_long',
    sort: 'desc',
    type: 'returns_perc',
    color: 'returns',
    value: row => row.stats['ret_lifetime'],
    cell: row => {
      const value = row.stats['ret_lifetime'];
      return <div style={{ ...cellStyle }}><Amt val={value} /></div>;
    },
  });
  ALL_COLUMNS.push({ id: 'ret_ytd', name: 'YTD', group: 'trailing_long',
    sort: 'desc',
    type: 'returns_perc',
    color: 'returns',
    value: row => row.stats['ret_ytd'],
    cell: row => {
      const value = row.stats['ret_ytd'];
      return <div style={{ ...cellStyle }}><Amt val={value} /></div>;
    },
  });
  TRAILING_RETURNS_YEARS.forEach(years => {
    ALL_COLUMNS.push({
      id: `ret_trail_${years}y`,
      name: `${years}Y`,
      group: 'trailing_long',
      sort: 'desc',
      type: 'returns_perc',
      color: 'returns',
      value: row => row.stats[`ret_trail_${years}y`],
      cell: row => {
        const value = row.stats[`ret_trail_${years}y`];
        return <div style={{ ...cellStyle }}><Amt val={value} /></div>;
      },
    });
  });
  TRAILING_RETURNS_YEARS.forEach(years => {
    ALL_COLUMNS.push({
      id: `ret_trail_sip_${years}y`,
      name: `SIP ${years}Y`,
      group: 'trailing_long',
      sort: 'desc',
      type: 'returns_perc',
      color: 'returns',
      value: row => row.stats[`ret_trail_sip_${years}y`],
      cell: row => {
        const value = row.stats[`ret_trail_sip_${years}y`];
        return <div style={{ ...cellStyle }}><Amt val={value} /></div>;
      },
    });
  });

  const currentYear = (new Date()).getFullYear();
  for (let year = currentYear - 10; year < currentYear; year++) {
    ALL_COLUMNS.push({
      id: `ret_annual_${year}`,
      name: `${year}`,
      group: 'annual',
      sort: 'desc',
      type: 'returns_perc',
      color: 'returns',
      value: row => row.stats[`ret_annual_${year}`],
      cell: row => {
        const value = row.stats[`ret_annual_${year}`];
        return <div style={{ ...cellStyle }}><Amt val={value} /></div>;
      },
    });
  }

  ALL_COLUMNS.push({
    id: 'ret_cust_lump_cagr',
    name: 'Custom Lumpsum',
    group: 'custom',
    sort: 'desc',
    type: 'returns_perc',
    color: 'returns',
    value: row => row.stats['ret_cust_lump_cagr'],
    cell: row => {
      const value = row.stats['ret_cust_lump_cagr'];
      return <div style={{ ...cellStyle }}>
        <Pct val={value} perc={false} /><br /><Amt val={row.stats['ret_cust_lump_value']} />
      </div>;
    },
  });
  ALL_COLUMNS.push({
    id: 'ret_cust_sip_xirr',
    name: 'Custom SIP',
    group: 'custom',
    sort: 'desc',
    type: 'returns_perc',
    color: 'returns',
    value: row => row.stats['ret_cust_sip_xirr'],
    cell: row => {
      const value = row.stats['ret_cust_sip_xirr'];
      return <div style={{ ...cellStyle }}><Pct val={value} perc={false} /><br /><Amt val={row.stats['ret_cust_sip_value']} dec={0} /></div>;
    },
  });

  optionsInput.rollingReturnsYearsLumpsum?.forEach(years => {
    rollingReturnsStatsOptions.forEach((stat) => {
      const key = stat.id;
      // if (optionsInput.rollingReturnsStatsToShow.includes(key)) {}
      ALL_COLUMNS.push({
        id: `rr_lump_${years}y_${key}`,
        name: `RR ${years}Y ${stat.label}`,
        group: 'rolling_lumpsum',
        sort: stat.sort,
        type: stat.type,
        color: stat.color,
        value: row => row.stats[`rr_lump_${years}y_${key}`],
        cell: row => {
          // const color = percentColor(row.stats[`rr_lump_${years}y_${stat}_perc`]/100)
          // const color = stat.returnsColor ? returnsColor(row.stats[`rr_lump_${years}y_${key}`]) : '';
          return <div style={{ ...cellStyle }}>
            {/* <Pct val={row.stats[`rr_lump_${years}y_${key}`]} perc={false} /> */}
            {formatNumber(row.stats[`rr_lump_${years}y_${key}`])}
          </div>;
        },
      });
    });
  });

  optionsInput.rollingReturnsYearsSip?.forEach(years => {
    rollingReturnsStatsOptions.forEach((stat) => {
      const key = stat.id;
      // if (optionsInput.rollingReturnsStatsToShow.includes(key)) {}
      ALL_COLUMNS.push({
        id: `rr_sip_${years}y_${key}`,
        name: `SIP RR ${years}Y ${stat.label}`,
        group: 'rolling_sip',
        sort: stat.sort,
        type: stat.type,
        color: stat.color,
        value: row => row.stats[`rr_sip_${years}y_${key}`],
        cell: row => {
          // const color = stat.returnsColor ? returnsColor(row.stats[`rr_sip_${years}y_${key}`]) : '';
          return <div style={{ ...cellStyle }}>
            <Pct val={row.stats[`rr_sip_${years}y_${key}`]} perc={false} />
          </div>;
        },
      });
    });
  });

  // ['std_3y', 'alpha_3y', 'beta_3y', 'sharpe_3y', 'sortino_3y', 'treynor_3y', 'rsquared_3y', 'info_ratio_3y'].forEach(stat => {
  //   ALL_COLUMNS.push({
  //     id: stat,
  //     name: stat.replace(/_/g, ' ').toUpperCase(),
  //     group: 'risk',
  //     value: row => row.stats[stat],
  //     cell: row => <div style={{ ...cellStyle }}><Pct val={row.stats[stat]} perc={false} /></div>,
  //   });
  // });
  optionsInput.ratiosYears?.forEach(years => {
    // ratioStatsOptions.forEach((stat) => {
    //   const key = stat.id;
    //   if (optionsInput.ratioStatsToShow.includes(key)) {
    //     ALL_COLUMNS.push({
    //       id: `rr_lump_${years}y_${key}`,
    //       name: `RR ${years}Y ${stat.label}`,
    //       group: 'rolling_lumpsum',
    //       color: stat.color,
    //       value: row => row.stats[`rr_lump_${years}y_${key}`],
    //       cell: row => {
    //         // const color = percentColor(row.stats[`rr_lump_${years}y_${stat}_perc`]/100)
    //         // const color = stat.returnsColor ? returnsColor(row.stats[`rr_lump_${years}y_${key}`]) : '';
    //         return <div style={{ ...cellStyle }}>
    //         {/* <Pct val={row.stats[`rr_lump_${years}y_${key}`]} perc={false} /> */}
    //         {formatNumber(row.stats[`rr_lump_${years}y_${key}`])}
    //       </div>;
    //       },
    //     });
    //   }
    // });

    ALL_COLUMNS.push({
      id: `capture_ratio_${years}y`,
      name: `Capture Ratio ${years}Y (hi)`,
      group: 'ratios',
      sort: 'desc',
      value: row => row.stats[`capture_ratio_${years}y`],
      cell: row => {
        const value = row.stats[`capture_ratio_${years}y`];
        return (<div style={{ ...cellStyle }}>
          <Amt val={value} /><br />
          <Pct val={row.stats[`capture_ratio_up_${years}y`]} dec={0} perc={false} /> / <Pct val={row.stats[`capture_ratio_down_${years}y`]} dec={0} perc={false} />
        </div>);
      },
    });
    ALL_COLUMNS.push({
      id: `std_${years}y`,
      name: `Std Dev ${years}Y (low)`,
      group: 'ratios',
      sort: 'asc',
      value: row => row.stats[`std_${years}y`],
      cell: row => <div style={{ ...cellStyle }}><Pct val={row.stats[`std_${years}y`]} perc={false} /></div>,
    });
    ALL_COLUMNS.push({
      id: `beta_${years}y`,
      name: `Beta ${years}Y (med)`,
      group: 'ratios',
      sort: 'asc',
      value: row => row.stats[`beta_${years}y`],
      cell: row => <div style={{ ...cellStyle }}><Pct val={row.stats[`beta_${years}y`]} perc={false} /></div>,
    });
    ALL_COLUMNS.push({
      id: `rsquared_${years}y`,
      name: `R-Squared ${years}Y (hi)`,
      group: 'ratios',
      sort: 'desc',
      value: row => row.stats[`rsquared_${years}y`],
      cell: row => <div style={{ ...cellStyle }}><Pct val={row.stats[`rsquared_${years}y`]} perc={false} /></div>,
    });
    ALL_COLUMNS.push({
      id: `alpha_${years}y`,
      name: `Alpha ${years}Y (hi)`,
      group: 'ratios',
      sort: 'desc',
      value: row => row.stats[`alpha_${years}y`],
      cell: row => <div style={{ ...cellStyle }}><Pct val={row.stats[`alpha_${years}y`]} perc={false} /></div>,
    });
    ALL_COLUMNS.push({
      id: `sharpe_${years}y`,
      name: `Sharpe ${years}Y (hi)`,
      group: 'ratios',
      sort: 'desc',
      value: row => row.stats[`sharpe_${years}y`],
      cell: row => <div style={{ ...cellStyle }}><Pct val={row.stats[`sharpe_${years}y`]} perc={false} /></div>,
    });
    ALL_COLUMNS.push({
      id: `sortino_${years}y`,
      name: `Sortino ${years}Y (hi)`,
      group: 'ratios',
      sort: 'desc',
      value: row => row.stats[`sortino_${years}y`],
      cell: row => <div style={{ ...cellStyle }}><Pct val={row.stats[`sortino_${years}y`]} perc={false} /></div>,
    });
    // ALL_COLUMNS.push({
    //   id: `treynor_${years}y`,
    //   name: `Treynor ${years}Y`,
    //   group: 'ratios',
    //   sort: 'desc',
    //   value: row => row.stats[`treynor_${years}y`],
    //   cell: row => <div style={{ ...cellStyle }}><Pct val={row.stats[`treynor_${years}y`]} perc={false} /></div>,
    // });
    // ALL_COLUMNS.push({
    //   id: `info_ratio_${years}y`,
    //   name: `Info Ratio ${years}Y`,
    //   group: 'ratios',
    //   sort: 'desc',
    //   value: row => row.stats[`info_ratio_${years}y`],
    //   cell: row => <div style={{ ...cellStyle }}><Pct val={row.stats[`info_ratio_${years}y`]} perc={false} /></div>,
    ALL_COLUMNS.push({
      id: `max_dd_perc_${years}y`,
      name: `Max Drawdown % ${years}Y (low)`,
      group: 'ratios',
      sort: 'asc',
      value: row => row.stats[`max_dd_perc_${years}y`],
      cell: row => <div style={{ ...cellStyle }}>
        <Pct val={-row.stats[`max_dd_perc_${years}y`]} perc={false} />
        <div>{row.stats[`max_dd_duration_months_${years}y`]}M</div>
        <div>{row.stats[`max_dd_peak_date_${years}y`]} - {row.stats[`max_dd_valley_date_${years}y`]}</div>
      </div>,
    });
  });


  const ALL_COLUMN_GROUPS = [...new Set(ALL_COLUMNS.map(col => col.group).filter(Boolean))];
  // const [columnsToShow, setColumnsToShow] = useState(ALL_COLUMNS.filter(col => col.default).map(col => (col.id)));
  // const [statsGroupsToShow, setStatsGroupsToShow] = useState(['info', 'trailing', 'annual', 'rolling_lumpsum', 'rolling_sip', 'capture', 'risk']);

  // let visibleColumns = ALL_COLUMNS.filter(col => optionsInput.statsGroupsToShow?.includes(col.group));
  // TODO: remove rolling and ratio stats
  // optionsInput.rollingReturnsStatsToShow
  // optionsInput.ratioStatsToShow
  // visibleColumns = visibleColumns.filter(col => {
  //   if (col.group === 'rolling_lumpsum') return optionsInput.rollingReturnsStatsToShow?.includes(col.id.replace('rolling_', ''));
  //   return true;
  // });
  let visibleColumns = ALL_COLUMNS.filter(col => {
    if (!optionsInput.statsGroupsToShow?.includes(col.group)) return false;
    if (col.group === 'rolling_lumpsum' || col.group === 'rolling_sip') {
      for (let st of optionsInput.rollingReturnsStatsToShow) {
        if (col.id.endsWith(st)) return true;
      }
      return false;
    }
    if (col.group === 'ratios') {
      for (let st of optionsInput.ratioStatsToShow) {
        if (col.id.startsWith(st)) return true;
      }
      return false;
    }

    return true;
  });

  // #endregion COLUMNS



  const filteredFunds = useMemo(() => {
    // console.time('filterFunds');
    let filtered = allFunds
      // .map(fund => processFund(fund))
      .filter(fund => filterFund(fund, filters, shortlist, favourites));
    filtered = filtered.map(fund => {
      const stats = fundStats[fund.amfiCode] ?? {};
      return {
        info: fund,
        stats,
      };
    });
    // console.timeEnd('filterFunds');
    return filtered;
  // }, [allFunds, filters, fundStats, onlyFavs, favourites, onlyShortlist, shortlist]);
  }, [allFunds, filters, fundStats, shortlist, favourites]);

  const sortColumn = ALL_COLUMNS.find(col => col.id === sort.by);
  let sortedFunds = sortColumn
    ? [...filteredFunds].sort((a, b) => compareValues(sortColumn.value(a), sortColumn.value(b), sort.dir))
    : filteredFunds;
  // sortedFunds = [{ info: { name: benchmark }, stats: benchmarkStats }, ...sortedFunds];

  // Funds grouped by category for the table; groups collapse via collapsedCats.
  const fundGroupsMap = new Map();
  sortedFunds.forEach(fund => {
    const cat = fund.info.category ?? 'Uncategorised';
    if (!fundGroupsMap.has(cat)) fundGroupsMap.set(cat, []);
    fundGroupsMap.get(cat).push(fund);
  });
  const fundGroups = [...fundGroupsMap.entries()];

  // Charts always plot saved funds. The "show only saved" checkboxes double as the source
  // picker: either checked narrows charts to that list, neither checked means both lists.
  const anySavedFilter = filters.onlyShortlist || filters.onlyFavourites;
  const plotFavourites = anySavedFilter ? filters.onlyFavourites : true;
  const plotShortlist = anySavedFilter ? filters.onlyShortlist : true;
  const graphFunds = sortedFunds
    .filter(f => (plotFavourites && favourites.has(f.info.amfiCode)) || (plotShortlist && shortlist.has(f.info.amfiCode)))
    .map(f => ({ amfiCode: f.info.amfiCode, name: f.info.name, stats: f.stats }));

  // let categories = [...new Set(allFunds.map(processFund).map(f => f.category))];
  function sortCategories(cats) {
    return cats.sort((a, b) => {
    // sort categories by importance: Equity and Other categories first, then alphabetically

      // const importantCategoryA = a.match(/^equity/i) || a.match(/^other/i) || a.match(/^elss/i);
      const importantCategoryA = a.startsWith('Equity') || a.startsWith('Other');
      const importantCategoryB = b.startsWith('Equity') || b.startsWith('Other');
      if (importantCategoryA === importantCategoryB) return a.localeCompare(b);
      if (importantCategoryA) return -1;
      if (importantCategoryB) return 1;
    });
  }
  const amfiCategories = sortCategories([...new Set(allFunds.map(f => f.amfiCategory))]);
  const customCategories = sortCategories([...new Set(allFunds.map(f => f.customCategory))]);
  // The scheme prefix ("Equity Scheme - ", "Equity : ") ate most of the option width and left the
  // labels clipped - render it once as an <optgroup> instead. Option values stay the full name.
  const groupCatOptions = (cats, sep) => {
    const groups = new Map();
    cats.forEach(cat => {
      const idx = cat.indexOf(sep);
      const head = idx === -1 ? 'Other' : cat.slice(0, idx);
      const tail = idx === -1 ? cat : cat.slice(idx + sep.length);
      if (!groups.has(head)) groups.set(head, []);
      groups.get(head).push({ cat, label: tail });
    });
    return [...groups.entries()];
  };
  // console.log({amfiCategories});
  // console.log({customCategories});



  // Only these inputs feed the calculation. Narrowing filters, column pickers and heat map are
  // display-only, so they never re-enable Calculate.
  const CALC_KEYS = [
    'rollingReturnsStartDate', 'rollingReturnsSipAmount', 'rollingReturnsYearsLumpsum', 'rollingReturnsYearsSip',
    'ratiosYears',
    'customLumpsumAmount', 'customLumpsumBuyDate', 'customLumpsumSellDate',
    'customSipAmount', 'customSipStartDate', 'customSipEndDate',
  ];
  const calcSignature = JSON.stringify({ benchmark, ...Object.fromEntries(CALC_KEYS.map(key => [key, optionsInput[key]])) });
  // Widening the narrowing filters can pull in funds that were never calculated - those need a run too.
  const missingStats = filteredFunds.filter(f => !Object.keys(f.stats).length).length;
  const needsCalc = calculatedSignature === null || calcSignature !== calculatedSignature || missingStats > 0;
  const calcTitle = calculating ? 'Calculating…'
    : !benchmark ? 'Pick a benchmark first (Analyse section) — alpha, beta, capture and outperformance are all measured against it'
      : !needsCalc ? 'Everything in view is calculated. Narrowing down only filters the list — it never needs recalculating.'
        : calculatedSignature !== null && calcSignature === calculatedSignature ? `${missingStats} fund${missingStats === 1 ? ' has' : 's have'} no stats yet (they entered the list after the last calculation)`
          : 'A Personalise / Analyse setting changed — results need recalculating';

  const hasCalculated = calculatedSignature !== null;
  // Before the first Calculate every stat cell would be blank - show just the fund list.
  const shownColumns = hasCalculated ? visibleColumns : [];

  // Where the cohort average sits (0..1, direction-adjusted) per column - the heat map's pivot.
  const heatCenter = {};
  if (optionsInput.heatMap && hasCalculated) {
    shownColumns.forEach(col => {
      if (!col.sort) return;
      const avg = averageStats[col.id];
      if (!Number.isFinite(avg)) return;
      let low = Infinity;
      let high = -Infinity;
      filteredFunds.forEach(f => {
        const value = f.stats[col.id];
        if (Number.isFinite(value)) {
          if (value < low) low = value;
          if (value > high) high = value;
        }
      });
      if (!(high > low)) return;
      const rel = (avg - low) / (high - low);
      heatCenter[col.id] = col.sort === 'asc' ? 1 - rel : rel;
    });
  }

  // Median for the pinned aggregate row. Display-side, over the funds currently in view
  // (the mean row is a calc-time snapshot of the calculated cohort - close, not identical).
  const medianStats = {};
  if (hasCalculated && avgMode === 'median') {
    const byKey = {};
    filteredFunds.forEach(f => {
      Object.entries(f.stats).forEach(([key, value]) => {
        if (Number.isFinite(value)) (byKey[key] = byKey[key] ?? []).push(value);
      });
    });
    Object.entries(byKey).forEach(([key, values]) => {
      values.sort((a, b) => a - b);
      const mid = Math.floor(values.length / 2);
      medianStats[key] = values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
    });
  }

  // One-line recaps shown on collapsed sections.
  const catShort = cat => (cat ?? '').split(' - ').pop();
  const listShort = arr => arr?.length ? `${catShort(arr[0])}${arr.length > 1 ? ` +${arr.length - 1}` : ''}` : null;
  const PLAN_LABELS = { direct: 'Direct', regular: 'Regular', 'exclude-regular': 'No regular', 'exclude-direct': 'No direct' };
  const OPTION_LABELS = { growth: 'Growth', dividend: 'Dividend', 'exclude-dividend': 'No dividend', 'exclude-growth': 'No growth' };
  const narrowSummary = [
    listShort(filters.amfiCategories) ?? listShort(filters.customCategories) ?? 'All categories',
    PLAN_LABELS[filters.directRegular],
    OPTION_LABELS[filters.growthDividend],
    filters.startDate && `≤ ${filters.startDate.slice(0, 4)}`,
    filters.name && `“${filters.name}”`,
    filters.onlyShortlist && 'Only shortlist',
    filters.onlyFavourites && 'Only favourites',
  ].filter(Boolean).join(' · ');
  const personaliseSummary = `SIP ${formatNumber(optionsInput.customSipAmount, 0)}/m · Lumpsum ${formatNumber(optionsInput.customLumpsumAmount, 0)}`;
  const analyseSummary = [
    benchmark || 'No benchmark yet',
    optionsInput.rollingReturnsYearsLumpsum?.length ? `RR ${optionsInput.rollingReturnsYearsLumpsum.join('/')}Y` : null,
    optionsInput.rollingReturnsYearsSip?.length ? `SIP RR ${optionsInput.rollingReturnsYearsSip.join('/')}Y` : null,
    optionsInput.ratiosYears?.length ? `Ratios ${optionsInput.ratiosYears.join('/')}Y` : null,
  ].filter(Boolean).join(' · ');
  const visualiseSummary = [
    rightTab === 'tables' ? 'Table' : 'Charts',
    (filters.onlyShortlist || filters.onlyFavourites) && 'saved only',
    optionsInput.heatMap && hasCalculated && 'heat map',
  ].filter(Boolean).join(' · ');

  const options = {
    statsGroupsToShow: optionsInput.statsGroupsToShow,

    rrLumpsumStartDate: optionsInput.rollingReturnsStartDate,
    rrLumpsumWindows: optionsInput.rollingReturnsYearsLumpsum,
    rrSipStartDate: optionsInput.rollingReturnsStartDate,
    rrSipAmount: optionsInput.rollingReturnsSipAmount,
    rrSipWindows: optionsInput.rollingReturnsYearsSip,

    // rrStatsToShow: optionsInput.rollingReturnStatsToShow,

    // captureRatioYears: optionsInput.captureRatioYears,
    ratiosYears: optionsInput.ratiosYears,

    customLumpsumAmount: optionsInput.customLumpsumAmount,
    customLumpsumBuyDate: optionsInput.customLumpsumBuyDate,
    customLumpsumSellDate: optionsInput.customLumpsumSellDate,

    customSipAmount: optionsInput.customSipAmount,
    customSipStartDate: optionsInput.customSipStartDate,
    customSipEndDate: optionsInput.customSipEndDate,
  };
  // Wrapper so a failed run can't leave the button stuck on "Calculating".
  async function calculateAll() {
    try {
      await runCalculation();
      setCalculatedSignature(calcSignature);
    } catch (err) {
      console.error(err);
      setMessage(`Calculation failed: ${err?.message ?? err}`);
    } finally {
      setCalculating(false);
      setProgress(null);
    }
  }

  async function runCalculation() {
    setCalculating(true);
    const startTime = new Date();

    const today = new Date();

    const benchmarkNavsMap = await getIndexNav(benchmark ?? 'NIFTY_500');
    const benchmarkNavsSorted = toNavsSorted(benchmarkNavsMap);

    // NOTE: calculate benchmark stats ONCE
    const benchmarkLumpsumRR = {};
    const benchmarkSipRR = {};
    const benchmarkMonthlyReturns = {};
    options.rrLumpsumWindows.forEach(years => {
      benchmarkLumpsumRR[years] = generateRollingReturnLumpsumEntries({
        navsMap: benchmarkNavsMap,
        navsSorted: benchmarkNavsSorted,
        frequency: 'daily',
        startDate: options.rrLumpsumStartDate,
        years,
      });
    });
    options.rrSipWindows.forEach(years => {
      benchmarkSipRR[years] = generateRollingReturnSipEntries({
        navsMap: benchmarkNavsMap,
        navsSorted: benchmarkNavsSorted,
        frequency: 'daily',
        startDate: options.rrSipStartDate,
        sipAmount: options.rrSipAmount,
        years,
      });
    });
    options.ratiosYears.forEach(years => {
      const endMonth = dateToStr(subtractMonths(today, 1)).substring(0, 7); // previous (complete) month
      const startMonth = dateToStr(subtractMonths(today, years * 12)).substring(0, 7); // previous month, n years back
      benchmarkMonthlyReturns[years] = generateMonthlyReturns({ fund: { name: benchmark }, navsSorted: benchmarkNavsSorted, startMonth, endMonth });
    });

    console.log();




    let count = 1;
    const fundStatsData = await Promise.all(filteredFunds.map(async (fund, i) => {
      // Stagger by the map index, not `count`: all of these callbacks start synchronously while
      // count is still 1, so staggering on it made every fund compute in the same tick - one long
      // main-thread block ("Page unresponsive") instead of the intended one-fund-per-task pacing.
      await new Promise(resolve => setTimeout(resolve, i * 10)); // wait to allow UI to update

      const navsMap = await getFundNav(fund.info.amfiCode);
      const navsSorted = toNavsSorted(navsMap);

      const tFundStats = new Date();
      const stats = calculateStats({
        fund,
        navsMap,
        navsSorted,
        benchmarkNavsMap,
        benchmarkNavsSorted,

        benchmarkLumpsumRR,
        benchmarkSipRR,
        benchmarkMonthlyReturns,

        today,

        options,
      });
      // console.log(`${count}/${filteredFunds.length} STATS [${fund.info.name}]`, (new Date() - tFundStats), 'ms');
      setMessage(`Calculated stats for ${count}/${filteredFunds.length} [${fund.info.name}]`);
      setProgress({ done: count, total: filteredFunds.length });

      count++;

      setFundStats((prev) => {
        return { ...prev, [fund.info.amfiCode]: stats };
      });

      return { info: fund.info, stats };
    }));



    // BENCHMARK STATS
    const benchmarkStatsData = calculateStats({
      fund: {
        info: { name: benchmark },
      },
      navsMap: benchmarkNavsMap,
      navsSorted: benchmarkNavsSorted,
      benchmarkNavsMap,
      benchmarkNavsSorted,
      benchmarkLumpsumRR,
      benchmarkSipRR,
      benchmarkMonthlyReturns,
      today,
      options,
    });
    // console.log({benchmarkStatsData});
    setBenchmarkStats(benchmarkStatsData);



    // AVERAGE STATS
    const averages = {};
    const allStatsValues = {};
    fundStatsData.forEach(f => {
      Object.keys(f.stats).forEach(key => {
        const value = f.stats[key];
        if (Number.isFinite(value)) {
          allStatsValues[key] = allStatsValues[key] ?? [];
          allStatsValues[key].push(value);
        };
      });
    });
    Object.keys(allStatsValues).forEach(key => {
      averages[key] = mean(allStatsValues[key]);
    });
    // ALL_COLUMNS.forEach(col => {
    //   const key = col.id;
    //   averages[key] = mean(fundStatsData.map(f => f.stats[key]).filter(Number.isFinite));
    // });
    // console.log({allStatsValues, averages});
    setAverageStats(averages);



    // add RANK/relative percentage
    const statsValues = {};
    ALL_COLUMNS.forEach(col => {
      const key = col.id;
      const sortedValues = fundStatsData.map(f => f.stats[key]).sort((a, b) => a - b);
      statsValues[key] = sortedValues;
    });
    fundStatsData.forEach(fund => {
      ALL_COLUMNS.forEach(col => {
        const key = col.id;
        const val = fund.stats[key];
        fund.stats[`${key}__rank`] = (col.sort === 'asc') ? statsValues[key].indexOf(val) + 1 : statsValues[key].length - statsValues[key].indexOf(val);
        // // rank to relative percentage
        // f.stats[`${key}__rel`] = (statsValues[key].length - f.stats[`${key}__rank`]) / (statsValues[key].length - 1);
        const low =  statsValues[key][0];
        const high = statsValues[key][statsValues[key].length - 1];
        const perc = +formatNumber((val - low) / (high - low));
        fund.stats[`${key}__rel`] = +formatNumber((col.sort === 'asc') ? 1 - perc : perc);
      });
    });





    // optionsInput.ratiosYears.forEach(years => {
    //   const highToLowStats = ['cap_ratio', 'alpha', 'rsquared', 'sharpe', 'sortino'];
    //   const lowToHighStats = ['std']; // 'beta'
    //   highToLowStats.forEach(stat => {
    //     const key = `${stat}_${years}y`;
    //     const sortedValues = fundStatsData.map(f => f.stats[key]).sort((a, b) => a - b);
    //     fundStatsData.forEach((f, i) => {
    //       fundStatsData[i].stats[`${key}_perc`] = (f.stats[key] - sortedValues[0]) / (sortedValues[sortedValues.length - 1] - sortedValues[0]);
    //     });
    //   });
    //   lowToHighStats.forEach(stat => {
    //     const key = `${stat}_${years}y`;
    //     const sortedValues = fundStatsData.map(f => f.stats[key]).sort((a, b) => b - a);
    //     fundStatsData.forEach((f, i) => {
    //       fundStatsData[i].stats[`${key}_perc`] = (f.stats[key] - sortedValues[0]) / (sortedValues[sortedValues.length - 1] - sortedValues[0]);
    //     });
    //   });

    //   // ['std', 'alpha', 'beta', 'rsquared', 'sharpe', 'sortino'].forEach(stat => {
    //   //   const key = `${stat}_${years}y`;
    //   //   const sorted = [...fundStatsData].sort((a, b) => a.stats[key] - b.stats[key]);
    //   //   sorted.forEach((fund, i) => {
    //   //     const origFundRef = fundStatsData.find(f => f.info.amfiCode === fund.info.amfiCode);
    //   //     if (i > 0 && fund.stats[key] === sorted[i - 1].stats[key]) {
    //   //       // If value matches previous item, share the same rank (Dense Ranking)
    //   //       origFundRef.stats[`${key}_rank`] = sorted[i - 1].stats[`${key}_rank`];
    //   //     } else {
    //   //       // Otherwise, assign current position as rank (Standard Competition Ranking)
    //   //       origFundRef.stats[`${key}_rank`] = i + 1;
    //   //     }
    //   //   });
    //   // });
    // });
    // console.log({fundStatsData});
    setFundStats(fundStatsData.reduce((acc, fund) => {
      acc[fund.info.amfiCode] = fund.stats;
      return acc;
    }, {}));




    // console.log({filters, options, visibleColumns, fundStatsData});
    const duration = new Date() - startTime;
    console.log('Time taken:', duration);
    setMessage(`Calculated in ${duration/1000} seconds`);
  }



  return (
    <div className="screener" ref={shellRef}>

      {/* ---------- LEFT RAIL ---------- */}
      <aside className="scr-left" ref={railRef} style={railWidth ? { width: railWidth } : undefined}>
        <div className="scr-logo">FUNDAMENTALS</div>

        <div className="scr-left-scroll">

          <Section title="Narrow down" summary={narrowSummary} hint="Filters the fund list. Narrowing never needs recalculating.">
            <fieldset className="scr-fieldset">
              <details className="scr-mini">
                <summary>AMFI categories</summary>
                {/* "All" has value "" - keep it out of the filter list or nothing matches.
                    AMFI and Custom are two categorisations of the same universe: they AND together,
                    so picking in one clears the other to avoid an accidental empty intersection. */}
                <select multiple size={8} value={filters.amfiCategories} onChange={e => setFilters((prev) => ({...prev, amfiCategories: Array.from(e.target.selectedOptions, option => option.value).filter(Boolean), customCategories: []}))} style={{ appearance: 'base-select' }}>
                  <option value="">All</option>
                  {groupCatOptions(amfiCategories, ' - ').map(([head, items]) => (
                    <optgroup key={head} label={head}>
                      {items.map(({ cat, label }) => {
                        const catFunds = allFunds.filter(f => f.amfiCategory === cat);
                        return <option key={cat} value={cat} title={cat}>{label} ({catFunds.length})</option>;
                      })}
                    </optgroup>
                  ))}
                </select>
              </details>
              <details className="scr-mini" open>
                <summary>Custom categories</summary>
                <select multiple size={8} value={filters.customCategories} onChange={e => setFilters((prev) => ({...prev, customCategories: Array.from(e.target.selectedOptions, option => option.value).filter(Boolean), amfiCategories: []}))} style={{ appearance: 'base-select' }}>
                  <option value="">All</option>
                  {groupCatOptions(customCategories, ' : ').map(([head, items]) => (
                    <optgroup key={head} label={head}>
                      {items.map(({ cat, label }) => {
                        const catFunds = allFunds.filter(f => f.customCategory === cat);
                        return <option key={cat} value={cat} title={cat}>{label} ({catFunds.length})</option>;
                      })}
                    </optgroup>
                  ))}
                </select>
              </details>

              <Field label="Plan" tip={'Parsed from the scheme name — 4,290 of ~14,600 funds name neither plan.\n"Direct"/"Regular" keep only funds that say so; "No regular" also keeps the unlabelled ones (hence five options, not two).'}>
                <RadioChips name="scr-plan" value={filters.directRegular}
                  onChange={value => setFilters((prev) => ({...prev, directRegular: value}))}
                  options={[
                    { value: '', label: 'All' },
                    { value: 'direct', label: 'Direct' },
                    { value: 'regular', label: 'Regular' },
                    { value: 'exclude-regular', label: 'No regular' },
                    { value: 'exclude-direct', label: 'No direct' },
                  ]} />
              </Field>

              <Field label="Option" tip={'Parsed from the scheme name — some funds name neither growth nor IDCW/dividend.\n"No dividend" keeps growth + unlabelled funds; "Growth" keeps only funds that say growth.'}>
                <RadioChips name="scr-payout" value={filters.growthDividend}
                  onChange={value => setFilters((prev) => ({...prev, growthDividend: value}))}
                  options={[
                    { value: '', label: 'All' },
                    { value: 'growth', label: 'Growth' },
                    { value: 'dividend', label: 'Dividend' },
                    { value: 'exclude-dividend', label: 'No dividend' },
                    { value: 'exclude-growth', label: 'No growth' },
                  ]} />
              </Field>

              <Field label="Vintage — older than" tip={DEFS.vintage}>
                <input type="date" value={filters.startDate} onChange={e => setFilters((prev) => ({...prev, startDate: e.target.value}))} />
              </Field>

              <Field label="Name">
                <input type="search" value={filters.name} onChange={e => setFilters((prev) => ({...prev, name: e.target.value}))} />
              </Field>

              <details className="scr-mini">
                <summary>Advanced — query expression</summary>
                <textarea rows={2} value={filters.expression} onChange={e => setFilters((prev) => ({...prev, expression: e.target.value}))} />
                <div className="scr-hint">JS over fund fields, must end with ;</div>
              </details>
            </fieldset>
          </Section>

          <Section title="Personalise" summary={personaliseSummary} hint="Your own SIP / lumpsum scenario — feeds the Custom columns. Changing these needs a recalculation.">
            <SubSection title="SIP" tip={DEFS.customSip}
              summary={`${formatNumber(optionsInput.customSipAmount, 0)}/m · ${optionsInput.customSipStartDate} → ${optionsInput.customSipEndDate}`}>
              <Field label="Monthly amount">
                <input type="number" value={optionsInput.customSipAmount ?? ''} onChange={(e) => setOptionsInput(prev => ({ ...prev, customSipAmount: Number(e.target.value) }))} />
              </Field>
              <Field label="Start date">
                <input type="date" value={optionsInput.customSipStartDate ?? ''} onChange={(e) => setOptionsInput(prev => ({ ...prev, customSipStartDate: e.target.value }))} />
              </Field>
              <Field label="End date">
                <input type="date" value={optionsInput.customSipEndDate ?? ''} onChange={(e) => setOptionsInput(prev => ({ ...prev, customSipEndDate: e.target.value }))} />
              </Field>
            </SubSection>

            <SubSection title="Lumpsum" tip={DEFS.customLumpsum}
              summary={`${formatNumber(optionsInput.customLumpsumAmount, 0)} · ${optionsInput.customLumpsumBuyDate} → ${optionsInput.customLumpsumSellDate}`}>
              <Field label="Amount">
                <input type="number" value={optionsInput.customLumpsumAmount ?? ''} onChange={(e) => setOptionsInput(prev => ({ ...prev, customLumpsumAmount: Number(e.target.value) }))} />
              </Field>
              <Field label="Buy date">
                <input type="date" value={optionsInput.customLumpsumBuyDate ?? ''} onChange={(e) => setOptionsInput(prev => ({ ...prev, customLumpsumBuyDate: e.target.value }))} />
              </Field>
              <Field label="Sell date">
                <input type="date" value={optionsInput.customLumpsumSellDate ?? ''} onChange={(e) => setOptionsInput(prev => ({ ...prev, customLumpsumSellDate: e.target.value }))} />
              </Field>
            </SubSection>
          </Section>

          <Section id="scr-analyse" title="Analyse" summary={analyseSummary} hint="Benchmark, rolling-return and ratio settings — what gets calculated. Changing these needs a recalculation.">
            <Field label="Benchmark" tip={DEFS.benchmark}>
              <select id="scr-benchmark" onChange={e => setBenchmark(e.target.value)} value={benchmark}>
                <option value="">Pick a benchmark…</option>
                {BENCHMARKS.map((b, i) => {
                  return <option key={i} value={b}>{b}</option>;
                })}
              </select>
            </Field>

            <SubSection title="Rolling returns" tip={DEFS.rolling}
              summary={`${optionsInput.rollingReturnsYearsLumpsum?.join('/') || '—'}Y lumpsum · ${optionsInput.rollingReturnsYearsSip?.join('/') || '—'}Y SIP`}>
              <Field label="Windows — lumpsum"
                action={<button className="scr-clear" onClick={() => setOptionsInput(prev => ({ ...prev, rollingReturnsYearsLumpsum: [] }))}>Clear</button>}>
                <CheckboxGroup showClear={false}
                  options={yearOptionsWith(optionsInput.rollingReturnsYearsLumpsum).map(year => ({ value: String(year), label: `${year}Y` }))}
                  values={optionsInput.rollingReturnsYearsLumpsum?.map(String) ?? []}
                  onChange={(selectedValues) => setOptionsInput(prev => ({ ...prev, rollingReturnsYearsLumpsum: selectedValues.map(Number).sort((a, b) => a - b) }))} />
              </Field>
              <Field label="Windows — SIP"
                action={<button className="scr-clear" onClick={() => setOptionsInput(prev => ({ ...prev, rollingReturnsYearsSip: [] }))}>Clear</button>}>
                <CheckboxGroup showClear={false}
                  options={yearOptionsWith(optionsInput.rollingReturnsYearsSip).map(year => ({ value: String(year), label: `${year}Y` }))}
                  values={optionsInput.rollingReturnsYearsSip?.map(String) ?? []}
                  onChange={(selectedValues) => setOptionsInput(prev => ({ ...prev, rollingReturnsYearsSip: selectedValues.map(Number).sort((a, b) => a - b) }))} />
              </Field>
              <Field label="Start date">
                <input type="date" value={optionsInput.rollingReturnsStartDate ?? ''} onChange={(e) => setOptionsInput(prev => ({ ...prev, rollingReturnsStartDate: e.target.value }))} />
              </Field>
              <Field label="SIP amount">
                <input type="number" value={optionsInput.rollingReturnsSipAmount ?? ''} onChange={(e) => setOptionsInput(prev => ({ ...prev, rollingReturnsSipAmount: e.target.value }))} />
              </Field>
              <Field label="Stat columns" tip="Display only — picks which rolling-return columns show in the table. No recalculation needed."
                action={<button className="scr-clear" onClick={() => setOptionsInput(prev => ({ ...prev, rollingReturnsStatsToShow: [] }))}>Clear</button>}>
                <CheckboxGroup showClear={false}
                  options={rollingReturnsStatsOptions.map(({ id, label, tip }) => ({ value: id, label, title: tip }))}
                  values={optionsInput.rollingReturnsStatsToShow?.map(String) ?? []}
                  onChange={(selectedValues) => setOptionsInput(prev => ({ ...prev, rollingReturnsStatsToShow: selectedValues }))} />
              </Field>
            </SubSection>

            <SubSection title="Ratios &amp; risk"
              summary={`${optionsInput.ratioStatsToShow?.length || 'no'} ratios · ${optionsInput.ratiosYears?.join('/') || '—'}Y`}>
              <Field label="Ratio columns" tip="Display only — picks which ratio columns show in the table. No recalculation needed."
                action={<button className="scr-clear" onClick={() => setOptionsInput(prev => ({ ...prev, ratioStatsToShow: [] }))}>Clear</button>}>
                <CheckboxGroup showClear={false}
                  options={ratioStatsOptions.map(({ id, label, tip }) => ({ value: id, label, title: tip }))}
                  values={optionsInput.ratioStatsToShow?.map(String) ?? []}
                  onChange={(selectedValues) => setOptionsInput(prev => ({ ...prev, ratioStatsToShow: selectedValues }))} />
              </Field>
              <Field label="Years">
                <CheckboxGroup
                  options={yearOptionsWith(optionsInput.ratiosYears).map(year => ({ value: String(year), label: `${year}Y` }))}
                  values={optionsInput.ratiosYears?.map(String) ?? []}
                  onChange={(selectedValues) => setOptionsInput(prev => ({ ...prev, ratiosYears: selectedValues.map(Number).sort((a, b) => a - b) }))} />
              </Field>
            </SubSection>
          </Section>

          <Section title="Visualise" summary={visualiseSummary}
            hint="What to show of what's been calculated. Everything here is display-only.">
            <Field label="Show only saved funds" tip="Applies to both tabs. Either checked limits the table (and the charts) to that list; both checked = either list. Charts always plot saved funds only — with nothing checked they plot both lists.">
              <div className="scr-chips">
                <label title="Limit the table and charts to shortlisted funds">
                  <input type="checkbox" checked={filters.onlyShortlist} onChange={e => setFilters((prev) => ({...prev, onlyShortlist: e.target.checked}))} />
                  <span>Shortlist</span>
                </label>
                <label title="Limit the table and charts to favourited funds">
                  <input type="checkbox" checked={filters.onlyFavourites} onChange={e => setFilters((prev) => ({...prev, onlyFavourites: e.target.checked}))} />
                  <span>Favourites</span>
                </label>
              </div>
            </Field>

            <div className="scr-vis-tabs">
              <button className={`scr-tab scr-tab--sm ${rightTab === 'tables' ? 'active' : ''}`} onClick={() => setRightTab('tables')}>Table</button>
              <button className={`scr-tab scr-tab--sm ${rightTab === 'charts' ? 'active' : ''}`} onClick={() => setRightTab('charts')}>Charts</button>
            </div>

            {rightTab === 'tables' && <div className="scr-sub">
              {hasCalculated ? <Field label="Column groups"
                action={<button className="scr-clear" onClick={() => setOptionsInput(prev => ({ ...prev, statsGroupsToShow: [] }))}>Clear</button>}>
                <CheckboxGroup showClear={false}
                  options={ALL_COLUMN_GROUPS.map(group => ({ value: group, label: group.replace(/_/g, ' '), title: GROUP_TIPS[group] }))}
                  values={optionsInput.statsGroupsToShow ?? []}
                  onChange={(selectedValues) => setOptionsInput(prev => ({ ...prev, statsGroupsToShow: selectedValues }))} />
              </Field> : <div className="scr-hint">The table's columns ARE the calculated stats — until the first Calculate there's nothing to show or hide, so the column controls appear here after it.</div>}
              {hasCalculated && <div className="scr-chips">
                <label title="Color cells green/red by whether the fund beats the current list's average on that column (direction-aware)">
                  <input type="checkbox" checked={optionsInput.heatMap} onChange={(e) => setOptionsInput(prev => ({ ...prev, heatMap: e.target.checked }))} />
                  <span>Heat map</span>
                </label>
              </div>}
            </div>}

            {rightTab === 'charts' && <div className="scr-sub">
              <div className="scr-hint">Charts plot your saved funds — the checkboxes above pick which list. They draw straight from NAV history, so they work before calculating.</div>
            </div>}
          </Section>
        </div>

        <div className="scr-left-bottom">
          <div title={calcTitle} onClick={() => {
            // The disabled button swallows clicks; the wrapper walks you to the missing benchmark.
            if (benchmark || calculating) return;
            const section = document.getElementById('scr-analyse');
            if (section) section.open = true; // onToggle syncs the Section's state
            const select = document.getElementById('scr-benchmark');
            select?.scrollIntoView({ block: 'center', behavior: 'smooth' });
            select?.focus({ preventScroll: true });
          }}>
            <button className="scr-calc" disabled={!needsCalc || calculating || !benchmark} onClick={() => calculateAll()}>
              {calculating ? 'CALCULATING…' : !benchmark ? 'PICK A BENCHMARK' : needsCalc ? 'CALCULATE' : 'UP TO DATE'}
            </button>
          </div>
          {progress && <div className="scr-progress"><div style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }} /></div>}
          <div className="scr-msg" title={message ?? ''}>{message}</div>

          <SavedFundsPanel allFunds={allFunds} shortlist={shortlist} favourites={favourites}
            toggleShortlist={toggleShortlist} toggleFavourites={toggleFavourites} />
        </div>
      </aside>

      <RailResizer railRef={railRef} />

      {/* ---------- RIGHT RAIL ---------- */}
      <section className="scr-right">
        <div className="scr-tabs">
          <button className={`scr-tab ${rightTab === 'tables' ? 'active' : ''}`} onClick={() => setRightTab('tables')}>Table</button>
          <button className={`scr-tab ${rightTab === 'charts' ? 'active' : ''}`} onClick={() => setRightTab('charts')} title="Charts plot your saved funds (shortlist + favourites)">Charts</button>
          <span className="scr-tabs-meta">{filteredFunds.length} fund{filteredFunds.length === 1 ? '' : 's'}{calculatedSignature !== null && missingStats > 0 ? ` · ${missingStats} uncalculated` : ''}</span>
        </div>

        {rightTab === 'charts' && <div className="scr-tabpanel"><div className="scr-charts">
          <ChartsSection funds={graphFunds} benchmark={benchmark} optionsInput={optionsInput} />
        </div></div>}

        {rightTab === 'tables' && !hasCalculated && <div className="scr-tabpanel"><div className="scr-tables">
          <div className="scr-precalc">Stats appear after your first Calculate — narrow down and shortlist in the meantime.</div>
          <div className="scr-precalc-cats">
            {fundGroups.map(([cat, funds]) => (
              <div key={cat} className="scr-cat-block">
                <div className="scr-cat-block-head"><strong>{cat}</strong> <span className="sml">({funds.length})</span></div>
                <div className="scr-cat-block-list">
                  {funds.map(fund => (
                    <div key={fund.info.amfiCode} className="scr-cat-block-item">
                      <FundLabel info={fund.info} favourites={favourites} shortlist={shortlist}
                        toggleFavourites={toggleFavourites} toggleShortlist={toggleShortlist} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div></div>}

        {rightTab === 'tables' && hasCalculated && <div className="scr-tabpanel"><div className="scr-tables">
    <table style={{fontSize: 14}} ref={tableRef}>
      <thead>
        <tr className="scr-thead-groups">
          <th></th>
          {(() => {
            const runs = [];
            shownColumns.forEach(col => {
              const group = col.group ?? '';
              const last = runs[runs.length - 1];
              if (last && last.group === group) last.span++;
              else runs.push({ group, span: 1 });
            });
            return runs.map((run, i) => (
              <th key={i} colSpan={run.span} title={GROUP_TIPS[run.group]}>
                {/* sticks inside wide groups so the title stays in view while scrolling */}
                <span className="scr-group-label">{run.group.replace(/_/g, ' ')}</span>
              </th>
            ));
          })()}
        </tr>
        <tr>
          <th style={{minWidth: '300px', ...sortableTh}} onClick={() => toggleSort('name')}>{sort.by === 'name' ? `Name${sortArrow('name')}` : ''}</th>
          {shownColumns.map((col, i) => {
            const startsGroup = i === 0 || (shownColumns[i - 1].group ?? '') !== (col.group ?? '');
            return (<th key={col.id} className={startsGroup ? 'scr-gs' : undefined} style={sortableTh} title={columnTip(col.id)} onClick={() => toggleSort(col.id)}>{col.name}{sortArrow(col.id)}</th>);
          })}
        </tr>
      </thead>
      <tbody>
        {hasCalculated && <tr className="scr-pin-bm">
          <td><strong>{benchmark}</strong></td>
          {shownColumns.map(col => {
            return (<td key={col.id} className={col.id.replaceAll(/\s+/g, '')} style={{height: '1px', padding: 0, width: 'max-content', whiteSpace: 'nowrap'}}>
              <div style={{height: '100%'}}>{col.cell({ info: { name: benchmark }, stats: benchmarkStats })}</div>
            </td>);
          })}
        </tr>}
        {hasCalculated && <tr className="scr-pin-avg">
          <td>
            <button className="scr-avg-toggle" title="Click to switch between the list's average and its median"
              onClick={() => setAvgMode(prev => (prev === 'avg' ? 'median' : 'avg'))}>
              <strong>{avgMode === 'avg' ? 'Average' : 'Median'} (current list)</strong> ▾
            </button>
          </td>
          {shownColumns.map(col => {
            return (<td key={col.id} className={col.id.replaceAll(/\s+/g, '')} style={{height: '1px', padding: 0, width: 'max-content', whiteSpace: 'nowrap'}}>
              <div style={{height: '100%'}}>{col.cell({ info: { name: avgMode }, stats: avgMode === 'avg' ? averageStats : medianStats })}</div>
            </td>);
          })}
        </tr>}
        {fundGroups.map(([cat, funds]) => (<React.Fragment key={cat}>
          <tr className="scr-cat-row" onClick={() => toggleCat(cat)}>
            <td colSpan={shownColumns.length + 1}>
              {/* the label sticks while the wide row scrolls */}
              <span className="scr-cat-label">
                <span className="scr-cat-caret">{collapsedCats.has(cat) ? '▸' : '▾'}</span>
                <strong>{cat}</strong> <span className="sml">({funds.length})</span>
              </span>
            </td>
          </tr>
          {!collapsedCats.has(cat) && funds.map(fund => {
            return (<tr key={fund.info.amfiCode}>
            <td className="scr-fund-cell">
              <FundLabel info={fund.info} favourites={favourites} shortlist={shortlist}
                toggleFavourites={toggleFavourites} toggleShortlist={toggleShortlist} />
            </td>
            {shownColumns.map(col => {
              const key = col.id;
              // Diverge around the list average: green = better than average, red = worse.
              // Empty cells stay uncolored - a missing 15Y number is not "worst".
              const color = optionsInput.heatMap && Number.isFinite(fund.stats[key])
                ? heatColor(fund.stats[`${key}__rel`], heatCenter[key]) : undefined;
              return (<td key={key} className={key.replaceAll(/\s+/g, '')} style={{height: '1px', padding: 0, width: 'max-content', whiteSpace: 'nowrap', background: color}}>
                <div style={{height: '100%', width: '100%', boxSizing: 'border-box'}}>
                  {col.cell(fund)}

                  {/* {fund.stats[`${key}__rank`]} / {formatNumber(fund.stats[`${key}__rel`])} */}
                </div>
              </td>);
            })}
          </tr>);
          })}
        </React.Fragment>))}
      </tbody>
    </table>
        </div></div>}
      </section>
    </div>
  );
}

export default Screener;
