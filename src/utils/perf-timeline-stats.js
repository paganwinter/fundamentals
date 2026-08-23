import { dateToStr, roundOff } from './utils.js';
import { calculateXirr } from './stats.js';


/**
 * Generate a daily performance graph for a set of folios, valued against each fund's NAVs.
 *
 * Units for each transaction are derived from `amount / navs[folio.isin][txn.date]` — txn.units
 * and txn.nav are intentionally ignored. Passing a different ISIN's NAV map under a folio's ISIN
 * key lets you compare hypothetical performance using the same transaction history.
 *
 * @param {Array}  folios  Folio objects, each with .folioNumber, .isin, and a .transactions array.
 *                         Each transaction: { date, type, amount, ... }
 *                         Types handled: PURCHASE, SIP, SWITCH_IN, STAMP_DUTY, REDEMPTION, SWITCH_OUT
 *                         Types ignored:  REVERSAL, TAX (and any unknown types)
 *
 * @param {Object} navs    Map of ISIN → NAV map: { [isin]: { "YYYY-MM-DD": number } }
 *                         Every folio's isin must appear as a key.
 *                         Transactions whose date has no entry in their ISIN's nav map are skipped.
 *
 * @returns {Array} One entry per calendar day from the first eligible transaction date to the
 *                  latest NAV date across all ISINs:
 *   {
 *     date:              string  — "YYYY-MM-DD"
 *     currentInvested:   number  — cost basis of currently held units (net of redeemed cost)
 *     realisedReturns:   number  — cumulative P&L from FIFO-matched redeemed lots
 *     currentValue:      number  — sum of (units × currentNav) across all held ISINs
 *     unrealisedReturns: number  — currentValue − currentInvested
 *     xirr:              number|null — annualised return % (XIRR), null if not calculable
 *   }
 */
