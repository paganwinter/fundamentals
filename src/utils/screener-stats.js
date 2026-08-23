 
// import fs from 'node:fs';

import { roundOff } from './utils.js';

// const LOW_VALUE = 1e-6;
const LOW_VALUE = 0.5;
const TRADING_DAYS_IN_YEAR = 252; // Approximate number of trading days in a year

function dateToStr(date) {
  if (!date) return null;
  // const dateStr = (typeof date === 'string') ? date : date.toISOString();
  // return dateStr.split('T')[0];
  if (typeof date === 'string') return date;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}


function getNavOnOrBefore(navs, date) {
  // date = (typeof date === 'string') ? new Date(date) : date;
  // const dateStr = dateToStr(date); // new Date(date).toISOString().split('T')[0];
  const dateStr = dateToStr(date);
  if (navs[dateStr]) return { date: dateStr, nav: navs[dateStr] };

  // const datesSorted = Object.keys(navs).sort();
  const datesSorted = Object.keys(navs); // navsMap should be sorted
  const oldestDate = new Date(datesSorted[0]);
  // if (new Date(date) < oldestDate) return null; // required date older than oldest NAV date

  let lookupDate = new Date(date); // create copy of date
  lookupDate.setDate(lookupDate.getDate() - 1);
  while (+oldestDate <= +lookupDate) {
    const lookupDateStr = dateToStr(lookupDate); // lookupDate.toISOString().split('T')[0];
    if (navs[lookupDateStr]) return { date: lookupDateStr, nav: navs[lookupDateStr] };
    // move to previous day
    lookupDate.setDate(lookupDate.getDate() - 1);
  }
  return null;
}
function getNavOnOrAfter(navs, date) {
  // date = (typeof date === 'string') ? new Date(date) : date;
  // const dateStr = dateToStr(date); // new Date(date).toISOString().split('T')[0];
  const dateStr = dateToStr(date);
  if (navs[dateStr]) return { date: dateStr, nav: navs[dateStr] };

  // const datesSorted = Object.keys(navs).sort();
  // const datesSorted = Object.keys(navs); // navsMap should be sorted
  // const latestDate = new Date(datesSorted[datesSorted.length - 1]);
  const latestDate = new Date();

  // if (new Date(date) > latestDate) return null; // required date later than latest NAV date

  let lookupDate = new Date(date); // create copy of date
  lookupDate.setDate(lookupDate.getDate() + 1);
  while (+lookupDate <= +latestDate) {
    const lookupDateStr = dateToStr(lookupDate); // lookupDate.toISOString().split('T')[0];
    if (navs[lookupDateStr]) return { date: lookupDateStr, nav: navs[lookupDateStr] };
    // move to next day
    lookupDate.setDate(lookupDate.getDate() + 1);
  }
  return null;
}


function colorGradient(fadeFraction, colors) {
  // colorGradient(fadeFraction, rgbColor1, rgbColor2, rgbColor3)
  // var color1 = rgbColor1;
  // var color2 = rgbColor2;

  var color1 = colors.low;
  var color2 = colors.high;

  var fade = fadeFraction;

  // // Do we have 3 colors for the gradient? Need to adjust the params.
  // if (rgbColor3) {
  //   fade = fade * 2;

  //   // Find which interval to use and adjust the fade percentage
  //   if (fade >= 1) {
  //     fade -= 1;
  //     color1 = rgbColor2;
  //     color2 = rgbColor3;
  //   }
  // }

  var diffRed = color2.red - color1.red;
  var diffGreen = color2.green - color1.green;
  var diffBlue = color2.blue - color1.blue;

  var gradient = {
    red: parseInt(Math.floor(color1.red + (diffRed * fade)), 10),
    green: parseInt(Math.floor(color1.green + (diffGreen * fade)), 10),
    blue: parseInt(Math.floor(color1.blue + (diffBlue * fade)), 10),
  };

  return 'rgb(' + gradient.red + ',' + gradient.green + ',' + gradient.blue + ')';
}
function fmtColor(color) {
  return `rgb(${color.red}, ${color.green}, ${color.blue})`;
}
function returnsColor(value, row) {
  const COLOR_LOW = { red: 255, green: 255, blue: 255 };
  const COLOR_HIGH = { red: 60, green: 160, blue: 60 };
  // const COLOR_HIGH = { red: 90, green: 180, blue: 90 };
  // const COLOR_HIGH = { red: 40, green: 140, blue: 40 };

  if (!value) return fmtColor(COLOR_LOW);
  // if (value <= 0) return fmtColor(COLOR_LOW);
  // if (value > 20) return fmtColor(COLOR_HIGH);
  // // const clr = colorGradient(value / 20, { low: COLOR_LOW, high: COLOR_HIGH });
  // const clr = colorGradient(Math.round(value) / 20, { low: COLOR_LOW, high: COLOR_HIGH });

  const VALUE_LOW = 8;
  const VALUE_HIGH = 20;
  if (value <= VALUE_LOW) return fmtColor(COLOR_LOW);
  if (value > VALUE_HIGH) return fmtColor(COLOR_HIGH);
  // const clr = colorGradient(value / 20, { low: COLOR_LOW, high: COLOR_HIGH });
  const clr = colorGradient((Math.round(value) - VALUE_LOW) / (VALUE_HIGH - VALUE_LOW), { low: COLOR_LOW, high: COLOR_HIGH });
  return clr;
}
function percentColor(value, row) {
  const COLOR_LOW = { red: 255, green: 255, blue: 255 };
  const COLOR_HIGH = { red: 60, green: 160, blue: 60 };
  // const COLOR_HIGH = { red: 90, green: 180, blue: 90 };
  // const COLOR_HIGH = { red: 40, green: 140, blue: 40 };

  if (!value) return fmtColor(COLOR_LOW);
  // if (value <= 0) return fmtColor(COLOR_LOW);
  // if (value > 20) return fmtColor(COLOR_HIGH);
  // // const clr = colorGradient(value / 20, { low: COLOR_LOW, high: COLOR_HIGH });
  // const clr = colorGradient(Math.round(value) / 20, { low: COLOR_LOW, high: COLOR_HIGH });

  // if (value <= 6) return fmtColor(COLOR_LOW);
  // if (value > 20) return fmtColor(COLOR_HIGH);
  // // const clr = colorGradient(value / 20, { low: COLOR_LOW, high: COLOR_HIGH });
  // const clr = colorGradient((Math.round(value) - 6) / (20 - 6), { low: COLOR_LOW, high: COLOR_HIGH });

  const clr = colorGradient(value, { low: COLOR_LOW, high: COLOR_HIGH });
  return clr;
}


function calculateYearToDateReturn(fund, navs) {
  const dates = Object.keys(navs).sort();

  const latestNav = navs[dates[dates.length - 1]];
  const latestNavDate = dates[dates.length - 1];
  const prevYear = new Date(latestNavDate).getFullYear() - 1;
  const prevYearClose = getNavOnOrBefore(navs, `${prevYear}-12-31`);
  const prevYearCloseNav = prevYearClose.nav;

  return (latestNav - prevYearCloseNav) / prevYearCloseNav * 100;

  // const latestDateStr = dates[dates.length - 1];
  // const endNav = navs[latestDateStr];

  // const startDateStr = `${latestDateStr.slice(0, 4)}-01-01`;
  // const n = getNavOnOrBefore(navs, startDateStr);
  // if (!n) return null;
  // const startNav = n.nav;
  // if (startNav === null || endNav === null || startNav <= 0) return null; 

  // return (endNav - startNav) / startNav * 100;
}
function calculateSinceInceptionReturn(fund, navs) {
  const dates = Object.keys(navs).sort();

  const latestNav = navs[dates[dates.length - 1]];
  const startNav = navs[dates[0]];

  const years = (new Date(dates[dates.length - 1]) - new Date(dates[0])) / (365 * 24 * 60 * 60 * 1000);
  return calculateCagr(startNav, latestNav, years);
}
function calculateAnnualizedTrailingReturn(fund, navs, years) {
  const dates = Object.keys(navs).sort();

  const latestNav = navs[dates[dates.length - 1]];
  const latestDateStr = dates[dates.length - 1];

  // 2. Start Date is end date - years
  const endDate = new Date(latestDateStr);
  const startDate = new Date(latestDateStr);
  startDate.setFullYear(endDate.getFullYear() - years);

  const n = getNavOnOrBefore(navs, startDate);
  if (!n) return null;
  const startNav = n.nav;
  if (startNav === null || latestNav === null || startNav <= 0) return null; 

  return calculateCagr(startNav, latestNav, years);
}