export function calculateFundPerformanceGraph_(folios, fundsData) {
  if (!folios?.length || !fundsData) return [];

  const navsByIsin = {};
  fundsData.forEach(f => {
    navsByIsin[f.isin] = f.nav.navs;
  });


  // Date range: first transaction date → latest NAV date across all ISINs
  const allNavDates = Object.values(navsByIsin).flatMap(m => Object.keys(m)).sort();
  if (allNavDates.length < 1) return [];
  const lastNavDate = new Date(allNavDates[allNavDates.length - 1]);

  // Flatten + sort all transactions across all folios
  const allTransactions = folios
    .flatMap(folio => folio.transactions.map(txn => ({ folioNumber: folio.folioNumber, isin: folio.isin, ...txn })))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  if (allTransactions.length < 1) return [];

  const startDateStr = allTransactions[0].date;

  const lotsByFolio = {}; // FIFO lots keyed by folioNumber: { [folioNumber]: [{ units, nav }] }
  const cashflows = []; // for XIRR
  let txIdx = 0;
  let currentInvested = 0;
  let currentRealisedReturns = 0;
  let currentRedeemedValue = 0;

  // Current NAV per ISIN, carried forward from the last known value
  // initialise for all ISINs with null
  const currentNavByIsin = Object.keys(navsByIsin).reduce((acc, isin) => {
    return { ...acc, [isin]: null };
  }, {});

  const result = [];

  for (let date = new Date(startDateStr); date <= lastNavDate; date.setDate(date.getDate() + 1)) {
    const dateStr = dateToStr(date);

    // Update each ISIN's current NAV when available; carry forward on weekends / holidays
    Object.entries(navsByIsin).forEach(([isin, navMap]) => {
      if (navMap[dateStr] !== undefined) currentNavByIsin[isin] = navMap[dateStr];
    });

    let dailyInvested = 0;
    let dailyRealisedReturns = 0;

    // Process all transactions up to and including this date, after last processed transaction
    while (txIdx < allTransactions.length && new Date(allTransactions[txIdx].date) <= new Date(dateStr)) {
      const txn = allTransactions[txIdx];
      const amountAbs = Math.abs(txn.amount);


      const txnNavMap = navsByIsin[txn.isin];
      const txnNav = txnNavMap?.[txn.date] != null ? Number(txnNavMap[txn.date]) : null;

      // const txnNav = navsByIsin[txn.isin]?.[txn.date] ?? null;
      // if (txnNav) { // else it will have previous day's NAV
      //   currentNavByIsin[txn.isin] = txnNav;
      // }


      if (['PURCHASE', 'SIP', 'SWITCH_IN'].includes(txn.type)) {
        if (txnNav) {
          const units = amountAbs / txnNav;
          lotsByFolio[txn.folioNumber] = lotsByFolio[txn.folioNumber] ?? [];
          lotsByFolio[txn.folioNumber].push({ units, nav: txnNav, isin: txn.isin }); // nav = cost basis per unit
          dailyInvested += amountAbs;
          cashflows.push({ date: txn.date, amount: -amountAbs });
        }
      } else if (txn.type === 'STAMP_DUTY') {
        cashflows.push({ date: txn.date, amount: -amountAbs });
      } else if (['REDEMPTION', 'SWITCH_OUT'].includes(txn.type)) {
        if (txnNav) {
          let unitsToSell = amountAbs / txnNav;
          let purchasePrice = 0;

          // FIFO unwind — scoped to this folio only
          const folioLots = lotsByFolio[txn.folioNumber] ?? [];
          while (unitsToSell > 1e-9) {
            const lot = folioLots.find(l => l.units > 1e-9);
            if (!lot) break;
            if (lot.units <= unitsToSell) {
              purchasePrice += lot.units * lot.nav;
              unitsToSell -= lot.units;
              lot.units = 0;
            } else {
              purchasePrice += unitsToSell * lot.nav;
              lot.units -= unitsToSell;
              unitsToSell = 0;
            }
          }

          dailyInvested -= purchasePrice;
          dailyRealisedReturns += amountAbs - purchasePrice;
          currentRedeemedValue += amountAbs;
          cashflows.push({ date: txn.date, amount: amountAbs });
        }
      }
      // REVERSAL and TAX are intentionally skipped

      txIdx++;
    }

    currentInvested = roundOff(currentInvested + dailyInvested);
    currentRealisedReturns = roundOff(currentRealisedReturns + dailyRealisedReturns);

    // Sum (units × currentNav) per lot; skip this day if any ISIN with held units has no NAV yet
    let currentValue = 0;
    let canCompute = true;
    for (const lot of Object.values(lotsByFolio).flat()) {
      if (lot.units < 1e-9) continue;
      const nav = currentNavByIsin[lot.isin];
      if (nav === null) { canCompute = false; break; }
      currentValue += lot.units * nav;
    }
    if (!canCompute) continue;

    currentValue = roundOff(currentValue);
    const unrealisedReturns = roundOff(currentValue - currentInvested);
    const xirrValue = calculateXirr([...cashflows, { date: dateStr, amount: currentValue }]);
    const xirr = xirrValue !== null ? roundOff(xirrValue * 100) : null;

    result.push({
      date: dateStr,
      currentInvested,
      currentValue,
      currentRedeemedValue,
      totalValue: roundOff(currentRedeemedValue + currentValue),
      realisedReturns: currentRealisedReturns,
      unrealisedReturns,
      totalReturns: roundOff(currentRealisedReturns + unrealisedReturns),
      xirr,
    });
  }

  return result;
}

export function calculateFundPerformanceGraphV1(folios, navs) {
  if (!folios?.length || !navs) return [];

  const navDates = Object.keys(navs).sort();
  if (navDates.length < 1) return [];
  const lastNavDate = new Date(navDates[navDates.length - 1]);

  // Flatten + sort all transactions across all folios
  const allTransactions = folios
    .flatMap(folio => folio.transactions.map(txn => ({ folioNumber: folio.folioNumber, ...txn })))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  if (allTransactions.length < 1) return [];

  const startDateStr = allTransactions[0].date;

  const lotsByFolio = {}; // FIFO lots keyed by folioNumber: { [folioNumber]: [{ units, nav }] }
  const cashflows = []; // for XIRR
  let txIdx = 0;
  let currentInvested = 0;
  let currentRealisedReturns = 0;
  let currentRedeemedValue = 0;
  let currentNav = navs[startDateStr] ?? null;

  const result = [];

  for (let date = new Date(startDateStr); date <= lastNavDate; date.setDate(date.getDate() + 1)) {
    const dateStr = dateToStr(date);

    // Update current NAV when available; carry forward on weekends / holidays
    if (navs[dateStr] !== undefined) {
      currentNav = Number(navs[dateStr]);
    }

    let dailyInvested = 0;
    let dailyRealisedReturns = 0;

    // Process all transactions up to and including this date, after last processed transaction
    while (txIdx < allTransactions.length && new Date(allTransactions[txIdx].date) <= new Date(dateStr)) {
      const txn = allTransactions[txIdx];
      const amountAbs = Math.abs(txn.amount);
      const txnNav = navs[txn.date] != null ? Number(navs[txn.date]) : null;

      if (['PURCHASE', 'SIP', 'SWITCH_IN'].includes(txn.type)) {
        if (txnNav) {
          const units = amountAbs / txnNav;
          lotsByFolio[txn.folioNumber] = lotsByFolio[txn.folioNumber] ?? [];
          lotsByFolio[txn.folioNumber].push({ units, nav: txnNav }); // nav = cost basis per unit
          dailyInvested += amountAbs;
          cashflows.push({ date: txn.date, amount: -amountAbs });
        }
      } else if (txn.type === 'STAMP_DUTY') {
        // dailyInvested += amountAbs; // TODO: maybe dont include stamp duty in inv
        cashflows.push({ date: txn.date, amount: -amountAbs });
      } else if (['REDEMPTION', 'SWITCH_OUT'].includes(txn.type)) {
        if (txnNav) {
          let unitsToSell = amountAbs / txnNav;
          let purchasePrice = 0;
          let salePrice = amountAbs;

          // FIFO unwind — scoped to this folio only
          const folioLots = lotsByFolio[txn.folioNumber] ?? [];
          while (unitsToSell > 1e-9) {
            const lot = folioLots.find(l => l.units > 1e-9);
            if (!lot) break;

            if (lot.units <= unitsToSell) {
              purchasePrice += lot.units * lot.nav;
              unitsToSell -= lot.units;
              lot.units = 0;
            } else {
              purchasePrice += unitsToSell * lot.nav;
              lot.units -= unitsToSell;
              unitsToSell = 0;
            }
          }

          dailyInvested -= purchasePrice;
          dailyRealisedReturns += salePrice - purchasePrice;
          currentRedeemedValue += amountAbs;
          cashflows.push({ date: txn.date, amount: amountAbs });
        }
      }
      // REVERSAL and TAX are intentionally skipped

      txIdx++;
    }

    currentInvested = roundOff(currentInvested + dailyInvested);
    currentRealisedReturns = roundOff(currentRealisedReturns + dailyRealisedReturns);

    if (currentNav === null) continue;

    const unitsBalance = Object.values(lotsByFolio).flat().reduce((acc, lot) => acc + lot.units, 0);
    const currentValue = roundOff(unitsBalance * currentNav);
    const unrealisedReturns = roundOff(currentValue - currentInvested);

    const xirrValue = calculateXirr([...cashflows, { date: dateStr, amount: currentValue }]);
    const xirr = xirrValue !== null ? roundOff(xirrValue * 100) : null;

    result.push({
      date: dateStr,
      currentInvested,
      currentValue,
      currentRedeemedValue,
      totalValue: roundOff(currentRedeemedValue + currentValue),
      realisedReturns: currentRealisedReturns,
      unrealisedReturns,
      totalReturns: roundOff(currentRealisedReturns + unrealisedReturns),
      xirr,
    });
  }

  return result;
}