function calculateRollingReturns(fund, navsObj, years, config, benchNavsObj = null) {
  const startDate = new Date(config.rollingReturnsStartDate);

  // const dates = Object.keys(navs).sort();

  const windowYears = years;
  const navs = Object.entries(navsObj).map(([date, nav]) => ({ date, nav })).sort((a, b) => new Date(a.date) - new Date(b.date));

  const cagrs = [];

  const startIndex = navs.findIndex(n => new Date(n.date) >= startDate);
  if (startIndex < 0) return { count: 0 };
  if (config.rollingReturnsExcludeNewFunds) {
    if (startDate < new Date(navs[0].date)) return { count: 0 };
  }

  // assume approx TRADING_DAYS_IN_YEAR NAV days in a year
  const daysInWindow = windowYears * TRADING_DAYS_IN_YEAR;
  const endIndex = navs.length - daysInWindow;

  // Pre-sort benchmark dates for O(log n) binary-search lookup per window
  let benchDates = null;
  if (benchNavsObj) {
    benchDates = Object.keys(benchNavsObj).sort();
  }

  // Binary search: largest benchmark date <= targetDate
  function findBenchNav(targetDate) {
    let lo = 0, hi = benchDates.length - 1, result = null;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (benchDates[mid] <= targetDate) { result = benchDates[mid]; lo = mid + 1; }
      else hi = mid - 1;
    }
    return result ? benchNavsObj[result] : null;
  }

  let beatCount = 0, upBenchCount = 0, upBeatCount = 0, dnBenchCount = 0, dnBeatCount = 0, benchWindowCount = 0;

  try {
    for (let i = startIndex; i <= endIndex; i++) {
      const buyNAV = navs[i].nav;
      const buyDate = navs[i].date;

      const sellItem = navs[i + daysInWindow];
      if (sellItem) {
        const sellNAV = sellItem.nav;
        const sellDate = sellItem.date;
        const cagr = calculateCagr(buyNAV, sellNAV, windowYears);
        cagrs.push({ buyDate, buyNAV, sellDate, sellNAV, cagr });

        // Benchmark comparison for outperformance stats
        if (benchDates && cagr != null) {
          const benchBuyNav = findBenchNav(buyDate);
          const benchSellNav = findBenchNav(sellDate);
          if (benchBuyNav && benchSellNav) {
            const benchCagr = calculateCagr(benchBuyNav, benchSellNav, windowYears);
            if (benchCagr != null) {
              benchWindowCount++;
              if (cagr > benchCagr) beatCount++;
              if (benchCagr > 0) { upBenchCount++; if (cagr > benchCagr) upBeatCount++; }
              if (benchCagr < 0) { dnBenchCount++; if (cagr > benchCagr) dnBeatCount++; }
            }
          }
        }
      }
    }
  } catch (error) {
    console.log(fund);
    console.log(startIndex);
    throw error;
  }

  if (cagrs.length === 0) return { count: 0 };

  const cagrValues = cagrs.map(c => c.cagr).filter(c => c != null);

  return {
    count: cagrs.length,
    avg: calculateAverage(cagrValues),
    min: Math.min(...cagrValues),
    max: Math.max(...cagrValues),
    median: calculateMedian([...cagrValues]),
    p99: calculatePercentile([...cagrValues], 99),
    p95: calculatePercentile([...cagrValues], 95),
    p90: calculatePercentile([...cagrValues], 90),
    p75: calculatePercentile([...cagrValues], 75),
    p50: calculatePercentile([...cagrValues], 50),
    p25: calculatePercentile([...cagrValues], 25),
    p10: calculatePercentile([...cagrValues], 10),
    // Histogram of CAGR distribution for this window
    histogram: calculateRollingHistogram(cagrValues),
    // Raw per-window data used for top-N post-processing (deleted in calculateStatsBulk after use)
    rawCagrs: cagrs.filter(c => c.cagr != null).map(c => ({ buyDate: c.buyDate, cagr: c.cagr })),
    // Benchmark-relative stats (null when no benchmark provided)
    outperfPct: benchWindowCount > 0 ? (beatCount / benchWindowCount) * 100 : null,
    upsideConsistency: upBenchCount > 0 ? (upBeatCount / upBenchCount) * 100 : null,
    downsideConsistency: dnBenchCount > 0 ? (dnBeatCount / dnBenchCount) * 100 : null,
  };
}

// Computes rolling SIP XIRR statistics using monthly rolling windows.
// For each month from rollingReturnsStartDate, simulates a SIP for `years` years and computes XIRR.
function calculateRollingSipXirr(fund, navs, years, config) {
  const { rollingReturnsStartDate, rollingReturnsExcludeNewFunds, sipAmount } = config;
  const dates = Object.keys(navs).sort();
  if (dates.length === 0) return null;

  if (rollingReturnsExcludeNewFunds && new Date(rollingReturnsStartDate) < new Date(dates[0])) return null;

  const latestDate = dates[dates.length - 1];
  const xirrs = [];

  // Roll one month at a time from the start date
  let cursor = new Date(rollingReturnsStartDate);
  cursor = new Date(cursor.getFullYear(), cursor.getMonth(), 1); // normalize to first of month

  while (true) {
    const windowStartStr = cursor.toISOString().slice(0, 10);
    // End = last day of the same month, `years` years later
    const windowEndDate = new Date(cursor.getFullYear() + years, cursor.getMonth() + 1, 0);
    const windowEndStr = windowEndDate.toISOString().slice(0, 10);

    if (windowEndStr > latestDate) break; // window extends beyond available data

    const sipResult = calculateSipReturns(fund, navs, sipAmount, windowStartStr, windowEndStr);
    if (sipResult?.xirr != null && isFinite(sipResult.xirr)) {
      xirrs.push(sipResult.xirr);
    }

    cursor.setMonth(cursor.getMonth() + 1);
  }

  if (xirrs.length === 0) return null;
  return {
    count: xirrs.length,
    avg: calculateAverage(xirrs),
    min: Math.min(...xirrs),
    max: Math.max(...xirrs),
    median: calculateMedian([...xirrs]),
    p99: calculatePercentile([...xirrs], 99),
    p95: calculatePercentile([...xirrs], 95),
    p90: calculatePercentile([...xirrs], 90),
    p75: calculatePercentile([...xirrs], 75),
    p50: calculatePercentile([...xirrs], 50),
    p25: calculatePercentile([...xirrs], 25),
    p10: calculatePercentile([...xirrs], 10),
  };
}