export function calculatePerformanceGraphV2(folios, fundsData) {
  if (!folios?.length || !fundsData?.length) return [];

  const navs = fundsData[0].nav.navs; // TODO: support multiple funds in future

  const navDates = Object.keys(navs).sort();
  if (navDates.length < 1) return [];
  const lastNavDate = new Date(navDates[navDates.length - 1]);

  // Flatten + sort all transactions across all folios
  const allTransactions = folios
    .flatMap(folio => folio.transactions.map(txn => ({ folioNumber: folio.folioNumber, ...txn })))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  if (allTransactions.length < 1) return [];

  const startDateStr = allTransactions[0].date;

  const lotsByFolio = {}; // FIFO lots keyed by folioNumber: { [folioNumber]: [{ units, nav }] }
  const cashflows = []; // for XIRR
  let txIdx = 0;
  let currentInvested = 0;
  let currentRealisedReturns = 0;
  let currentRedeemedValue = 0;
  let currentNav = navs[startDateStr] ?? null;

  const result = [];

  for (let date = new Date(startDateStr); date <= lastNavDate; date.setDate(date.getDate() + 1)) {
    const dateStr = dateToStr(date);

    // Update current NAV when available; carry forward on weekends / holidays
    if (navs[dateStr] !== undefined) {
      currentNav = Number(navs[dateStr]);
    }

    let dailyInvested = 0;
    let dailyRealisedReturns = 0;

    // Process all transactions up to and including this date, after last processed transaction
    while (txIdx < allTransactions.length && new Date(allTransactions[txIdx].date) <= new Date(dateStr)) {
      const txn = allTransactions[txIdx];
      const amountAbs = Math.abs(txn.amount);
      const txnNav = navs[txn.date] != null ? Number(navs[txn.date]) : null;

      if (['PURCHASE', 'SIP', 'SWITCH_IN'].includes(txn.type)) {
        if (txnNav) {
          const units = amountAbs / txnNav;
          lotsByFolio[txn.folioNumber] = lotsByFolio[txn.folioNumber] ?? [];
          lotsByFolio[txn.folioNumber].push({ units, nav: txnNav }); // nav = cost basis per unit
          dailyInvested += amountAbs;
          cashflows.push({ date: txn.date, amount: -amountAbs });
        }
      } else if (txn.type === 'STAMP_DUTY') {
        // dailyInvested += amountAbs; // TODO: maybe dont include stamp duty in inv
        cashflows.push({ date: txn.date, amount: -amountAbs });
      } else if (['REDEMPTION', 'SWITCH_OUT'].includes(txn.type)) {
        if (txnNav) {
          let unitsToSell = amountAbs / txnNav;
          let purchasePrice = 0;
          let salePrice = amountAbs;

          // FIFO unwind — scoped to this folio only
          const folioLots = lotsByFolio[txn.folioNumber] ?? [];
          while (unitsToSell > 1e-9) {
            const lot = folioLots.find(l => l.units > 1e-9);
            if (!lot) break;

            if (lot.units <= unitsToSell) {
              purchasePrice += lot.units * lot.nav;
              unitsToSell -= lot.units;
              lot.units = 0;
            } else {
              purchasePrice += unitsToSell * lot.nav;
              lot.units -= unitsToSell;
              unitsToSell = 0;
            }
          }

          dailyInvested -= purchasePrice;
          dailyRealisedReturns += salePrice - purchasePrice;
          currentRedeemedValue += amountAbs;
          cashflows.push({ date: txn.date, amount: amountAbs });
        }
      }
      // REVERSAL and TAX are intentionally skipped

      txIdx++;
    }

    currentInvested = roundOff(currentInvested + dailyInvested);
    currentRealisedReturns = roundOff(currentRealisedReturns + dailyRealisedReturns);

    if (currentNav === null) continue;

    const unitsBalance = Object.values(lotsByFolio).flat().reduce((acc, lot) => acc + lot.units, 0);
    const currentValue = roundOff(unitsBalance * currentNav);
    const unrealisedReturns = roundOff(currentValue - currentInvested);

    const xirrValue = calculateXirr([...cashflows, { date: dateStr, amount: currentValue }]);
    const xirr = xirrValue !== null ? roundOff(xirrValue * 100) : null;

    result.push({
      date: dateStr,
      currentInvested,
      currentValue,
      currentRedeemedValue,
      totalValue: roundOff(currentRedeemedValue + currentValue),
      realisedReturns: currentRealisedReturns,
      unrealisedReturns,
      totalReturns: roundOff(currentRealisedReturns + unrealisedReturns),
      xirr,
    });
  }

  return result;
}