function mean(arr) {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}
function stdDev(arr) {
  const meanVal = mean(arr);
  const squaredDiffs = arr.map(val => Math.pow(val - meanVal, 2));
  const sumSquaredDiffs = squaredDiffs.reduce((sum, val) => sum + val, 0);
  const variance = sumSquaredDiffs / (arr.length - 1);
  return Math.sqrt(variance);
};
function calculateAverage(values) {
  if (values.length === 0) return null;
  return values.reduce((acc, val) => acc + val, 0) / values.length;
}
function calculateMedian(values) {
  if (values.length === 0) return null;
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}
function calculatePercentile(values, q) {
  const sortedValues = values.sort((a, b) => a - b);
  const pos = (sortedValues.length - 1) * (q / 100);
  const base = Math.floor(pos);
  const rest = pos - base; // the fractional part

  // Linearly interpolate between the two nearest data points if needed
  if (sortedValues[base + 1] !== undefined) {
    return sortedValues[base] + rest * (sortedValues[base + 1] - sortedValues[base]);
  } else {
    return sortedValues[base];
  }
}
function calculateStandardDeviation(values, mean) {
  mean = mean ?? calculateAverage(values);
  const variance = values.reduce((acc, val) => acc + (val - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function calculateDistribution(values, buckets) {
  // 1. Sort buckets in ascending order to ensure correct range checking
  const sortedBuckets = [...buckets].sort((a, b) => a.min - b.min);
  
  // 2. Initialize distribution tracking structure
  const distribution = sortedBuckets.map(bucket => ({
    label: bucket.label,
    min: bucket.min,
    max: bucket.max,
    count: 0,
    percentage: 0,
  }));

  const totalCount = values.length;
  if (totalCount === 0) return distribution;

  // 3. Categorise each value into its matching bucket
  values.forEach(val => {
    const matchedBucket = distribution.find(bucket => {
      const meetsMin = bucket.min === null || bucket.min === undefined || val >= bucket.min;
      const meetsMax = bucket.max === null || bucket.max === undefined || val < bucket.max;
      return meetsMin && meetsMax;
    });

    if (matchedBucket) {
      matchedBucket.count++;
    }
  });

  // 4. Calculate frequencies relative to the total data set
  distribution.forEach(bucket => {
    bucket.percentage = parseFloat(((bucket.count / totalCount) * 100).toFixed(2));
  });

  return distribution;
}


function calculateAbsReturn(startNav, endNav) {
  return (endNav - startNav) / startNav * 100;
}

function calculateCagr(startNav, endNav, years) {
  if (startNav === null || endNav === null || startNav === undefined || endNav === undefined || startNav <= 0) return null;
  const cagr = Math.pow((endNav / startNav), (1 / years)) - 1;
  return Math.round(cagr * 100 * 100) / 100;
}

function calculateLumpsumReturns(options) {
  let { fund, navsMap, navsSorted, amount, buyDate, sellDate } = options;

  if (!buyDate) return null;

  // const datesSorted = Object.keys(navsMap).sort().map(d => new Date(d));
  buyDate = new Date(buyDate);
  sellDate = sellDate ? new Date(sellDate) : navsSorted[navsSorted.length - 1].date; // default to latest available date
  if (sellDate > navsSorted[navsSorted.length - 1].date) sellDate = navsSorted[navsSorted.length - 1].date; // cap to latest available date

  if (buyDate < navsSorted[0].date) return null; // return null if buy date is older than oldest nav date

  const lumpsumBuy = getNavOnOrAfter(navsMap, buyDate);
  const lumpsumSell = getNavOnOrBefore(navsMap, sellDate);
  const value = (amount / lumpsumBuy?.nav) * lumpsumSell?.nav;
  const returns = value - amount;
  const abs = returns / amount * 100;
  const cagr = calculateCagr(lumpsumBuy?.nav, lumpsumSell?.nav, (new Date(lumpsumSell?.date) - new Date(lumpsumBuy?.date)) / (365.25 * 24 * 60 * 60 * 1000));

  return {
    value,
    returns,
    abs,
    cagr,
  };
}

function calculateXirr(cashflows) {
  if (cashflows.length < 2) return null;
  const MS_IN_YEAR = 365.25 * 24 * 3600 * 1000;
  const sorted = [...cashflows].sort((a, b) => new Date(a.date) - new Date(b.date));
  const t0 = new Date(sorted[0].date).getTime();

  // const years = sorted.map(cf => (new Date(cf.date).getTime() - t0) / MS_IN_YEAR);
  // const amounts = sorted.map(cf => cf.amount);
  const years = [];
  const amounts = [];
  for (let i = 0, len = sorted.length; i < len; i++) {
    const item = sorted[i];
    years.push((new Date(item.date).getTime() - t0) / MS_IN_YEAR);
    amounts.push(item.amount);
  }

  const npv = r => amounts.reduce((s, a, i) => s + a / Math.pow(1 + r, years[i]), 0);
  const dnpv = r => amounts.reduce((s, a, i) => s - (years[i] * a) / Math.pow(1 + r, years[i] + 1), 0);
  let rate = 0.1;
  for (let i = 0; i < 100; i++) {
    const v = npv(rate), dv = dnpv(rate);
    if (Math.abs(v) < LOW_VALUE || dv === 0) break;
    rate -= v / dv;
    if (rate <= -1) rate = -0.999;
  }
  return !isFinite(rate) || isNaN(rate) ? null : rate;
}

function calculateSipReturns(options) {
  let { fund, navsMap, navsSorted, amount, startDate, endDate } = options;

  // amount = Number(amount); // already converted to number (number inputs hand back strings, which would turn `invested +=` into concatenation)
  // if (!amount) return null;
  // if (!startDate) return null;

  // const datesSorted = Object.keys(navsMap).sort().map(d => new Date(d));
  startDate = new Date(startDate);
  endDate = endDate ? new Date(endDate) : navsSorted[navsSorted.length - 1].date; // default to latest available date
  if (+endDate > +navsSorted[navsSorted.length - 1].date) endDate = navsSorted[navsSorted.length - 1].date; // cap to latest available date

  if (+startDate < +navsSorted[0].date) return null; // return null if sip start date is older than oldest nav date

  const sipDay = startDate.getDate(); // day of month

  const installments = {};
  let totalUnits = 0;
  let invested = 0;
  let currentValue = 0;
  const cashflows = [];


  // const t = performance.now();
  // const range = navsSorted.filter(({ date }) => startDate <= date && date <= endDate); // slower
  const range = navsSorted;
  for (let i = 0, len = range.length; i < len; i++) {
    const { date, nav } = range[i];
    if (+date < +startDate || +date > +endDate) continue;
    const monthKey = dateToStr(date).slice(0, 7); // "YYYY-MM"

    // if sip to be done on first trading day of the month
    // if (!installments[monthKey] || new Date(installments[monthKey].date) > new Date(date)) {}

    // const day = dateToStr(date).slice(8, 10); // slower
    const day = date.getDate();
    if (!installments[monthKey] && +day >= +sipDay) {
      // const nav = navsMap[dateToStr(date)];
      const units = amount / nav;
      totalUnits += units;
      invested += amount;
      currentValue = totalUnits * nav;
      // const dateStr = dateToStr(date);
      cashflows.push({ date, amount: -amount });
      installments[monthKey] = {
        date,
        nav,
        units,
        // totalUnits,
        invested,
        currentValue,
      };
    }
  }
  // console.log('>', range.length, performance.now() - t);
  // console.log('calculateSipReturns: '+Object.keys(installments).length, +(performance.now() - t).toFixed(2), 'ms');


  const installmentsCount = Object.keys(installments).length;
  // const valueDate = Object.values(installments)[installmentsCount - 1].date;
  // const valueDate = datesSorted[datesSorted.length - 1];
  // const valueDate = dateToStr(endDate);
  // const valueDate = getNavOnOrAfter(navsMap, endDate)?.date;
  const { date: valueDate, nav: endValue } = getNavOnOrAfter(navsMap, endDate) ?? {};
  const finalValue = totalUnits * endValue;
  const returns = finalValue - invested;
  cashflows.push({ date: valueDate, amount: finalValue });

  const xirr = calculateXirr(cashflows) * 100;

  const result = {
    installments,
    installmentsCount,
    cashflows,
    invested,
    units: totalUnits,
    value: finalValue,
    valueDate,
    returns,
    xirr,
  };


  return result;
}
function generateRollingReturnSipEntries(options) {
  let { fund, navsMap, navsSorted, years, sipAmount } = options;


  // const navsSorted = Object.entries(navs)
  //   .map(([date, nav]) => ({ date: new Date(date), nav }))
  //   .sort((a, b) => a.date - b.date);

  const startDate = new Date(options.startDate ?? navsSorted[0].date);
  const endDate = new Date(options.endDate ?? new Date());

  // const navsRange = navsSorted.filter(n => n.date >= startDate && n.date <= endDate);

  const day = startDate.getDate(); // normalize to first of month ?
  const xirrs = [];

  // Roll one month at a time from the start date
  // let cursor = new Date(`${startDate.getFullYear()}-${startDate.getMonth() + 1}-01`); // normalize to first of month
  // let cursor = new Date(startDate.getFullYear(), startDate.getMonth(), day);
  // let cursor = new Date(`${startDate.getFullYear()}-${startDate.getMonth() + 1}-${day}`);
  let cursor = new Date(startDate);

  // let tsiptot = 0;
  // let ttot = performance.now();
  while (true) {
    // const windowStartDate = new Date(cursor);
    const windowStartDate = cursor;
    const windowStartStr = dateToStr(cursor);
    // End = last day of the same month, `years` years later
    // const windowEndDate = new Date(cursor.getFullYear() + years, cursor.getMonth() + 1, 0);
    const windowEndDate = new Date(cursor.getFullYear() + years, cursor.getMonth(), day);
    // const windowEndDate = new Date(cursor.getFullYear() + years, cursor.getMonth(), 0);

    const windowEndStr = dateToStr(windowEndDate);

    if (windowEndDate > endDate) break; // window extends beyond available data

    // const tsip = performance.now();
    const sipResult = calculateSipReturns({ fund, navsMap, navsSorted, amount: sipAmount, startDate: windowStartDate, endDate: windowEndDate });
    // tsiptot += (performance.now() - tsip);

    if (sipResult?.xirr != null && isFinite(sipResult.xirr)) {
      const entry = {
        startDate: windowStartStr,
        endDate: windowEndStr,
        xirr: sipResult.xirr,
        returns: sipResult.xirr,
      };
      // console.log(sipResult);
      // console.log(sipResult, entry);
      xirrs.push(entry);
    }
    // cursor.setDate(cursor.getDate() + 1); // roll daily
    cursor.setMonth(cursor.getMonth() + 1); // roll monthly
  }
  // console.log('>', years, xirrs.length, +(performance.now() - ttot).toFixed(2), +(tsiptot).toFixed(2), 'ms');
  // console.log('>', years, xirrs.length, +(performance.now() - ttot).toFixed(2), 'ms');

  return xirrs;
}

function generateRollingReturnLumpsumEntries_V0(options) {
  // uses fixed days window (years * 252), but is fast
  let { fund, navs, years, frequency = 'daily' } = options;

  const navsSorted = Object.entries(navs)
    .map(([date, nav]) => ({ date, nav }))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const startDate = new Date(options.startDate ?? navsSorted[0].date);
  const endDate = new Date(options.endDate ?? new Date());

  const navsRange = navsSorted.filter(n => new Date(n.date) >= startDate && new Date(n.date) <= endDate);

  const TRADING_DAYS_IN_YEAR = 252; // Approximate number of trading days in a year
  const daysInWindow = years * TRADING_DAYS_IN_YEAR;
  const cagrs = [];

  for (let i = 0, len = navsRange.length; i < len; i++) {
    const buyEntry = navsRange[i];
    const buyNav = buyEntry.nav;
    const buyDate = new Date(buyEntry.date);

    const sellEntry = navsRange[i + daysInWindow];
    if (!sellEntry) break;
    const sellNav = sellEntry.nav;
    const sellDate = new Date(sellEntry.date);
    const cagr = calculateCagr(buyNav, sellNav, years);
    cagrs.push({
      buyDate,
      sellDate,
      cagr,
    });
  }

  return cagrs;
}
function generateRollingReturnLumpsumEntries_V1(options) {
  // uses exact 1 year (or more) window, but is very slow
  let { fund, navs, years, frequency = 'daily' } = options;

  const navsSorted = Object.entries(navs)
    .map(([date, nav]) => ({ date, nav }))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const startDate = new Date(options.startDate ?? navsSorted[0].date);
  const endDate = new Date(options.endDate ?? new Date());

  const cagrs = [];
  for (let i = 0, len = navsSorted.length; i < len; i++) {
    const buyNav = navsSorted[i].nav;

    const buyDate = new Date(navsSorted[i].date);
    if (buyDate < startDate || endDate < buyDate) continue;

    const sellDate = new Date(buyDate);
    sellDate.setFullYear(sellDate.getFullYear() + years);
    // find nav on or after sell date
    const sellNavObj = navsSorted.find(n => new Date(n.date) >= sellDate);
    if (!sellNavObj || new Date(sellNavObj.date) > endDate) continue;
    const sellNav = sellNavObj.nav;


    // Calculate exact time difference in years for precise CAGR
    // const days = (new Date(sellNavObj.date) - buyDate) / (1000 * 60 * 60 * 24);
    // const actualYears = days / 365.25;
    const actualYears = years;

    const cagr = calculateCagr(buyNav, sellNav, actualYears);
    cagrs.push({
      buyDate,
      sellDate,
      cagr,
    });
  }

  return cagrs;
}
function generateRollingReturnLumpsumEntries(options) {
  // uses exact 1 year (or more) window, but is optimised
  let { fund, navsMap, navsSorted, years, frequency = 'daily' } = options;

  // const t = performance.now();

  // const navsSorted = Object.entries(navs)
  //   .map(([date, nav]) => ({ date: new Date(date), nav }))
  //   .sort((a, b) => a.date - b.date);

  const startDate = new Date(options.startDate ?? navsSorted[0].date);
  const endDate = new Date(options.endDate ?? new Date());

  const navsRange = navsSorted.filter(n => n.date >= startDate && n.date <= endDate);

  const cagrs = [];
  for (let i = 0, len = navsRange.length; i < len; i++) {
    const buy = navsRange[i];
    const buyNav = buy.nav;
    const buyDate = buy.date;

    // if (buyDate < startDate || endDate < buyDate) continue;

    const targetSellDate = new Date(buyDate);
    targetSellDate.setFullYear(targetSellDate.getFullYear() + years);
    // const [buyYear, buyMonth, buyDay] = buyDate.toISOString().split('-');
    // const targetSellDate = new Date(`${+buyYear + years}-${buyMonth}-${buyDay}`);

    // find nav on or after sell date
    // const sellEntry = navsRange[i + (years * TRADING_DAYS_IN_YEAR)]; // faster but less acurate
    const sellEntry = getNavOnOrAfter(navsMap, targetSellDate);

    if (!sellEntry) break;
    const sellNav = sellEntry.nav;
    const sellDateActual = sellEntry.date;

    // Calculate exact time difference in years for precise CAGR
    // const days = (new Date(sellDateActual) - buyDate) / (1000 * 60 * 60 * 24);
    // const actualYears = days / 365.25;
    const actualYears = years;

    const cagr = calculateCagr(buyNav, sellNav, actualYears);
    cagrs.push({
      // buyDate,
      // sellDate: sellDateActual,
      startDate: dateToStr(buyDate),
      endDate: dateToStr(sellDateActual),
      cagr,
      returns: cagr,
    });
  }

  // console.log(`generateRollingReturnLumpsumEntries (${years}):`, +(performance.now() - t).toFixed(2), 'ms');

  return cagrs;
}

function calculateRollingReturnStats(options) {
  // matches advisorkhoj and https://primeinvestor.in/mutual-funds-rolling-returns-calculator/

  // https://www.advisorkhoj.com/mutual-funds-research/rolling-returns?category=Equity:%20Large%20and%20Mid%20Cap&schemes=Mirae%20Asset%20Large%20%26%20Midcap%20Fund%20%20Dir%20Plan%20%20Gr&start_date=01-01-2013&period=5%20Year

  const { fund, fundReturns, benchmarkReturns } = options;

  // const t = performance.now();

  // const DIST_BUCKETS = [0, 5, 10, 20];
  // const DIST_BUCKETS = [0, 8, 10, 12, 15, 20];
  const DIST_BUCKETS = [0, 5, 10, 15, 20];
  const distBuckets = [
    { label: `<${DIST_BUCKETS[0]}`, min: null, max: DIST_BUCKETS[0] },
  ];
  DIST_BUCKETS.slice(1).forEach((bucket, index) => {
    distBuckets.push({ label: `${DIST_BUCKETS[index]}-${DIST_BUCKETS[index + 1]}`, min: DIST_BUCKETS[index], max: DIST_BUCKETS[index + 1] });
  });
  distBuckets.push({ label: `>${DIST_BUCKETS[DIST_BUCKETS.length - 1]}`, min: DIST_BUCKETS[DIST_BUCKETS.length - 1], max: null });


  // const cagrs = fundReturns.map(r => r.cagr).filter(c => c != null);
  // const returns = fundReturns.map(r => r.cagr ?? r.xirr); // .filter(c => c != null);
  const returns = fundReturns.map(r => r.returns); // .filter(c => c != null);

  const count = returns.length;
  const avg = calculateAverage(returns);
  const median = calculateMedian(returns);
  const min = returns.length && Math.min(...returns);
  const max = returns.length && Math.max(...returns);
  const range = max - min;
  const p25 = calculatePercentile(returns, 25);
  const p50 = calculatePercentile(returns, 50);
  const p75 = calculatePercentile(returns, 75);
  const iqr = p75 - p25; // interquartile range
  const std = calculateStandardDeviation(returns, avg);
  const dist = calculateDistribution(returns, distBuckets);
  const negativeRate = returns.filter(r => r < 0).length / count * 100;

  // console.log(fund, fundReturns, benchmarkReturns);
  // const benchmarkReturnsMap = benchmarkReturns.reduce((acc, r) => {
  //   return { ...acc, [r.startDate]: r.returns };
  // }, {});
  const benchmarkReturnsMap = {};
  for (let i = 0, len = benchmarkReturns.length; i < len; i++) {
    const ret = benchmarkReturns[i];
    benchmarkReturnsMap[ret.startDate] = ret.returns;
  }

  let bmOverlapCount = 0;
  let bmBeatCount = 0;
  fundReturns.forEach(fundRet => {
    const bmRet = benchmarkReturnsMap[fundRet.startDate];
    if (!bmRet) return;
    bmOverlapCount++;
    if (fundRet.returns > bmRet) bmBeatCount++;
  });
  const bmOutperfRate = bmOverlapCount > 0 ? (bmBeatCount / bmOverlapCount) * 100 : null;


  // TODO: greater than benchmark
  // // vs benchmark
  // const fundReturnsMap = fundReturns.reduce((acc, r) => {
  //   return { ...acc, [r.buyDate]: r.cagr };
  // }, {});
  // const benchReturnsMap = benchmarkReturns.reduce((acc, r) => {
  //   return { ...acc, [r.buyDate]: r.cagr };
  // }, {});

  // let outperfCount = 0;
  // let overlapCount = 0;
  // // let beatCount = 0, upBenchCount = 0, upBeatCount = 0, dnBenchCount = 0, dnBeatCount = 0, benchWindowCount = 0;

  // Object.keys(fundReturnsMap).forEach(date => {
  //   if (benchReturnsMap[date] == null) return;

  //   overlapCount++;
  //   if (fundReturnsMap[date] > benchReturnsMap[date]) outperfCount++;
  //   // if (benchReturnsMap[date] > 0) { upBenchCount++; if (fundReturnsMap[date] > benchReturnsMap[date]) upBeatCount++; }
  //   // if (benchReturnsMap[date] < 0) { dnBenchCount++; if (fundReturnsMap[date] > benchReturnsMap[date]) dnBeatCount++; }
  // });

  // const outperfConsistency = overlapCount > 0 ? (outperfCount / overlapCount) * 100 : null;

  // console.log(`calculateRollingReturnStats (${fundReturns.length}):`, +(performance.now() - t).toFixed(2), 'ms'); // negligible

  return {
    count,
    avg,
    median,
    min,
    max,
    range,
    p25,
    p50,
    p75,
    iqr,
    std,
    dist,
    negativeRate,

    // overlapCount,
    // outperfCount,
    // outperfConsistency,
    bmOverlapCount,
    bmBeatCount,
    bmOutperfRate,
  };
}





function getMonthEndNavs_V1(navObj) {
  const m = {};
  for (const [date, nav] of Object.entries(navObj)) {
    const ym = date.slice(0, 7);
    if (!m[ym] || date > m[ym].date) m[ym] = { date, nav };
  }
  return m; // { "YYYY-MM": { date, nav } }
}
function generateMonthlyReturns_V1(options) {
  let { fund, navsMap, navsSorted, startDate, endDate } = options;
  startDate = new Date(startDate);
  endDate = new Date(endDate);

  const monthlyReturns = {};

  // const monthEndNavs = {};
  // const navRange = navsSorted.filter(n => n.date >= startDate && n.date <= endDate);
  // navRange.forEach(({ date, nav }) => {
  //   // const yyyyMm = date.toISOString().slice(0, 7);
  //   const yyyyMm = dateToStr(date).slice(0, 7);
  //   if (!monthEndNavs[yyyyMm] || date > monthEndNavs[yyyyMm].date) monthEndNavs[yyyyMm] = { date, nav };
  // });
  const monthEndNavs = getMonthEndNavs(navsSorted, startDate, endDate);
  const monthEndNavsArray = Object.entries(monthEndNavs).map(([month, { date, nav }]) => ({ month, date, nav }));
  // console.log(monthEndNavsArray);

  for (let i = 1, len = monthEndNavsArray.length; i < len; i++) {
    const prev = monthEndNavsArray[i - 1];
    const curr = monthEndNavsArray[i];
    // const ret = (curr.nav - prev.nav) / prev.nav * 100;
    // const ret = (curr.nav - prev.nav) / prev.nav;
    const ret = roundOff((curr.nav - prev.nav) / prev.nav);
    monthlyReturns[curr.month] = {
      month: curr.month,
      returns: ret,
      startDate: prev.date,
      endDate: curr.date,
      startNav: prev.nav,
      endNav: curr.nav,
    };
  }

  // console.log(monthlyReturns);
  return monthlyReturns;
}

function getMonthEndNavs({ fund, navsSorted, startDate, endDate }) {
  startDate = startDate && new Date(startDate);
  endDate = endDate && new Date(endDate);

  const monthEndNavs = {};
  const navRange = (startDate && endDate) ? navsSorted.filter(n => n.date >= startDate && n.date <= endDate) : navsSorted;
  navRange.forEach(({ date, nav }) => {
    const month = dateToStr(date).slice(0, 7);
    if (!monthEndNavs[month] || date > monthEndNavs[month].date) monthEndNavs[month] = { month, date, nav };
  });
  // const monthEndNavsArray = Object.entries(monthEndNavs).map(([yyyyMm, { date, nav }]) => ({ yyyyMm, date, nav }));
  return monthEndNavs;
}
function generateMonthlyReturns({ fund, navsSorted, startMonth, endMonth }) {
  // TODO: Require data for the full period: first available month must be ≤ startYM
  // if (!monthlyReturns[startDate.substring(0, 7)]) return [];

  // const monthEndNavsMap = getMonthEndNavs({ navsSorted, startDate, endDate }); // { "yyyy-mm": { month: 'yyyy-mm', date, nav } }
  // const monthEndNavs = Object.values(monthEndNavsMap); // will be sorted already

  const monthEndNavsMap = getMonthEndNavs({ fund, navsSorted }); // { "yyyy-mm": { month: 'yyyy-mm', date, nav } }
  const monthEndNavs = Object.values(monthEndNavsMap).filter(({ month }) => month >= startMonth && month <= endMonth);

  const monthlyReturns = {};
  for (let i = 1; i < monthEndNavs.length; i++) {
    const prevMonth = monthEndNavs[i - 1];
    const currMonth = monthEndNavs[i];
    if (prevMonth.nav && currMonth.nav) {
      const returns = (currMonth.nav - prevMonth.nav) / prevMonth.nav;
      monthlyReturns[currMonth.month] = {
        month: currMonth.month,
        returns,
        startDate: prevMonth.date,
        endDate: currMonth.date,
        startNav: prevMonth.nav,
        endNav: currMonth.nav,
      };
    }
  }
  return monthlyReturns;
}

function calculateCaptureRatios(options) {
  const { fund, fundMonthlyReturns, benchmarkMonthlyReturns } = options;

  // TODO: ensure returns arrays are aligned

  // https://freefincal.com/introduction-downside-upside-capture-ratios/
  let fundUpsideProduct = 1;
  let benchUpsideProduct = 1;
  let fundDownsideProduct = 1;
  let benchDownsideProduct = 1;
  let upsideMonths = 0;
  let downsideMonths = 0;
  Object.values(benchmarkMonthlyReturns).forEach((br, i) => {
    const fr = fundMonthlyReturns[br.month];
    if (!fr) {
      // console.log(br, fr);
      return;
    }

    // ignore: Convert percentage returns to geometric return factors (e.g., 12% -> 1.12)
    if (br.returns > 0) {
      fundUpsideProduct *= 1 + fr.returns;
      benchUpsideProduct *= 1 + br.returns;
      upsideMonths++;
    } else if (br.returns < 0) {
      fundDownsideProduct *= 1 + fr.returns;
      benchDownsideProduct *= 1 + br.returns;
      downsideMonths++;
    }
  });

  // Calculate cumulative returns for upside and downside environments
  const fundUpsideCum = fundUpsideProduct - 1;
  const benchUpsideCum = benchUpsideProduct - 1;
  const fundDownsideCum = fundDownsideProduct - 1;
  const benchDownsideCum = benchDownsideProduct - 1;

  // // Avoid division by zero if benchmark never went up or down in the data set
  // const upsideCaptureRatio = benchUpsideCum !== 0 ? (fundUpsideCum / benchUpsideCum) * 100 : 0;
  // const downsideCaptureRatio = benchDownsideCum !== 0 ? (fundDownsideCum / benchDownsideCum) * 100 : 0;
  // const captureRatio = downsideCaptureRatio !== 0 ? upsideCaptureRatio / downsideCaptureRatio : null;

  const fundUpsideGeoAvg = Math.pow(1 + fundUpsideCum, 12 / upsideMonths) - 1;
  const benchUpsideGeoAvg = Math.pow(1 + benchUpsideCum, 12 / upsideMonths) - 1;
  const fundDownsideGeoAvg = Math.pow(1 + fundDownsideCum, 12 / downsideMonths) - 1;
  const benchDownsideGeoAvg = Math.pow(1 + benchDownsideCum, 12 / downsideMonths) - 1;

  const upsideCaptureRatio = benchUpsideGeoAvg !== 0 ? (fundUpsideGeoAvg / benchUpsideGeoAvg) * 100 : 0;
  const downsideCaptureRatio = benchDownsideGeoAvg !== 0 ? (fundDownsideGeoAvg / benchDownsideGeoAvg) * 100 : 0;
  const captureRatio = downsideCaptureRatio !== 0 ? upsideCaptureRatio / downsideCaptureRatio : null;

  return {
    upsideCaptureRatio,
    downsideCaptureRatio,
    captureRatio,
  };
}

function calculateStandardDeviationTrailing_V1({ fund, navsSorted, years }) {
  // Use month-end NAVs only, excluding the current (potentially incomplete) month.
  // E.g. for 3Y on 2026-07-20: window is 2023-06 → 2026-06 (36 monthly returns).
  const allMonthEnds = getMonthEndNavs({ navsSorted }); // { "YYYY-MM": { date, nav } }
  const months = Object.keys(allMonthEnds).sort();
  if (months.length < 2) return null;

  // End = one completed month before the latest data month
  const latestYM = months[months.length - 1];
  const [ly, lm] = latestYM.split('-').map(Number);
  const endYM = lm === 1
    ? `${ly - 1}-12`
    : `${ly}-${String(lm - 1).padStart(2, '0')}`;

  // Start = same month, `years` years earlier
  const [ey, em] = endYM.split('-').map(Number);
  const startYM = `${ey - years}-${String(em).padStart(2, '0')}`;

  // Require data for the full period: first available month must be ≤ startYM
  if (!allMonthEnds[startYM]) return null;

  const window = months.filter(ym => ym >= startYM && ym <= endYM);
  const rets = [];
  for (let i = 1; i < window.length; i++) {
    const prev = allMonthEnds[window[i - 1]].nav;
    const curr = allMonthEnds[window[i]].nav;
    if (prev && curr) rets.push(curr / prev - 1);
  }
  console.log(window, rets);
  if (rets.length < 10) return null;

  // const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  // const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1);
  // return Math.sqrt(variance) * Math.sqrt(12) * 100; // annualised %
  const std = calculateStandardDeviation(rets);
  return std * Math.sqrt(12) * 100; // annualised %
}
function calculateStandardDeviationTrailing({ fund, monthlyReturns }) {
  // monthlyReturns = monthlyReturns ?? generateMonthlyReturns({ navsSorted, startDate, endDate });
  const std = calculateStandardDeviation(Object.values(monthlyReturns).map(r => r.returns));
  return std * Math.sqrt(12) * 100; // annualised %
}

function chatgptRatios(fundNAVs, benchmarkNAVs, riskFreeRate = 0.06, periodsPerYear = 12) {
  if (fundNAVs.length !== benchmarkNAVs.length || fundNAVs.length < 2) {
    throw new Error('NAV arrays must be same length and have at least 2 points');
  }
 
  // Helper functions
  const mean = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
  const stdDev = arr => {
    const m = mean(arr);
    return Math.sqrt(mean(arr.map(x => (x - m) ** 2)));
  };
  const covariance = (a, b) => {
    const ma = mean(a), mb = mean(b);
    return mean(a.map((v, i) => (v - ma) * (b[i] - mb)));
  };
  const variance = arr => stdDev(arr) ** 2;
 
  // Convert NAVs to periodic returns
  const fundReturns = fundNAVs.slice(1).map((v, i) => v / fundNAVs[i] - 1);
  const benchReturns = benchmarkNAVs.slice(1).map((v, i) => v / benchmarkNAVs[i] - 1);
 
  // ---- Basic stats ----
  const avgFund = mean(fundReturns);
  const avgBench = mean(benchReturns);
  const volFund = stdDev(fundReturns);
  const volBench = stdDev(benchReturns);
  const betaVal = covariance(fundReturns, benchReturns) / variance(benchReturns);
 
  // Annualized CAGR
  const totalReturn = fundNAVs[fundNAVs.length - 1] / fundNAVs[0] - 1;
  const cagr = (fundNAVs[fundNAVs.length - 1] / fundNAVs[0]) ** (periodsPerYear / fundNAVs.length) - 1;
 
  // Risk-free rate per period
  const rfPerPeriod = riskFreeRate / periodsPerYear;
 
  // ---- Alpha (Jensen’s) ----
  const fundAnn = (1 + avgFund) ** periodsPerYear - 1;
  const benchAnn = (1 + avgBench) ** periodsPerYear - 1;
  const alpha = fundAnn - (riskFreeRate + betaVal * (benchAnn - riskFreeRate));
 
  // ---- Sharpe Ratio ----
  const excessReturns = fundReturns.map(r => r - rfPerPeriod);
  const sharpe = mean(excessReturns) / volFund * Math.sqrt(periodsPerYear);
 
  // ---- Sortino Ratio ----
  const downside = fundReturns.filter(r => r < rfPerPeriod);
  const downsideDev = stdDev(downside.length ? downside : [0]);
  const sortino = mean(excessReturns) / downsideDev * Math.sqrt(periodsPerYear);
 
  // ---- Max Drawdown ----
  let peak = fundNAVs[0], maxDD = 0;
  for (let nav of fundNAVs) {
    peak = Math.max(peak, nav);
    maxDD = Math.max(maxDD, (peak - nav) / peak);
  }
 
  // ---- Tracking Error & Information Ratio ----
  const activeReturns = fundReturns.map((r, i) => r - benchReturns[i]);
  const trackingError = stdDev(activeReturns) * Math.sqrt(periodsPerYear);
  const informationRatio = ((fundAnn - benchAnn) / trackingError) || 0;
 
  return {
    cagr,
    totalReturn,
    volatility: volFund * Math.sqrt(periodsPerYear),
    beta: betaVal,
    alpha,
    sharpe,
    sortino,
    maxDrawdown: maxDD,
    trackingError,
    informationRatio,
  };
}
function copilotClaudeRatios() {
  const RISK_FREE_RATE = 0.065; // ~6.5% p.a. (India 10Y Gsec proxy)
  // Sharpe ratio = (CAGR - risk-free rate) / annualised std dev. Higher is better.
  function calculateSharpe(navs, years) {
    const cagr = calculateAnnualizedTrailingReturn(null, navs, years);
    const std = calculateStandardDeviation(null, navs, years);
    if (cagr == null || std == null || std === 0) return null;
    return (cagr / 100 - RISK_FREE_RATE) / (std / 100);
  }
  // Sortino ratio = (CAGR - risk-free rate) / downside deviation.
  // Downside deviation uses only months with negative returns, annualised.
  function calculateSortino(navs, years) {
    const cagr = calculateAnnualizedTrailingReturn(null, navs, years);
    if (cagr == null) return null;
    const allMonthEnds = monthEndNavs(navs);
    const months = Object.keys(allMonthEnds).sort();
    if (months.length < 2) return null;
    const latestYM = months[months.length - 1];
    const [ly, lm] = latestYM.split('-').map(Number);
    const endYM = lm === 1 ? `${ly - 1}-12` : `${ly}-${String(lm - 1).padStart(2, '0')}`;
    const [ey, em] = endYM.split('-').map(Number);
    const startYM = `${ey - years}-${String(em).padStart(2, '0')}`;
    if (!allMonthEnds[startYM]) return null;
    const window = months.filter(ym => ym >= startYM && ym <= endYM);
    const rets = [];
    for (let i = 1; i < window.length; i++) {
      const prev = allMonthEnds[window[i - 1]].v, curr = allMonthEnds[window[i]].v;
      if (prev && curr) rets.push(curr / prev - 1);
    }
    const negRets = rets.filter(r => r < 0);
    if (negRets.length < 3) return null;
    const mean = negRets.reduce((a, b) => a + b, 0) / negRets.length;
    const variance = negRets.reduce((a, b) => a + (b - mean) ** 2, 0) / (negRets.length - 1);
    const downsideDev = Math.sqrt(variance) * Math.sqrt(12);
    if (downsideDev === 0) return null;
    return (cagr / 100 - RISK_FREE_RATE) / downsideDev;
  }
  // Beta = Cov(fund, bench) / Var(bench) — measures sensitivity to benchmark movements.
  function calculateBeta(fundRets, benchRets) {
    if (fundRets.length !== benchRets.length || fundRets.length < 3) return null;
    const n = fundRets.length;
    const fMean = fundRets.reduce((a, b) => a + b, 0) / n;
    const bMean = benchRets.reduce((a, b) => a + b, 0) / n;
    let cov = 0, varB = 0;
    for (let i = 0; i < n; i++) {
      cov += (fundRets[i] - fMean) * (benchRets[i] - bMean);
      varB += (benchRets[i] - bMean) ** 2;
    }
    return varB === 0 ? null : cov / varB;
  }
  // Jensen's Alpha (%) = fund CAGR - (RF + beta × (bench CAGR - RF)).
  // Positive alpha means outperformance beyond what beta predicts.
  function calculateAlpha(navs, benchNavs, years) {
    const cagr = calculateAnnualizedTrailingReturn(null, navs, years);
    const benchCagr = calculateAnnualizedTrailingReturn(null, benchNavs, years);
    if (cagr == null || benchCagr == null) return null;
    const aligned = getAlignedMonthlyReturns(navs, benchNavs, years);
    if (!aligned) return null;
    const beta = calculateBeta(aligned.fundRets, aligned.benchRets);
    if (beta == null) return null;
    return cagr - (RISK_FREE_RATE * 100 + beta * (benchCagr - RISK_FREE_RATE * 100));
  }

  // R-squared (%) = correlation(fund, bench)^2 × 100.
  // Measures what % of fund's variance is explained by benchmark movements.
  function calculateRSquared(fundRets, benchRets) {
    if (fundRets.length !== benchRets.length || fundRets.length < 3) return null;
    const n = fundRets.length;
    const fMean = fundRets.reduce((a, b) => a + b, 0) / n;
    const bMean = benchRets.reduce((a, b) => a + b, 0) / n;
    let cov = 0, varF = 0, varB = 0;
    for (let i = 0; i < n; i++) {
      cov += (fundRets[i] - fMean) * (benchRets[i] - bMean);
      varF += (fundRets[i] - fMean) ** 2;
      varB += (benchRets[i] - bMean) ** 2;
    }
    const denom = Math.sqrt(varF * varB);
    if (denom === 0) return null;
    const corr = cov / denom;
    return corr * corr * 100;
  }

  // Treynor ratio = (CAGR - RF) / beta. Like Sharpe but uses systematic risk (beta) instead of total risk.
  function calculateTreynor(navs, benchNavs, years) {
    const cagr = calculateAnnualizedTrailingReturn(null, navs, years);
    if (cagr == null) return null;
    const aligned = getAlignedMonthlyReturns(navs, benchNavs, years);
    if (!aligned) return null;
    const beta = calculateBeta(aligned.fundRets, aligned.benchRets);
    if (beta == null || beta === 0) return null;
    return (cagr / 100 - RISK_FREE_RATE) / beta;
  }

  // Information ratio = (fund CAGR - bench CAGR) / tracking error.
  // Tracking error = annualised std dev of monthly excess returns (fund - bench).
  function calculateInfoRatio(navs, benchNavs, years) {
    const cagr = calculateAnnualizedTrailingReturn(null, navs, years);
    const benchCagr = calculateAnnualizedTrailingReturn(null, benchNavs, years);
    if (cagr == null || benchCagr == null) return null;
    const aligned = getAlignedMonthlyReturns(navs, benchNavs, years);
    if (!aligned) return null;
    const { fundRets, benchRets } = aligned;
    const excessRets = fundRets.map((r, i) => r - benchRets[i]);
    const mean = excessRets.reduce((a, b) => a + b, 0) / excessRets.length;
    const variance = excessRets.reduce((a, b) => a + (b - mean) ** 2, 0) / (excessRets.length - 1);
    const trackingError = Math.sqrt(variance) * Math.sqrt(12); // annualised
    if (trackingError === 0) return null;
    return (cagr - benchCagr) / (trackingError * 100);
  }
}

function calculateRatios({ fund, fundMonthlyReturns, benchmarkMonthlyReturns, years }) {
  // const RISK_FREE_RATE = 0.065; // ~6.5% p.a. (India 10Y Gsec proxy)
  const RISK_FREE_RATE = 0.0625; // matches mornign star values
  const periodsPerYear = 12; // monthly returns
  const riskFreeRatePerPeriod = RISK_FREE_RATE / periodsPerYear;

  // // Helper functions
  // const mean = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
  // // const stdDev = arr => {
  // //   const m = mean(arr);
  // //   return Math.sqrt(mean(arr.map(x => (x - m) ** 2)));
  // // };
  // const stdDev = arr => {
  //   const meanVal = mean(arr);
  //   const squaredDiffs = arr.map(val => Math.pow(val - meanVal, 2));
  //   const sumSquaredDiffs = squaredDiffs.reduce((sum, val) => sum + val, 0);
  //   const variance = sumSquaredDiffs / (arr.length - 1);
  //   return Math.sqrt(variance);
  // };
  // const covariance = (a, b) => {
  //   const ma = mean(a), mb = mean(b);
  //   return mean(a.map((v, i) => (v - ma) * (b[i] - mb)));
  // };
  // const variance = arr => stdDev(arr) ** 2;


  const fundMonthlyReturnsList = [];
  const benchmarkMonthlyReturnsList = [];
  const alignedMonthlyReturns = [];
  Object.keys(fundMonthlyReturns).forEach(month => {
    fundMonthlyReturnsList.push(fundMonthlyReturns[month].returns);
    benchmarkMonthlyReturnsList.push(benchmarkMonthlyReturns[month].returns);
    if (benchmarkMonthlyReturns[month]) alignedMonthlyReturns.push({
      fund: fundMonthlyReturns[month].returns,
      benchmark: benchmarkMonthlyReturns[month].returns,
    });
  });
  const returnsCount = alignedMonthlyReturns.length;


  // --- Standard Deviation - matches morningstar, valueresearchonline
  // monthlyReturns = monthlyReturns ?? generateMonthlyReturns({ navsSorted, startDate, endDate });
  // const std = calculateStandardDeviation(fundMonthlyReturnsList) * Math.sqrt(periodsPerYear) * 100; // annualised %
  const std = stdDev(fundMonthlyReturnsList) * Math.sqrt(periodsPerYear) * 100; // annualised %



  // --- Sharpe ratio - matches morningstar, close to valueresearch (depdends on RISK_FREE_RATE)
  const monthlyExcessReturns = fundMonthlyReturnsList.map(r => r - riskFreeRatePerPeriod);
  const monthlyStdDev = stdDev(fundMonthlyReturnsList);
  const sharpe = (monthlyStdDev === 0) ? 0 : mean(monthlyExcessReturns) / monthlyStdDev * Math.sqrt(periodsPerYear);



  // --- Sortino Ratio - close to valueresearch
  const downside = fundMonthlyReturnsList.filter(r => r < riskFreeRatePerPeriod);
  const downsideStdDev = stdDev(downside.length ? downside : [0]);
  const sortino = (downsideStdDev === 0) ? 0 : mean(monthlyExcessReturns) / downsideStdDev * Math.sqrt(periodsPerYear);



  // --- Beta, Alpha - close to morningstar
  let alpha = null;
  let beta = null;
  const fundExcess = alignedMonthlyReturns.map(r => r.fund - riskFreeRatePerPeriod);
  const benchmarkExcess = alignedMonthlyReturns.map(r => r.benchmark - riskFreeRatePerPeriod);
  const fundMean = mean(fundExcess);
  const benchmarkMean = mean(benchmarkExcess);
  // Perform Linear Regression Components
  let covarianceXY = 0;
  let varianceBench = 0;
  for (let i = 0; i < returnsCount; i++) {
    const benchDiff = benchmarkExcess[i] - benchmarkMean;
    const fundDiff = fundExcess[i] - fundMean;
    covarianceXY += benchDiff * fundDiff;
    varianceBench += benchDiff * benchDiff;
  }
  // If Benchmark variance is zero. Alpha cannot be determined
  if (varianceBench !== 0) {
    // const beta = covariance(alignedMonthlyReturns.map(r => r.fund), alignedMonthlyReturns.map(r => r.benchmark)) / variance(alignedMonthlyReturns.map(r => r.benchmark));
    beta = covarianceXY / varianceBench; // Beta (Slope coefficient)
    const monthlyAlpha = fundMean - (beta * benchmarkMean); // Monthly Alpha (Y-intercept: α = Mean(Y) - Beta * Mean(X))
    alpha = monthlyAlpha * periodsPerYear * 100; // Annualise Alpha (Industry standard is multiplying monthly alpha by 12)
  }



  // --- R-Squared - close to morningstar
  let rsquared;
  let sumFund = 0;
  let sumBench = 0;
  let sumFundSq = 0;
  let sumBenchSq = 0;
  let prodSum = 0;
  for (let i = 0; i < returnsCount; i++) {
    const f = alignedMonthlyReturns[i].fund;
    const b = alignedMonthlyReturns[i].benchmark;
    sumFund += f;
    sumBench += b;
    sumFundSq += f * f;
    sumBenchSq += b * b;
    prodSum += f * b;
  }
  const numerator = (returnsCount * prodSum) - (sumFund * sumBench);
  const denominator = Math.sqrt(
    ((returnsCount * sumFundSq) - (sumFund * sumFund)) * ((returnsCount * sumBenchSq) - (sumBench * sumBench)),
  );
  rsquared = (denominator === 0) ? null : Math.pow(numerator / denominator, 2) * 100;



  const treynor = 0;

  const info_ratio = 0;

  return {
    std,
    alpha,
    beta,
    sharpe,
    sortino,
    treynor,
    rsquared,
    info_ratio,
  };
}

function calculateDrawdown_V1({ fund, navsSorted, startDate, endDate }) {
  // startDate = new Date('2016-07-31');
  // endDate = new Date('2026-07-31');

  // 1. Filter and sort data chronologically within the chosen window
  // const filteredData = navsSorted
  //   .filter(item => item.date >= startDate && item.date <= endDate)
  //   .sort((a, b) => new Date(a.date) - new Date(b.date));

  const filteredData = navsSorted
    .filter(item => item.date >= startDate && item.date <= endDate);

  if (filteredData.length === 0) {
    return { error: 'No historical NAV data found for the selected date window.' };
  }

  let maxDrawdown = 0;
  let peakDate = filteredData[0].date;
  let valleyDate = filteredData[0].date;
    
  // Tracking current peak and tracking variables for the worst-case block
  let currentPeakValue = -Infinity;
  let currentPeakDate = null;
  let tempValleyDate = null;
  let currentMaxDDIndex = -1;

  // Track running tracking lists to compute recovery dates
  const drawdowns = [];
  const runningPeaks = [];

  // 2. Linear Scan to compute maximum peak-to-trough drop
  for (let i = 0; i < filteredData.length; i++) {
    const currentNav = filteredData[i].nav;
    const currentDate = filteredData[i].date;

    if (currentNav > currentPeakValue) {
      currentPeakValue = currentNav;
      currentPeakDate = currentDate;
    }

    // Calculate drawdown percentage relative to running peak
    const currentDrawdown = (currentNav - currentPeakValue) / currentPeakValue;
        
    drawdowns.push(currentDrawdown);
    runningPeaks.push({ value: currentPeakValue, date: currentPeakDate });

    // Update if this is the deepest valley encountered so far
    if (currentDrawdown < maxDrawdown) {
      maxDrawdown = currentDrawdown;
      peakDate = currentPeakDate;
      valleyDate = currentDate;
      currentMaxDDIndex = i; // Save index to determine full duration lifecycle
    }
  }

  // 3. Calculate Max Drawdown Duration (Peak -> Valley -> Recovery)
  let recoveryDate = 'Not Recovered Yet';
  let durationDays = 0;

  if (currentMaxDDIndex !== -1 && maxDrawdown < 0) {
    const targetPeakValue = runningPeaks[currentMaxDDIndex].value;
    const peakTime = new Date(peakDate);
    let recoveryFound = false;

    // Scan forward from the absolute valley point to locate the recovery day
    for (let j = currentMaxDDIndex; j < filteredData.length; j++) {
      if (filteredData[j].nav >= targetPeakValue) {
        recoveryDate = filteredData[j].date;
        durationDays = Math.round((new Date(recoveryDate) - peakTime) / (1000 * 60 * 60 * 24));
        recoveryFound = true;
        break;
      }
    }

    // If it hasn't recovered by the end of the data range, calculate duration up to the final date
    if (!recoveryFound) {
      const lastAvailableDate = new Date(filteredData[filteredData.length - 1].date);
      durationDays = Math.round((lastAvailableDate - peakTime) / (1000 * 60 * 60 * 24));
      recoveryDate = `Unrecovered (As of ${filteredData[filteredData.length - 1].date})`;
    }
  }

  const result = {
    maxDrawdownPercent: maxDrawdown * 100,
    peakDate: peakDate,
    valleyDate: valleyDate,
    recoveryDate: recoveryDate,
    maxDurationDays: durationDays,
    maxDurationMonths: Math.round(durationDays / 30),
  };
  // console.log(fund.info?.name, result);
  return result;
}
function calculateDrawdown({ fund, navsSorted, fundMonthlyReturns }) {
  let equity = 1;       // Starting portfolio value proxy
  let peak = 1;         // High-water mark
  let maxDrawdown = 0;  // Tracks the worst drop (as a positive fraction)
  let currentPeakDate = null;
  let peakDate = null;
  let valleyDate = null;

  const returnsArray = Object.values(fundMonthlyReturns).map(r => ({ date: r.endDate, returns: r.returns }));
  // const returnsArray = navsSorted.filter(n => n.date >= subtractYears(new Date(), years)).map(r => ({ date: r.date, returns: r.nav }));
  // console.log(navsSorted, returnsArray);
  for (let i = 0; i < returnsArray.length; i++) {
    // 1. Compound the return to get the current equity value
    equity *= (1 + returnsArray[i].returns);

    // 2. Update the running peak if a new high is reached
    if (equity > peak) {
      peak = equity;
      currentPeakDate = returnsArray[i].date;
    }

    // 3. Calculate drawdown from the current peak
    const currentDrawdown = (peak - equity) / peak;

    // 4. Update maximum drawdown if this drop is worse
    if (currentDrawdown > maxDrawdown) {
      maxDrawdown = currentDrawdown;
      peakDate = currentPeakDate;
      valleyDate = returnsArray[i].date;
    }
  }
  const durationDays = (new Date(valleyDate) - new Date(peakDate)) / (1000 * 60 * 60 * 24);
  return {
    maxDrawdownPercent: maxDrawdown * 100,
    peakDate: dateToStr(peakDate),
    valleyDate: dateToStr(valleyDate),
    maxDurationDays: durationDays,
    maxDurationMonths: Math.round(durationDays / 30),
  };
}



async function main() {
  // const { info, navs } = JSON.parse(fs.readFileSync('./scratchpad/navs/118834.json', 'utf-8'));

  // let benchmarkNavs = JSON.parse(fs.readFileSync('./scratchpad/navs/NIFTY_LARGEMIDCAP_250.json', 'utf-8'));
  // benchmarkNavs = Object.fromEntries(Object.entries(benchmarkNavs.tris).map(([date, val]) => [date, val.tri]));


  const options = {
    startDate :'2013-01-01',
    // startDate :'2020-01-01',
    years: 5,
  };

  console.time('calculating RR benchmark');
  const benchmarkReturns = generateRollingReturnLumpsumEntries_V2({
    fund: {},
    navs: benchmarkNavs,
    startDate: options.startDate,
    years: options.years,
    frequency: 'daily',
  });
  console.timeEnd('calculating RR benchmark');
  // console.log(calculateRollingReturnStats({ returns: benchmarkReturns }));

  console.time('calculating RR fund');
  const fundReturns = generateRollingReturnLumpsumEntries_V2({
    fund: {},
    navs,
    startDate: options.startDate,
    years: options.years,
    frequency: 'daily',
  });
  console.timeEnd('calculating RR fund');

  console.time('calculating RR fund stats');
  const stats = calculateRollingReturnStats({ returns: fundReturns, benchmarkReturns });
  console.timeEnd('calculating RR fund stats');
  console.log(info);
  console.log(options);
  console.log(stats);



  // https://www.advisorkhoj.com/mutual-funds-research/120586
  // https://www.thefundoo.com/FundCard/7627/ICICI-Prudential-Large-Cap--G-Dir
  // https://www.tickertape.in/mutualfunds/icici-pru-large-cap-fund-M_ICCBH
  // https://srinivesh.co.in/blog/best-mutual-funds-diy-criteria/
  // https://freefincal.com/equity-mutual-fund-screener-july-2026-shortlist-consistent-performers
  // https://freefincal.com/introduction-downside-upside-capture-ratios/
  // https://sharpely.in/mutual-funds/mirae-asset-large-midcap-fund-directgrowth/16563/calculators


  // trailing returns
  // arbitrary point-to-point returns

  // alpha
  // beta
  // sharpe
  // sotino
  // r-squard
  // treynor
  // information ratio

  // % of times fund beats benchmark index over selected period
  // % of times fund beats category avg. over selected period
  // s02: No of rollling return entries Fund (1 years)
  // s03: No of times fund has outperformed index (1 years)
  // s04: (s03/s02) rolling return outperformance Consistency Score
  // s05: upside performance consistency (percent of times fund performed better than category benchmark when benchmark was moving up)
  // s06: downside protection consistency (percent of times fund performed better than category benchmark when benchmark was moving down)
  // upside-capture-ratio = Upside-CAGR-Fund/Upside-CAGR-Index
  // downside-capture-ratio = Downside-CAGR-Fund/Downside-CAGR-Index
  // capture ratio = (upside capture / downside capture) - higher the better
  // upside capture consistency = percent of times upside-capture-ratio was > 100%
  // downside capture consistency = percent of times downside-capture-ratio was < 100%
  // s07: no of times fund outperformed index by 25%
  // s08: no of times fund underperformed index by 25%
  // s09: % outperformance (by 25%)
  // s10: % underperformance (by 25%)
  // srinivesh screener
  // % of various periods where the fund’s CAGR was among the top N in the category
  // % of times when the fund's return was greater than the category median

  // https://freefincal.com/introduction-downside-upside-capture-ratios/
  // count of outperformance over index, percent
  // upside performance consistency
  // downside protection consistency
  // rolling returns outperformance consistency
  // upside & downside capture consistency
  // upside & downside capture ratio


}
// main();


export default {
  // dateToStr,
  colorGradient,
  returnsColor,
  percentColor,

  getNavOnOrAfter,
  getNavOnOrBefore,
  getMonthEndNavs,

  mean,
  stdDev,
  calculateAbsReturn,
  calculateCagr,
  calculateStandardDeviation,

  calculateLumpsumReturns,
  calculateSipReturns,
  calculateXirr,

  // calculateYearToDateReturn,
  // calculateSinceInceptionReturn,
  // calculateAnnualizedTrailingReturn,

  // generateRollingReturnLumpsumEntries_V0,
  // generateRollingReturnLumpsumEntries_V1,
  generateRollingReturnLumpsumEntries,
  generateRollingReturnSipEntries,
  calculateRollingReturnStats,

  generateMonthlyReturns,
  calculateCaptureRatios,
  calculateStandardDeviationTrailing,
  calculateRatios,
  calculateDrawdown,
};