export function calculatePerformanceGraphV3({ folios, navMap, name }) {
  // TODO
  // for overall portfolio:
  // - invested value is 14,999 lesser than stats card
  // - current value is 49,104 lesser than stats card
  // - total return is 34,085 lesser

  // in nippon small cap:
  // - invested is 10,000 lesser

  // in mirae large cap:
  // - invested is 5,000 lesser
  // - current value is 10,193 lesser
  // - total returns i 5,194 lesser

  // console.time(`calculatePerformanceGraphV3:${name}`);
  // return [];
  if (!folios?.length) return [];

  const isinsList = [...new Set(folios.map(folio => folio.isin))];

  const allTransactions = folios
    .flatMap(folio => folio.transactions.map(txn => ({ folioNumber: folio.folioNumber, isin: folio.isin, ...txn })))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  if (allTransactions.length < 1) return [];

  const startDateStr = allTransactions[0].date;
  // const navDates = Object.keys(navs).sort();
  // if (navDates.length < 1) return [];
  // const lastNavDate = new Date(navDates[navDates.length - 1]);
  const endDate = new Date();

  const lotsByIsinFolio = {}; // FIFO lots keyed by folioNumber: { [folioNumber]: [{ units, nav }] }

  // const navs = fundsData[0].nav.navs;
  const currentNavByIsin = {};
  isinsList.forEach(isin => {
    currentNavByIsin[isin] = navMap[isin][startDateStr] ?? null;
  });

  const cashflows = []; // for XIRR
  let txIdx = 0;
  let currentInvested = 0;
  let currentRealisedReturns = 0;
  let currentRedeemedValue = 0;

  const result = [];

  for (let date = new Date(startDateStr); date <= endDate; date.setDate(date.getDate() + 1)) {
    const dateStr = dateToStr(date);

    let dailyNetInvested = 0;
    let dailyRealisedReturns = 0;

    // let currentNav = navs[startDateStr] ?? null;
    // if (navs[dateStr] !== undefined) {
    //   currentNav = Number(navs[dateStr]);
    // }
    // Update current NAV when available; carry forward on weekends / holidays
    isinsList.forEach((isin) => {
      currentNavByIsin[isin] = navMap[isin]?.[dateStr] ?? currentNavByIsin[isin];
    });


    // Process all transactions up to and including this date, after last processed transaction
    while (txIdx < allTransactions.length && new Date(allTransactions[txIdx].date) <= new Date(dateStr)) {
      const txn = allTransactions[txIdx];
      const amountAbs = Math.abs(txn.amount);

      // const txnNavMap = navsByIsin[txn.isin];
      // const txnNav = txnNavMap?.[txn.date] != null ? Number(txnNavMap[txn.date]) : null;
      // const txnNav = navs[txn.date] != null ? Number(navs[txn.date]) : null;
      const txnNav = currentNavByIsin[txn.isin];

      if (['PURCHASE', 'SIP', 'SWITCH_IN'].includes(txn.type)) {
        if (txnNav) {
          const units = amountAbs / txnNav;
          dailyNetInvested += amountAbs;

          lotsByIsinFolio[txn.isin] = lotsByIsinFolio[txn.isin] ?? {};
          lotsByIsinFolio[txn.isin][txn.folioNumber] = lotsByIsinFolio[txn.isin][txn.folioNumber] ?? [];
          lotsByIsinFolio[txn.isin][txn.folioNumber].push({ units, nav: txnNav });

          cashflows.push({ date: txn.date, amount: -amountAbs });
        } else {
          // TODO: ensure navs are available for all ISINs on all txn dates, else this will cause issues
          console.warn(`NAV not available for ISIN ${txn.isin} on date ${txn.date}`);
        }
      } else if (txn.type === 'STAMP_DUTY') {
        // dailyNetInvested += amountAbs; // TODO: maybe dont include stamp duty in inv
        cashflows.push({ date: txn.date, amount: -amountAbs });
      } else if (['REDEMPTION', 'SWITCH_OUT'].includes(txn.type)) {
        if (txnNav) {
          let unitsToSell = amountAbs / txnNav;
          let purchasePrice = 0;
          let salePrice = amountAbs;

          // FIFO unwind — scoped to this folio and fund only
          const isinFolioLots = lotsByIsinFolio[txn.isin]?.[txn.folioNumber] ?? [];
          while (unitsToSell > 1e-9) {
            const lot = isinFolioLots.find(l => l.units > 1e-9);
            if (!lot) break;

            if (lot.units <= unitsToSell) {
              purchasePrice += lot.units * lot.nav;
              unitsToSell -= lot.units;
              lot.units = 0;
            } else {
              purchasePrice += unitsToSell * lot.nav;
              lot.units -= unitsToSell;
              unitsToSell = 0;
            }
          }

          dailyNetInvested -= purchasePrice;
          dailyRealisedReturns += salePrice - purchasePrice;
          currentRedeemedValue += amountAbs;
          cashflows.push({ date: txn.date, amount: amountAbs });
        } else {
          console.warn(`NAV not available for ISIN ${txn.isin} on date ${txn.date}`);
        }
      }
      // REVERSAL and TAX are intentionally skipped

      txIdx++;
    } // while() ends

    currentInvested = roundOff(currentInvested + dailyNetInvested);
    currentRealisedReturns = roundOff(currentRealisedReturns + dailyRealisedReturns);

    // if (currentNav === null) continue;

    // const unitsBalance = Object.values(lotsByFolio).flat().reduce((acc, lot) => acc + lot.units, 0);
    // const currentValue = roundOff(unitsBalance * currentNav);
    // const unrealisedReturns = roundOff(currentValue - currentInvested);

    let currentValue = 0;
    // calculate for each fund based on its units and nav
    Object.keys(lotsByIsinFolio).forEach(isin => {
      let fundUnitsBalance = 0;
      Object.keys(lotsByIsinFolio[isin]).forEach(folioNumber => {
        fundUnitsBalance += lotsByIsinFolio[isin][folioNumber].reduce((acc, lot) => acc + lot.units, 0);
      });
      // const fundCurrentValue = roundOff(fundUnitsBalance * currentNav);
      const fundCurrentValue = roundOff(fundUnitsBalance * currentNavByIsin[isin]);
      currentValue += fundCurrentValue;
    });
    const unrealisedReturns = roundOff(currentValue - currentInvested);

    // NOTE: do not add current value to main cashflows array
    // cashflows.push({ date: dateStr, amount: currentValue });
    // const xirrValue = calculateXirr(cashflows);
    const xirrValue = (new Date(dateStr).getDay() % 1) === 0 ? calculateXirr([...cashflows, { date: dateStr, amount: currentValue }]) : null;
    const xirr = xirrValue !== null ? roundOff(xirrValue * 100) : null;

    result.push({
      date: dateStr,
      currentInvested,
      currentValue,
      currentRedeemedValue,
      totalValue: roundOff(currentRedeemedValue + currentValue),
      realisedReturns: currentRealisedReturns,
      unrealisedReturns,
      totalReturns: roundOff(currentRealisedReturns + unrealisedReturns),
      xirr,
    });
  }

  // console.timeEnd(`calculatePerformanceGraphV3:${name}`);
  return result;
}
