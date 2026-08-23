/* eslint-disable no-useless-assignment */
import {
  dateToStr,
  roundOff,
  formatCurrency,
  formatFinancialYear,
} from './utils.js';
import {
  getFundNavs,
  getIndexNavs,
} from '../utils/nav.js';

// const transactionTypes = {
//   'PURCHASE':{}, 
//   'SIP':{},
//   'STAMP_DUTY':{}, 

//   'REDEMPTION':{},
//   'TAX':{}, 

//   'SWITCH_IN':{},
//   'SWITCH_OUT':{}, 
//   'REVERSAL':{},

//   'OTHER':{}, 
// };

// const LOW_VALUE = 1e-6;
const LOW_VALUE = 0.5;


function calculateXirr(cashflows) {
  if (cashflows.length < 2) return null;
  const MS_IN_YEAR = 365.25 * 24 * 3600 * 1000;
  const sorted = [...cashflows].sort((a, b) => new Date(a.date) - new Date(b.date));
  const t0 = new Date(sorted[0].date).getTime();
  const years = sorted.map(cf => (new Date(cf.date).getTime() - t0) / MS_IN_YEAR);
  const amounts = sorted.map(cf => cf.amount);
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



function compileFolioV1_(folio, fundsList) {
  const latestNav = fundsList.find(fund => fund.isin === folio.isin)?.nav?.latestNav || 0;
  const latestNavDate = fundsList.find(fund => fund.isin === folio.isin)?.nav?.latestNavDate || new Date().toISOString().split('T')[0];

  // Deep copy to avoid mutating original folio transaction objects across renders/calls
  let transactions = folio.transactions.map(t => ({ ...t })).sort((a, b) => new Date(a.date) - new Date(b.date));

  // Remove reversals and their corresponding PURCHASE/SIP transactions
  const reversals = transactions.filter(t => t.type === 'REVERSAL');
  // transactions = transactions.filter(t => t.type !== 'REVERSAL');
  reversals.forEach(rev => {
    const purchaseTxnIdx = transactions.findIndex(t =>
      t.date === rev.date &&
      t.amount === -rev.amount &&
      t.units === -rev.units &&
      (t.type === 'PURCHASE' || t.type === 'SIP'),
    );
    if (purchaseTxnIdx !== -1) {
      // transactions.splice(purchaseTxnIdx, 1);
      transactions[purchaseTxnIdx].type = `${transactions[purchaseTxnIdx].type}_REVERSED`;
    } else {
      console.log('REVERSAL: matching purchase/SIP not found', rev);
    }
  });


  // const BUY_TYPES = ['PURCHASE', 'SIP', 'SWITCH_IN'];
  // const SELL_TYPES = ['REDEMPTION', 'SWITCH_OUT'];

  let totalCashflows = [];
  let currentCashflows = [];
  let redeemedCashflows = [];
  let holdings = [];

  transactions.forEach(t => {
    const amountAbs = Math.abs(t.amount);
    const unitsAbs = Math.abs(t.units);

    // BUY
    if (['PURCHASE', 'SIP', 'SWITCH_IN'].includes(t.type)) {
      totalCashflows.push({ date: t.date, amount: -amountAbs });

      const costPerUnit = t.nav;
      // const costPerUnit = (invested + stamp_duty) / units; // TODO: include stamp duty in cost per unit ?
      const currentValue = roundOff(unitsAbs * latestNav);
      const currentReturns = roundOff(currentValue - amountAbs);

      holdings.push({
        date: t.date,
        nav: t.nav,
        costPerUnit,
        invested: amountAbs,
        stampDuty: 0,
        units: unitsAbs,
        redeemed: false,

        redeemedInvestment: 0,
        redeemedUnits: 0,
        redeemedValue: 0,
        redeemedReturns: 0,
        redeemedReturnsPerc: 0,

        currentInvested: amountAbs,
        currentUnitsBalance: unitsAbs,
        currentValue: currentValue,
        currentReturns: currentReturns,
        currentReturnsPerc: currentReturns > 0 ? roundOff((currentReturns / amountAbs) * 100) : 0,
        sales: [],
      });
    }
      
    if (t.type === 'STAMP_DUTY') {
      const matchingHolding = holdings.find(l => l.date === t.date && l.stampDuty === 0);
      if (matchingHolding) {
        matchingHolding.stampDuty = amountAbs;
      }
      totalCashflows.push({ date: t.date, amount: -amountAbs });
    }

    // SELL
    if (['REDEMPTION', 'SWITCH_OUT'].includes(t.type)) {
      totalCashflows.push({ date: t.date, amount: amountAbs });

      let unitsToSell = unitsAbs;
      const salePricePerUnit = t.nav;
      // const salePricePerUnit = amount / units; // TODO: include tax in sale value per unit ?
      while (unitsToSell > 0 && holdings.find(l => l.currentUnitsBalance > 0)) {
        const lot = holdings.find(l => l.currentUnitsBalance > 0);

        let unitsToSellFromLot;
        if (lot.currentUnitsBalance <= unitsToSell) {
          // if oldest lot has fewer or equal units than we need to sell, sell the entire lot and move on to the next lot to sell rest of the units
          unitsToSellFromLot = lot.currentUnitsBalance;
          lot.redeemed = true;
        } else {
          // if oldest lot has more units than we need to sell, sell only the required units and reduce the lot units balance
          unitsToSellFromLot = unitsToSell;
        }

        const purchaseValue = roundOff(unitsToSellFromLot * lot.costPerUnit, 0);
        const saleValue = roundOff(unitsToSellFromLot * salePricePerUnit, 3);
        const returns = roundOff(saleValue - purchaseValue, 3);

        unitsToSell = roundOff(unitsToSell - unitsToSellFromLot, 3);

        lot.currentUnitsBalance = roundOff(lot.currentUnitsBalance - unitsToSellFromLot, 3);
        lot.currentInvested = roundOff(lot.currentInvested - purchaseValue);
        lot.currentValue = roundOff(lot.currentUnitsBalance * latestNav);
        lot.currentReturns = roundOff(lot.currentValue - lot.currentInvested);
        lot.currentReturnsPerc = lot.currentInvested > 0 ? roundOff((lot.currentReturns / lot.currentInvested) * 100) : 0;

        lot.redeemedInvestment = roundOff(lot.redeemedInvestment + purchaseValue);
        lot.redeemedUnits = roundOff(lot.redeemedUnits + unitsToSellFromLot);
        lot.redeemedValue = roundOff(lot.redeemedValue + saleValue);
        lot.redeemedReturns = roundOff(lot.redeemedReturns + returns);
        lot.redeemedReturnsPerc = lot.redeemedInvestment > 0 ? roundOff(lot.redeemedReturns / lot.redeemedInvestment * 100) : 0;

        lot.sales.push({
          date: t.date,
          nav: t.nav,
          units: unitsToSellFromLot,
          value: saleValue,
        });
      }
    }

    if (t.type === 'REVERSAL') {
      // 
    }

    if (t.type === 'TAX') {
      // tax is excluded from redemption value, do not add to cashflows
    }
  });

  holdings.forEach(l => {
    if (l.currentUnitsBalance > LOW_VALUE) { // if current units balance is greater than a small threshold (to avoid floating point issues)
      currentCashflows.push({
        date: l.date,
        amount: -l.currentInvested,
      });
      currentCashflows.push({
        date: l.date,
        amount: -l.stampDuty,
      });
    } else {
      redeemedCashflows.push({
        date: l.date,
        amount: -l.redeemedInvestment,
      });
      redeemedCashflows.push({
        date: l.date,
        amount: -l.stampDuty,
      });
      l.sales.forEach(sale => {
        redeemedCashflows.push({
          date: sale.date,
          amount: sale.value,
        });
      });
    }
  });


  // let totalInvested = 0;
  // let totalStampDuty = 0;
  // let totalUnits = folio.openingBalance;
  // let redeemedUnits = 0;
  // let redeemedValue = 0;
  // let totalSTT = 0;
  // transactions.forEach(t => {
  //   const amount = Math.abs(t.amount);
  //   const units = Math.abs(t.units);
  //   if (t.type === 'PURCHASE' || t.type === 'SIP' || t.type === 'SWITCH_IN') {
  //     totalInvested += amount;
  //     totalUnits += units;
  //   };
  //   if (t.type === 'STAMP_DUTY') {
  //     totalStampDuty += amount;
  //   };
  //   if (t.type === 'REDEMPTION' || t.type === 'SWITCH_OUT') {
  //     redeemedUnits += units;
  //     redeemedValue += amount;
  //   };
  //   if (t.type === 'REVERSAL') {
  //     // 
  //   };
  //   if (t.type === 'TAX') {
  //     totalSTT += amount;
  //   };
  // });

  let totalInvested = transactions.reduce((acc, t) => (['PURCHASE', 'SIP', 'SWITCH_IN'].includes(t.type) ? acc + Math.abs(t.amount) : acc), 0);
  let totalStampDuty = transactions.reduce((acc, t) => (['STAMP_DUTY'].includes(t.type) ? acc + Math.abs(t.amount) : acc), 0);
  let totalUnits = folio.openingBalance + transactions.reduce((acc, t) => (['PURCHASE', 'SIP', 'SWITCH_IN'].includes(t.type) ? acc + Math.abs(t.units) : acc), 0);
  let redeemedValue = transactions.reduce((acc, t) => (['REDEMPTION', 'SWITCH_OUT'].includes(t.type) ? acc + Math.abs(t.amount) : acc), 0);
  let redeemedUnits = transactions.reduce((acc, t) => (['REDEMPTION', 'SWITCH_OUT'].includes(t.type) ? acc + Math.abs(t.units) : acc), 0);
  let totalSTT = transactions.reduce((acc, t) => (['TAX'].includes(t.type) ? acc + Math.abs(t.amount) : acc), 0);

  totalInvested = roundOff(totalInvested);
  totalStampDuty = roundOff(totalStampDuty);
  totalUnits = roundOff(totalUnits, 3);
  redeemedValue = roundOff(redeemedValue);
  redeemedUnits = roundOff(redeemedUnits, 3);
  totalSTT = roundOff(totalSTT);

  let totalCost = roundOff(totalInvested + totalStampDuty);
  let currentCost = folio.costValue; // TODO calculate from txns if possible
  let currentUnits = roundOff(totalUnits - redeemedUnits, 3); // folio.closingBalance
  let currentValue = roundOff(currentUnits * latestNav);
  let redeemedCost = roundOff(totalCost - currentCost);

  let currentInvested = roundOff(holdings.reduce((sum, lot) => sum + lot.currentInvested, 0));
  let redeemedReturns = roundOff(holdings.reduce((sum, lot) => sum + lot.redeemedReturns, 0));
  // let realisedReturns = roundOff(holdings.reduce((sum, lot) => sum + lot.redeemedReturns, 0));

  let redeemedInvestment = roundOff(totalInvested - currentInvested);
  let redeemedReturnsPerc = redeemedInvestment > 0 ? roundOff((redeemedReturns / redeemedInvestment) * 100) : 0;

  let currentReturns = roundOff(currentValue - currentInvested); // for tax calculations, gains only against invested; for net gains, consider total cost (invested + stamp duty)
  let currentReturnsPerc = currentInvested > 0 ? roundOff((currentReturns / currentInvested) * 100) : 0;

  const totalValue = roundOff(redeemedValue + currentValue);
  // const totalReturns = roundOff(redeemedReturns + currentReturns);
  const totalReturns = roundOff(totalValue - totalInvested);
  const totalReturnsPerc = totalInvested > 0 ? roundOff((totalReturns / totalInvested) * 100) : 0;

  if (currentUnits > 0) totalCashflows.push({ date: latestNavDate, amount: currentValue });

  if (currentUnits > 0) currentCashflows.push({ date: latestNavDate, amount: currentValue });

  // const totalXirr = roundOff(calculateXirr(totalCashflows) * 100); // calculateXirr sorts the txns
  // const currentXirr = roundOff(calculateXirr(currentCashflows) * 100); // calculateXirr sorts the txns
  // const redeemedXirr = roundOff(calculateXirr(redeemedCashflows) * 100); // calculateXirr sorts the txns

  // alternate approach:
  // let totalInvested = roundOff(holdings.reduce((acc, l) => roundOff(acc + l.invested), 0));
  // let totalStampDuty = roundOff(holdings.reduce((acc, l) => roundOff(acc + l.stampDuty), 0));
  // let totalCost = roundOff(totalInvested + totalStampDuty);
  // let totalUnits = folio.openingBalance + holdings.reduce((acc, l) => roundOff(acc + l.units), 0);
  // let totalValue = roundOff(redeemedValue + currentValue);
  // let totalReturns = roundOff(redeemedReturns + currentReturns); // roundOff(totalValue - totalInvested)
  // let totalSTT = transactions.reduce((acc, t) => (['TAX'].includes(t.type) ? acc + Math.abs(t.amounts) : acc), 0);

  // let currentCost = folio.costValue; // TODO calculate from txns if possible
  // let currentUnits = roundOff(holdings.reduce((acc, l) => roundOff(acc + l.currentUnits), 0));
  // let currentValue = roundOff(currentUnits * latestNav);
  // let currentInvested = roundOff(holdings.reduce((acc, l) => roundOff(acc + l.currentInvested), 0));
  // let currentReturns = roundOff(currentValue - currentInvested);

  // let redeemedCost = roundOff(totalCost - currentCost);
  // let redeemedInvestment = roundOff(holdings.reduce((acc, l) => roundOff(acc + l.redeemedInvestment), 0));
  // let redeemedUnits = roundOff(holdings.reduce((acc, l) => roundOff(acc + l.redeemedUnits), 0));
  // let redeemedValue = roundOff(holdings.reduce((acc, l) => roundOff(acc + l.redeemedValue), 0));
  // let redeemedReturns = roundOff(holdings.reduce((acc, lot) => roundOff(acc + lot.redeemedReturns), 0));

  // // if(currentReturns !== currentReturns_) throw new Error(currentReturns+' != '+currentReturns_);

  const compiledFolio = {
    ...folio,
    stats: {
      totalCost,
      totalInvested,
      totalUnits, // not very useful
      totalStampDuty,
      totalValue,
      totalReturns,
      totalReturnsPerc,

      redeemedCost,
      redeemedInvestment,
      redeemedUnits, // not very useful
      redeemedValue,
      redeemedReturns,
      realisedReturns: redeemedReturns,
      redeemedReturnsPerc,
      totalSTT,

      currentCost,
      // currentCost_costValue: folio.costValue,
      currentInvested,
      currentUnits,
      // currentUnits_closingBalance: folio.closingBalance,
      currentValue,
      // unrealisedReturns,
      currentReturns,
      currentReturnsPerc,

      // totalXirr,
      // currentXirr,
      // redeemedXirr,
    },
    transactions,
    holdings,
    totalCashflows,
    cashflows: totalCashflows,
    currentCashflows,
    redeemedCashflows,
  };

  // // console.log(transactions);
  // console.log(folio.schemeName);
  // console.log('closingBalance', f.closingBalance);
  // console.log('costValue', f.costValue);
  // console.log('marketValue', f.marketValue);
  // console.log(fol);
  // console.log('');

  return compiledFolio;
}



function compileFolioStats({ folio, fundData, sameFund = true }) {
  // Deep copy to avoid mutating original folio transaction objects across renders/calls
  let transactions = folio.transactions.map(t => ({ ...t })).sort((a, b) => new Date(a.date) - new Date(b.date));

  const latestNav = fundData?.nav?.latestNav; // || 0;
  const latestNavDate = fundData?.nav?.latestNavDate; // || new Date().toISOString().split('T')[0];

  const holdings = [];
  const redemptions = [];
  const gainsStatements = [];
  const totalCashflows = [];
  const currentCashflows = [];
  const redeemedCashflows = [];

  transactions.forEach(t => {
    const date = t.date;
    const amountAbs = Math.abs(t.amount);
    const nav = sameFund ? t.nav : fundData.nav.navs[t.date];
    const unitsAbs = sameFund ? Math.abs(t.units) : amountAbs / nav;

    // BUY
    if (['PURCHASE', 'SIP', 'SWITCH_IN'].includes(t.type)) {
      totalCashflows.push({ date, amount: -amountAbs });

      // const costPerUnit = (invested + stamp_duty) / units;
      const costPerUnit = nav;
      const currentValue = roundOff(unitsAbs * latestNav);
      const currentReturns = roundOff(currentValue - amountAbs);

      holdings.push({
        date,
        nav,
        txnNav: t.nav,
        type: t.type,
        desc: t.description,
        folioNumber: folio.folioNumber,
        pan: folio.pan,
        isin: folio.isin,
        schemeName: folio.schemeName,
        category: folio.category,
        // folioPan: folio.pan,
        // folioIsin: folio.isin,
        // folioSchemeName: folio.schemeName,
        // peerScheme: fundData.schemeName,

        costPerUnit,
        invested: amountAbs,
        stampDuty: 0,
        units: unitsAbs,
        redeemed: false,

        redeemedCost: 0,
        redeemedInvestment: 0,
        redeemedUnits: 0,
        redeemedValue: 0,
        redeemedReturns: 0,
        redeemedReturnsPerc: 0,

        currentInvested: amountAbs,
        currentUnits: unitsAbs,
        currentValue,
        currentReturns,
        currentReturnsPerc: currentReturns > 0 ? roundOff((currentReturns / amountAbs) * 100) : 0,
        sales: [],
      });
    }
    if (t.type === 'STAMP_DUTY') {
      const matchingHolding = holdings.find(l => l.date === t.date && l.stampDuty === 0);
      if (matchingHolding) {
        matchingHolding.stampDuty = amountAbs;
      }
      totalCashflows.push({ date, amount: -amountAbs });
    }
    // SELL
    if (['REDEMPTION', 'SWITCH_OUT'].includes(t.type)) {
      totalCashflows.push({ date, amount: amountAbs });

      const redemption = {
        date,
        nav,
        txnNav: t.nav,
        type: t.type,
        desc: t.description,
        folioNumber: folio.folioNumber,
        pan: folio.pan,
        isin: folio.isin,
        schemeName: folio.schemeName,
        category: folio.category,

        units: unitsAbs,
        value: amountAbs,
        invested: 0,
        returns: 0,
        // returnsPerc: lot.redeemedInvestment > 0 ? roundOff(returns / lot.redeemedInvestment * 100) : 0,
        purchases: [],
      };

      const stmt = {
        // folioNumber: folio.folioNumber,
        // pan: folio.pan,
        // isin: folio.isin,
        // schemeName: folio.schemeName,
        // category: folio.category,
        // type: t.type,
        // desc: t.description,

        fy: formatFinancialYear(date),
        redemptionDate: date,
        redemptionNav: nav,
        redemptionUnits: unitsAbs,
        redemptionValue: roundOff(unitsAbs * nav, 2), // without deducting STT

        purchases: [],
        purchaseAvgNav: 0,
        purchaseValue: 0,
        purchaseAcquisitionValue: 0,

        capitalGains: 0,
        stcg: 0,
        ltcg: 0,
      };


      let unitsToSell = unitsAbs;
      const salePricePerUnit = nav;
      // const salePricePerUnit = amount / units; // TODO: include tax in sale value per unit ?
      while (unitsToSell > 0 && holdings.find(l => l.currentUnits > 0)) {
        const lot = holdings.find(l => l.currentUnits > 0);

        let unitsToSellFromLot;
        if (lot.currentUnits <= unitsToSell) {
          // if oldest lot has fewer or equal units than we need to sell, sell the entire lot and move on to the next lot to sell rest of the units
          unitsToSellFromLot = lot.currentUnits;
          lot.redeemed = true;
        } else {
          // if oldest lot has more units than we need to sell, sell only the required units and reduce the lot units balance
          unitsToSellFromLot = unitsToSell;
        }

        // const purchaseValue = roundOff(unitsToSellFromLot * lot.costPerUnit, 0);
        const purchaseValue = roundOff(unitsToSellFromLot * lot.nav);
        const totalSaleValue = roundOff(unitsToSellFromLot * salePricePerUnit, 3);
        const stt = totalSaleValue * (0.001/100);
        const saleValueLessSTT = roundOff(totalSaleValue - stt);
        // let saleValue = roundOff(saleValue - (saleValue * (0.001/100))); // deduct STT of 0.1% from sale value
        let saleValue = totalSaleValue;
        const returns = roundOff(saleValue - purchaseValue, 3);


        unitsToSell = roundOff(unitsToSell - unitsToSellFromLot, 3);

        lot.currentUnits = roundOff(lot.currentUnits - unitsToSellFromLot, 3);
        lot.currentInvested = roundOff(lot.currentInvested - purchaseValue);
        lot.currentValue = roundOff(lot.currentUnits * latestNav);
        lot.currentReturns = roundOff(lot.currentValue - lot.currentInvested);
        lot.currentReturnsPerc = lot.currentInvested > 0 ? roundOff((lot.currentReturns / lot.currentInvested) * 100) : 0;

        lot.redeemedCost = roundOff(lot.redeemedCost + purchaseValue, 0); // TODO: include stamp duty in redeemed cost ?
        lot.redeemedInvestment = roundOff(lot.redeemedInvestment + purchaseValue, 2);
        lot.redeemedUnits = roundOff(lot.redeemedUnits + unitsToSellFromLot, 3);
        lot.redeemedValue = roundOff(lot.redeemedValue + saleValue, 3);
        lot.redeemedReturns = roundOff(lot.redeemedReturns + returns);
        lot.redeemedReturnsPerc = lot.redeemedInvestment > 0 ? roundOff(lot.redeemedReturns / lot.redeemedInvestment * 100) : 0;

        lot.totalReturns = roundOff(lot.redeemedReturns + lot.currentReturns);
        lot.totalReturnsPerc = lot.totalInvested > 0 ? roundOff(lot.totalReturns / (lot.totalInvested) * 100) : 0;

        lot.sales.push({
          date,
          nav,
          txnNav: t.nav,
          units: unitsToSellFromLot,
          invested: purchaseValue,
          value: saleValue,
          // stt,
          returns,
          returnsPerc: purchaseValue > 0 ? roundOff(returns / purchaseValue * 100) : 0,
        });

        redemption.invested = roundOff(redemption.invested + purchaseValue, 2);
        redemption.purchases.push({
          date: lot.date,
          nav: lot.nav,
          // txnNav: t.nav,
          units: unitsToSellFromLot,
          invested: purchaseValue,
          value: saleValue,
          returns: roundOff(saleValue - purchaseValue),
          returnsPerc: roundOff((saleValue - purchaseValue) / purchaseValue * 100),
        });



        let acquisitionValue = 0;
        if (new Date(lot.date) >= new Date('2018-02-01')) {
          acquisitionValue = purchaseValue;
        } else {
          // https://www.icicidirect.com/services/nri-service/articles/how-is-long-term-capital-gain-tax-calculated/17747
          // Fair Market Value is the value on Jan 31, 2018
          // If sale value is higher than FMV, then acquisition value is the higher of FMV and actual purchase cost
          // Else, acquisition value is the higher of sale value and actual purchase cost
          const fairMarketValue = fundData.nav.navs['2018-01-31'];
          if (nav >= fairMarketValue) {
            acquisitionValue = Math.max(purchaseValue, roundOff(unitsToSellFromLot * fairMarketValue));
          } else {
            acquisitionValue = Math.max(saleValue, purchaseValue);
          }
          // if (folio.isin === 'INF209K01LF3') console.log(new Date(lot.date), lot.nav, fairMarketValue, nav);
        }
        const daysHeld = (new Date(t.date) - new Date(lot.date)) / (1000 * 60 * 60 * 24);
        const capitalGains = roundOff(totalSaleValue - acquisitionValue);
        const totalGains = roundOff(totalSaleValue - purchaseValue);
        const totalGainsPec = roundOff((totalGains / purchaseValue) * 100);
        let ltcg = 0;
        let stcg = 0;

        // Equity: > 12 months is LTCG. <= 12 months is STCG.
        // TODO: identify if equity or debt fund, and apply appropriate tax rules. For now, assuming equity fund.
        if (daysHeld > 365) {
          ltcg += capitalGains;
        } else {
          stcg += capitalGains;
        }

        stmt.purchases.push({
          units: unitsToSellFromLot,

          date: lot.date,
          nav: lot.nav,
          value: purchaseValue, // TODO: with or without stamp duty ?
          acquisitionValue,

          redemptionDate: t.date,
          redemptionNav: nav,
          redemptionValue: roundOff(unitsToSellFromLot * salePricePerUnit, 2), // without STT deduction

          daysHeld,
          capitalGains,
          stcg,
          ltcg,

          totalGains,
          totalGainsPec,
        });
      }

      redemption.returns = roundOff(redemption.value - redemption.invested, 3);
      redemption.returnsPerc = redemption.invested > 0 ? roundOff((redemption.returns / redemption.invested) * 100) : 0;
      redemption.navAvg = redemption.invested / redemption.units;
      const redemptionCashflows = [...redemption.purchases.map(p => ({ date: p.date, amount: -p.invested })), { date, amount: redemption.value }];
      redemption.xirr = (calculateXirr(redemptionCashflows) || 0) * 100;
      redemptions.push(redemption);


      // purchaseAvgNav: 0,
      // purchaseValue: 0,
      // purchaseAcquisitionValue: 0,
      // gains: 0,
      // stcg: 0,
      // ltcg: 0,
      // stmt.purchaseAvgNav = stmt.purchaseValue;
      stmt.purchases.forEach(p => {
        stmt.purchaseValue = roundOff(stmt.purchaseValue + p.value);
        stmt.purchaseAcquisitionValue = roundOff(stmt.purchaseAcquisitionValue + p.acquisitionValue);
        stmt.ltcg = roundOff(stmt.ltcg + p.ltcg);
        stmt.stcg = roundOff(stmt.stcg + p.stcg);
        stmt.capitalGains = roundOff(stmt.capitalGains + p.capitalGains, 2);
      });
      gainsStatements.push(stmt);
    }
    if (t.type === 'REVERSAL') {
      //
    }
    if (t.type === 'TAX') {
      // tax is excluded from redemption value, do not add to cashflows
    }
  });
  const currentUnits = roundOff(holdings.reduce((sum, lot) => sum + lot.currentUnits, 0), 3);
  const currentValue = currentUnits * latestNav;
  if (currentUnits > 0) totalCashflows.push({ date: latestNavDate, amount: currentValue });

  const final = {
    // totalUnits: folio.openingBalance,
    // currentCost: folio.costValue,
    currentValue,
  };

  // TODO: calculate from raw or from holdings ?
  // totalInvested = sum(buy amount)
  // totalStampDuty = sum(stamp duty)
  // redeemedInvestment = sum(sold units * nav@buy) [sum(purchase price of sold units)]
  // redeemedCost = redeemedInvestment + sum(stamp duty of sold units)
  // redeemedUnits = sum(sell units)
  // redeemedValue = sum(sell amount) [sum(sell units * sell nav)]

  // totalCost = totalInvested + totalStampDuty
  // totalUnits = sum(buy units)
  // totalValue = N/A
  // totalReturns = redeemedReturns + currentReturns
  // totalReturnsPerc = totalReturns / totalInvestment * 100
  // redeemedReturns = redeemedValue - redeemedInvestment
  // redeemedReturnsPerc = redeemedReturns / redeemedInvestment * 100
  // currentInvested = totalInvested - redeemedInvestment
  // currentCost = totalCost - redeemedCost
  // currentUnits = totalUnits - redeemedUnits
  // currentValue = currentUnits * nav
  // currentReturns = currentValue - currentInvested
  // currentReturnsPerc = currentReturns / currentInvested * 100

  // TODO: calculate from raw or from holdings ?
  holdings.forEach(l => {
    final.totalCost = roundOff((final.totalCost || 0) + l.invested + l.stampDuty);
    final.totalStampDuty = roundOff((final.totalStampDuty || 0) + l.stampDuty);
    final.totalInvested = roundOff((final.totalInvested || 0) + l.invested);
    final.totalUnits = roundOff((final.totalUnits || 0) + l.units, 3);
    final.totalValue = roundOff((final.totalValue || 0) + l.redeemedValue + l.currentValue);
    final.totalReturns = roundOff((final.totalReturns || 0) + l.redeemedReturns + l.currentReturns);
    final.totalReturnsPerc = final.totalInvested > 0 ? roundOff((final.totalReturns / final.totalInvested) * 100) : 0;

    final.redeemedInvestment = roundOff((final.redeemedInvestment || 0) + l.redeemedInvestment);
    final.redeemedCost = roundOff((final.redeemedCost || 0) + l.redeemedCost);
    final.redeemedUnits = roundOff((final.redeemedUnits || 0) + l.redeemedUnits, 3);
    final.redeemedValue = roundOff((final.redeemedValue || 0) + l.redeemedValue); // TODO doesnt deduct STT
    final.redeemedReturns = roundOff((final.redeemedReturns || 0) + l.redeemedReturns);
    final.redeemedReturnsPerc = final.redeemedInvestment > 0 ? roundOff((final.redeemedReturns / final.redeemedInvestment) * 100) : 0;

    final.currentCost = roundOff((final.currentCost || 0) + l.currentInvested + l.stampDuty);
    final.currentInvested = roundOff((final.currentInvested || 0) + l.currentInvested);
    final.currentStampDuty = l.currentUnits > 0 ? roundOff((final.currentStampDuty || 0) + l.stampDuty) : (final.currentStampDuty || 0);
    final.currentUnits = roundOff((final.currentUnits || 0) + l.currentUnits, 3);
    // final.currentValue = roundOff((final.currentValue || 0) + l.currentValue);
    final.currentReturns = roundOff((final.currentReturns || 0) + l.currentReturns);
    final.currentReturnsPerc = final.currentInvested > 0 ? roundOff((final.currentReturns / final.currentInvested) * 100) : 0;
  });
  // final.redeemedCost = roundOff((final.totalCost - final.currentCost));

  final.sips = folio.sips?.list?.map(sip => {
    return { ...sip, folio: folio.folioNumber, isin: folio.isin, pan: folio.pan, schemeName: folio.schemeName };
  });
  final.sipAmount = folio.sips?.total;
  final.sipCount = folio.sips?.list?.length || 0;

  return {
    stats: final,
    holdings,
    redemptions,
    gainsStatements,
    // sips: final.sips,
    // sips: folio.sips?.list,
    // transactions,

    cashflows: totalCashflows,
    totalCashflows,
    currentCashflows,
    redeemedCashflows,
  };
}



// MARK: calculateStats
/**
 * Calculate stats for a group of folios
 * 
 * @param {*} folios 
 * @param {*} fundsList 
 * @returns 
 */
function calculateStats(folios, fundsList) {
  if (fundsList.length < 1) return {};
  // const unitsCas = folios.reduce((acc, item) => acc += item.closingBalance, 0)
  // const costValueCas = folios.reduce((acc, item) => acc += item.costValue, 0)
  // const marketValueCas = folios.reduce((acc, item) => acc += item.marketValue, 0)
  // const units = unitsCas
  // const costValue = costValueCas
  // const invested = costValue

  // TODO
  // 1Y, 3Y, 5Y returns
  // TODO: average NAV

  // #region old-calc
  // const sipList = [];
  // let sipAmount = 0;
  // let marketValue = 0;
  // let marketValuePrev = 0;
  // let cashflows = [];
  // folios.forEach(folio => {
  //   const fundInfo = fundsList.find(f => f.isin === folio.isin);
  //   const latestNav = Object.values(fundInfo.nav.navs)[0] || 0;
  //   const latestNavDate = Object.keys(fundInfo.nav.navs)[0];
  //   const prevNav = Object.values(fundInfo.nav.navs)[1] || 0;
  //   // const folioMarketValue = folio.closingBalance * latestNav;
  //   const folioMarketValue = folio.stats.currentUnits * latestNav;
  //   const folioMarketValueDate = latestNavDate;
  //   marketValue += folioMarketValue;
  //   // marketValuePrev += folio.closingBalance * (prevNavEntry?.[1] || 0);
  //   marketValuePrev += folio.stats.currentUnits * prevNav;
  //   sipAmount += folio.sips?.total || 0;
  //   sipList.push(...folio.sips?.list || []);

  //   cashflows.push(...folio.cashflows);
  //   // units += folio.closingBalance;
  //   units += folio.stats.currentUnits;
  //   // costValue += folio.costValue;
  //   costValue += folio.stats.currentCost;
  //   invested += folio.stats.currentInvested;

  //   folio.transactions.forEach(txn => {
  //     if (!txn.date || txn.amount === 0) return;
      
  //     let cashflowAmount = txn.amount;
      
  //     if (txn.type === 'PURCHASE' || txn.type === 'SIP') {
  //       cashflowAmount = -Math.abs(cashflowAmount);
  //     } else if (txn.type === 'REDEMPTION' || txn.type === 'DIVIDEND') {
  //       cashflowAmount = Math.abs(cashflowAmount);
  //     } else if (txn.type === 'REVERSAL') {
  //       cashflowAmount = Math.abs(cashflowAmount);
  //     } else {
  //       // TODO: calculate cashflows
  //       // cashflowAmount = txn.units > 0 ? -Math.abs(cashflowAmount) : Math.abs(cashflowAmount);
  //       // cashflowAmount = 0
  //       cashflowAmount = -cashflowAmount;
  //     }
      
  //     cashflows.push({ date: txn.date, amount: cashflowAmount });
      
  //     // // For current XIRR, only include if folio is currently held
  //     // if (isCurrentlyHeld) {
  //     //   folioCurrentCashflows.push({ date: txn.date, amount: cashflowAmount });
  //     // }
  //   });
  //   // if (folioMarketValue > 0 && folio.casNavDate) {
  //   //   cashflows.push({ date: folio.casNavDate, amount: folioMarketValue });
  //   //   folioCurrentCashflows.push({ date: folio.casNavDate, amount: folioMarketValue });
  //   // }
  //   cashflows.push({ date: folioMarketValueDate, amount: folioMarketValue });
  //   // folioCurrentCashflows.push({ date: folioMarketValueDate, amount: folioMarketValue });
  // });
  // #endregion old-calc



  const sips = [];
  let totalCashflows = [];
  let redeemedCashflows = [];
  let currentCashflows = [];
  // let marketValue = 0;
  // let marketValuePrev = 0;


  // add up stats for all folios
  const totalStats = {};
  folios.forEach(folio => {
    const fundData = fundsList.find(f => f.isin === folio.isin);

    const prevDay = Object.keys(fundData.nav.navs).sort((a, b) => new Date(b) - new Date(a))[1];
    const prevDayNav = fundData.nav.navs[prevDay];
    const prevDayValue = folio.stats.currentUnits * prevDayNav;

    // const latestNav = Object.values(fundData.nav.navs)[0] || 0;
    // const latestNavDate = Object.keys(fundData.nav.navs)[0];
    // const prevDayNav = Object.values(fundData.nav.navs)[1] || 0;
    // // const folioMarketValue = folio.closingBalance * latestNav;
    // const folioMarketValue = folio.stats.currentUnits * latestNav;
    // const folioMarketValueDate = latestNavDate;
    // marketValue += folioMarketValue;
    // // marketValuePrev += folio.closingBalance * (prevNavEntry?.[1] || 0);
    // marketValuePrev += folio.stats.currentUnits * prevDayNav;

    // sips.push(...(folio.stats.sips || []));
    if (folio.stats.sips) {
      folio.stats.sips.forEach(sip => {
        sips.push({ ...sip });
      });
    }


    totalCashflows.push(...folio.cashflows);
    redeemedCashflows.push(...folio.redeemedCashflows);
    currentCashflows.push(...folio.currentCashflows);

    totalStats.totalCost = roundOff((totalStats.totalCost || 0) + folio.stats.totalCost);
    totalStats.totalInvested = roundOff((totalStats.totalInvested || 0) + folio.stats.totalInvested);
    totalStats.totalUnits = roundOff((totalStats.totalUnits || 0) + folio.stats.totalUnits);
    totalStats.totalSTT = roundOff((totalStats.totalSTT || 0) + folio.stats.totalSTT);
    totalStats.totalStampDuty = roundOff((totalStats.totalStampDuty || 0) + folio.stats.totalStampDuty);
    totalStats.totalValue = roundOff((totalStats.totalValue || 0) + folio.stats.totalValue);
    totalStats.totalReturns = roundOff((totalStats.totalReturns || 0) + folio.stats.totalReturns);
    // totalStats.totalReturnsPerc = totalStats.totalInvested ? roundOff((totalStats.totalReturns / totalStats.totalInvested) * 100) : 0;

    totalStats.redeemedCost = roundOff((totalStats.redeemedCost || 0) + folio.stats.redeemedCost);
    totalStats.redeemedInvestment = roundOff((totalStats.redeemedInvestment || 0) + folio.stats.redeemedInvestment);
    totalStats.redeemedUnits = roundOff((totalStats.redeemedUnits || 0) + folio.stats.redeemedUnits);
    totalStats.redeemedValue = roundOff((totalStats.redeemedValue || 0) + folio.stats.redeemedValue);
    totalStats.redeemedReturns = roundOff((totalStats.redeemedReturns || 0) + folio.stats.redeemedReturns);
    // totalStats.redeemedReturnsPerc = totalStats.redeemedInvestment ? roundOff((totalStats.redeemedReturns / totalStats.redeemedInvestment) * 100) : 0;

    totalStats.currentCost = roundOff((totalStats.currentCost || 0) + folio.stats.currentCost);
    totalStats.currentInvested = roundOff((totalStats.currentInvested || 0) + folio.stats.currentInvested);
    totalStats.currentStampDuty = roundOff((totalStats.currentStampDuty || 0) + folio.stats.currentStampDuty);
    totalStats.currentUnits = roundOff((totalStats.currentUnits || 0) + folio.stats.currentUnits);
    totalStats.currentValue = roundOff((totalStats.currentValue || 0) + folio.stats.currentValue);
    totalStats.currentReturns = roundOff((totalStats.currentReturns || 0) + folio.stats.currentReturns);
    // totalStats.currentReturnsPerc = totalStats.currentInvested ? roundOff((totalStats.currentReturns / totalStats.currentInvested) * 100) : 0;

    totalStats.prevDayValue = roundOff((totalStats.prevDayValue || 0) + prevDayValue);

    totalStats.sipAmount = roundOff((totalStats.sipAmount || 0) + (folio.stats.sipAmount || 0));
    totalStats.sipCount = roundOff((totalStats.sipCount || 0) + (folio.stats.sipCount || 0));
  });

  totalStats.totalReturnsPerc = totalStats.totalInvested > LOW_VALUE ? roundOff((totalStats.totalReturns / totalStats.totalInvested) * 100) : 0;
  totalStats.redeemedReturnsPerc = totalStats.redeemedInvestment > LOW_VALUE ? roundOff((totalStats.redeemedReturns / totalStats.redeemedInvestment) * 100) : 0;
  totalStats.currentReturnsPerc = totalStats.currentInvested > LOW_VALUE ? roundOff((totalStats.currentReturns / totalStats.currentInvested) * 100) : 0;

  const totalXirrValue = calculateXirr(totalCashflows);
  totalStats.totalXirr = totalXirrValue !== null ? roundOff(totalXirrValue * 100) : null;

  const redeemedXirrValue = calculateXirr(redeemedCashflows);
  totalStats.redeemedXirr = redeemedXirrValue !== null ? roundOff(redeemedXirrValue * 100) : null;

  const currentXirrValue = calculateXirr(currentCashflows);
  totalStats.currentXirr = currentXirrValue !== null ? roundOff(currentXirrValue * 100) : null;

  const dailyChange = totalStats.prevDayValue ? totalStats.currentValue - totalStats.prevDayValue : 0;
  const dailyChangePercentage = totalStats.prevDayValue ? (dailyChange / totalStats.prevDayValue) * 100 : 0;


  // Group transactions by type for detail view
  // const transactions = folios.reduce((acc, item) => [...acc, ...item.transactions], []);
  // const transactionsByType = Object.entries(Object.groupBy(transactions, ({ type }) => type)).map(([type, txns]) => {
  //   return { type, total: txns.reduce((acc, item) => acc += item.amount, 0), transactions: txns };
  // });

  // let totalCost = roundOff(folios.reduce((acc, f) => (acc += f.stats.totalCost), 0));
  // let totalInvested = roundOff(folios.reduce((acc, f) => (acc += f.stats.totalInvested), 0));
  // let totalUnits = roundOff(folios.reduce((acc, f) => (acc += f.stats.totalUnits), 0), 3);
  // let totalSTT = roundOff(folios.reduce((acc, f) => (acc += f.stats.totalSTT), 0));
  // let totalStampDuty = roundOff(folios.reduce((acc, f) => (acc += f.stats.totalStampDuty), 0));
  // let totalValue = roundOff(folios.reduce((acc, f) => (acc += f.stats.totalValue), 0));
  // let totalReturns = roundOff(folios.reduce((acc, f) => (acc += f.stats.totalReturns), 0));
  // let totalReturnsPerc = totalInvested ? roundOff((totalReturns / totalInvested) * 100) : 0;

  // let redeemedCost = roundOff(folios.reduce((acc, f) => (acc += f.stats.redeemedCost), 0));
  // let redeemedInvestment = roundOff(folios.reduce((acc, f) => (acc += f.stats.redeemedInvestment), 0));
  // let redeemedUnits = roundOff(folios.reduce((acc, f) => (acc += f.stats.redeemedUnits), 0), 3);
  // let redeemedValue = roundOff(folios.reduce((acc, f) => (acc += f.stats.redeemedValue), 0));
  // let redeemedReturns = roundOff(folios.reduce((acc, f) => (acc += f.stats.redeemedReturns), 0));
  // let redeemedReturnsPerc = redeemedInvestment ? roundOff((redeemedReturns / redeemedInvestment) * 100) : 0;

  // let currentCost = roundOff(folios.reduce((acc, f) => (acc += f.stats.currentCost), 0));
  // let currentInvested = roundOff(folios.reduce((acc, f) => (acc += f.stats.currentInvested), 0));
  // let currentUnits = roundOff(folios.reduce((acc, f) => (acc += f.stats.currentUnits), 0), 3);
  // let currentValue = roundOff(folios.reduce((acc, f) => (acc += f.stats.currentValue), 0));
  // let currentReturns = roundOff(folios.reduce((acc, f) => (acc += f.stats.currentReturns), 0));
  // let currentReturnsPerc = currentInvested ? roundOff((currentReturns / currentInvested) * 100) : 0;


  const stats = {
    amcsCount: [...new Set(folios.map(folio => folio.amc))].length,
    fundsCount: [...new Set(folios.map(folio => folio.isin))].length,
    foliosCount: folios.length,
    dailyChange,
    dailyChangePercentage,

    ...totalStats,
    xirr: totalStats.totalXirr,

    sips,
    // totalCashflows,
    // redeemedCashflows,
    // currentCashflows,

    // holdings: folios.reduce((acc, folio) => [...acc, ...folio.holdings], []),

    // unitsCas,
    // marketValueCas,
    // costValueCas,
    // units, // currentUnits
    // marketValue, // currentValue
    // // marketValueDate,
    // marketValuePrev,
    // invested, // currentInvested
    // costValue, // currentCost
    // pnl, // unrealisedReturns
    // pnlPercentage, // unrealisedReturnsPerc
    // // xirr: xirrPercentage,
    // transactionsByType,
  };
  return stats;
}


function compilePortfolio({ folios, funds, pans, filters, fundsMaster }) {
  if (funds.length < 1) return {};

  const allTransactions = folios.reduce((acc, folio) => [...acc, ...folio.transactions], [])
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  const startDate = allTransactions[0].date;
  const endDate = allTransactions[allTransactions.length - 1].date;


  // INVESTMENTS OVER TIME
  const monthlyStats = {};
  for (let date = new Date(startDate); date <= new Date(endDate); date.setMonth(date.getMonth() + 1)) {
    monthlyStats[dateToStr(date).substring(0, 7)] = {};
  }
  // console.log('monthlyStats', monthlyStats);
  const yearlyStats = {};
  for (let date = new Date(startDate); date <= new Date(endDate); date.setFullYear(date.getFullYear() + 1)) {
    yearlyStats[dateToStr(date).substring(0, 4)] = {};
  }
  // console.log('yearlyStats', yearlyStats);

  allTransactions.forEach(txn => {
    const monthStr = txn.date.substring(0, 7);
    const yearStr = txn.date.substring(0, 4);
    monthlyStats[monthStr] = monthlyStats[monthStr] || {};
    yearlyStats[yearStr] = yearlyStats[yearStr] || {};

    if (['PURCHASE', 'SWITCH_IN'].includes(txn.type)) {
      monthlyStats[monthStr].purchase = (monthlyStats[monthStr].purchase || 0) + txn.amount;
      yearlyStats[yearStr].purchase = (yearlyStats[yearStr].purchase || 0) + txn.amount;
    }
    if (txn.type === 'SIP') {
      monthlyStats[monthStr].sip = (monthlyStats[monthStr].sip || 0) + txn.amount;
      yearlyStats[yearStr].sip = (yearlyStats[yearStr].sip || 0) + txn.amount;
    }
    if (['REDEMPTION', 'SWITCH_OUT'].includes(txn.type)) {
      // monthlyStats[monthStr].purchase = (monthlyStats[monthStr].purchase || 0) - Math.abs(txn.amount);
      // yearlyStats[yearStr].purchase = (yearlyStats[yearStr].purchase || 0) - Math.abs(txn.amount);
      monthlyStats[monthStr].redemption = (monthlyStats[monthStr].redemption || 0) + Math.abs(txn.amount);
      yearlyStats[yearStr].redemption = (yearlyStats[yearStr].redemption || 0) + Math.abs(txn.amount);
    }
  });
  // console.log({monthlyStats, yearlyStats});



  // TOTAL
  const overallStats = {
    ...calculateStats(folios, funds),
  };
  // console.log('overallStats', overallStats);

  // PAN WISE
  let panStats = [];
  const byPan = Object.groupBy(folios, ({ pan }) => pan);
  Object.entries(byPan).forEach(([pan, panFolios]) => {
    const panLevelStats = calculateStats(panFolios, funds);
    const panItem = {
      panName: pans[pan].name,
      panNumber: pan,
      stats: {
        ...panLevelStats,
        currentInvestedShare: overallStats.currentCost ? (panLevelStats.currentCost / overallStats.currentCost) * 100 : 0,
        currentValueShare: overallStats.currentValue ? (panLevelStats.currentValue / overallStats.currentValue) * 100 : 0,
        currentReturnsShare: overallStats.currentReturns ? (panLevelStats.currentReturns / overallStats.currentReturns) * 100 : 0,
      },
      folios: panFolios,
    };
    panStats.push(panItem);
  });
  panStats.sort((a, b) => b.stats.currentValue - a.stats.currentValue);

  // FUND WISE
  const fundStats = [];
  const byFunds = Object.groupBy(folios, ({ isin }) => isin);
  Object.entries(byFunds).forEach(([isin, fundFolios]) => {
    const fundDetails = funds.find(f => f.isin === isin);
    const fundLevelStats = calculateStats(fundFolios, funds);
    const fundItem = {
      ...fundDetails,
      // nav: {
      //   ...fundDetails.nav,
      //   // navs: null,
      // },
      stats: {
        ...fundLevelStats,
        // investedValueShare: fundLevelStats.costValue / overallStats.costValue * 100,
        currentInvestedShare: overallStats.currentCost ? (fundLevelStats.currentCost / overallStats.currentCost) * 100 : 0,
        currentValueShare: overallStats.currentValue ? (fundLevelStats.currentValue / overallStats.currentValue) * 100 : 0,
        // pnlShare: overallStats.pnl ? (fundLevelStats.pnl / overallStats.pnl) * 100 : 0,
        currentReturnsShare: overallStats.currentReturns ? (fundLevelStats.currentReturns / overallStats.currentReturns) * 100 : 0,
      },
      folios: fundFolios,
      pans: [],
    };
    fundStats.push(fundItem);

    Object.entries(Object.groupBy(fundFolios, ({ pan }) => pan)).forEach(([panNumber, panFolios]) => {
      const panLevelStats = calculateStats(panFolios, funds);
      const panItem = {
        panName: pans[panNumber].name,
        panNumber,
        isin: fundDetails.isin,
        schemeName: fundDetails.schemeName,
        stats: {
          ...panLevelStats,
        },
        folios: panFolios,
        // folios: [],
      };
      fundItem.pans.push(panItem);

      // panFolios.forEach(folio => {
      //   const folioLevelStats = calculateStats([folio], funds);
      //   const folioItem = {
      //     ...folio,
      //     stats: {
      //       ...folioLevelStats,
      //     },
      //   };
      //   panItem.folios.push(folioItem);
      // });
    });
  });
  // console.log('fundStats', fundStats);
  // console.log('sample', fundStats[0]?.stats);



  // CATEGORY WISE
  let categoryStats = [];
  const byCategory = Object.groupBy(folios, (fol) => {
    const fundDetails = funds.find(f => f.isin === fol.isin);
    return fundDetails ? fundDetails.category : 'Uncategorized';
  });
  Object.entries(byCategory).forEach(([category, categoryFolios]) => {
    // console.log(category, categoryFolios)
    const categoryLevelStats = calculateStats(categoryFolios, funds);
    // categoryFolios.forEach(folio => {
    //   folio.stats.allocationPercentageByCategory = folio.stats.marketValue / categoryStats.marketValue * 100
    // })
    const categoryFundIsins = [...new Set(categoryFolios.map(folio => folio.isin))];
    categoryStats.push({
      name: category,
      category,
      // fundSchemes: [...new Set(categoryFolios.map(folio => folio.schemeName))],
      funds: categoryFundIsins.map(isin => {
        const fund = fundStats.find(f => f.isin === isin);
        // return { isin, schemeName: fund ? fund.schemeName : 'Unknown' };
        return fund;
      }).sort((a, b) => b.stats.currentValue - a.stats.currentValue),
      fundSchemes: categoryFundIsins.map(isin => {
        const fund = funds.find(f => f.isin === isin);
        return { isin, schemeName: fund ? fund.schemeName : 'Unknown' };
      }),
      stats: {
        ...categoryLevelStats,
        fundsCount: [...new Set(categoryFolios.map(folio => folio.isin))].length,

        // investedValueShare: categoryLevelStats.costValue / overallStats.costValue * 100,
        currentInvestedShare: overallStats.currentCost ? (categoryLevelStats.currentCost / overallStats.currentCost) * 100 : 0,
        currentValueShare: overallStats.currentValue ? (categoryLevelStats.currentValue / overallStats.currentValue) * 100 : 0,
        // pnlShare: overallStats.pnl ? (categoryLevelStats.pnl / overallStats.pnl) * 100 : 0,
        currentReturnsShare: overallStats.currentReturns ? (categoryLevelStats.currentReturns / overallStats.currentReturns) * 100 : 0,

        // peers: calcTest({ folios: categoryFolios, funds, fundsMaster, category }),
      },
      folios: categoryFolios,
      // funds: categoryFunds,
      // funds,
    });
  });
  categoryStats.sort((a, b) => b.stats.currentValue - a.stats.currentValue);
  // console.log('categoryStats', categoryStats);

  // TODO: stats by AMC ?


  return {
    overallStats,
    panStats,
    categoryStats,
    fundStats,

    monthlyStats,
    yearlyStats,
  };
}




function calculatePerformanceGraph(folios, funds) {
  if (folios.length < 1) return [];
  let allTransactions = [];
  folios.forEach(fol => {
    fol.transactions.forEach(txn => {
      allTransactions.push({
        folioNumber: fol.folioNumber,
        isin: fol.isin,
        ...txn,
      });
    });
  });
  allTransactions.sort((a, b) => new Date(a.date) - new Date(b.date));


  const startDate = allTransactions[0].date;
  const endDate = dateToStr(new Date());

  const currentHoldingsByFund = {};
  const currentHoldingUnitsByFund = {};
  const currentHoldingNavByFund = {};

  const allDatesList = [];
  const cashflows = [];
  let currentInvested = 0;
  let currentRealisedGains = 0;

  let idx = 0;
  // const startMs = new Date(startDate).getTime();
  // const endMs = new Date(endDate).getTime();
  // const oneDayMs = 1000 * 60 * 60 * 24;
  for (let date = new Date(startDate); date <= new Date(endDate); date.setDate(date.getDate() + 1)) {
    // for (let ms = startMs; ms <= endMs; ms += oneDayMs) {
    //   const date = new Date(ms);
    const dateStr = dateToStr(date);

    let dailyInvested = 0;
    let dailyRealisedGain = 0;

    // for each day, calculate invested amount and market value up to that day
    while (idx < allTransactions.length && new Date(allTransactions[idx].date) <= date) {
      const txn = allTransactions[idx];
      const isin = txn.isin;

      if (!currentHoldingsByFund[isin]) {
        // if (txnType(txn.type) === 'buy') {
        if (['PURCHASE', 'SIP', 'SWITCH_IN'].includes(txn.type)) {
          // first txn for a new scheme must be a buy, ignore else (sell)
          currentHoldingsByFund[isin] = [{
            nav: txn.nav,
            units: txn.units,
            date: txn.date,
          }];
          // currentInvested += txn.amount; // txn.nav * txn.units;
          dailyInvested += txn.amount; // txn.nav * txn.units;
        } else if (['REDEMPTION', 'DIVIDEND', 'SWITCH_OUT'].includes(txn.type)) {
          // 
        }
      } else {
        if (['PURCHASE', 'SIP', 'SWITCH_IN'].includes(txn.type)) {
          currentHoldingsByFund[isin].push({
            date: txn.date,
            units: txn.units,
            nav: txn.nav,
          });
          // currentInvested += txn.amount;
          dailyInvested += txn.amount; // txn.nav * txn.units
        } else if (['REDEMPTION', 'DIVIDEND', 'SWITCH_OUT'].includes(txn.type)) {
          // deduct the purchase amount of the sold units from current invested
          // and reduce the units balance from current holdings using FIFO method
          let unitsToSell = -txn.units;
          let saleValue = -txn.amount;
          let purchaseCost = 0; // cost of units being sold
          while (unitsToSell > 0 && currentHoldingsByFund[isin].find(l => l.units > 0)) {
            const lot = currentHoldingsByFund[isin].find(l => l.units > 0); // oldest holding/lot with non-zero units balance
            if (lot.units <= unitsToSell) {
              // if oldest lot has fewer or equal units than we need to sell, sell the entire lot and move on to the next lot to sell rest of the units
              purchaseCost += lot.units * lot.nav;
              unitsToSell -= lot.units;
              const purchaseCostOfSoldUnits = lot.units * lot.nav;
              // currentInvested -= purchaseCostOfSoldUnits;
              dailyInvested -= purchaseCostOfSoldUnits;
              lot.units = 0;
            } else {
              // if oldest lot has more units than we need to sell, sell only the required units and reduce the lot units balance
              purchaseCost += unitsToSell * lot.nav;
              const purchaseCostOfSoldUnits = unitsToSell * lot.nav;
              // currentInvested -= purchaseCostOfSoldUnits;
              dailyInvested -= purchaseCostOfSoldUnits;
              lot.units -= unitsToSell;
              unitsToSell = 0;
            }
          }
          // totalRealizedGain += (saleValue - purchaseCost);
          dailyRealisedGain += (saleValue - purchaseCost);
        }
      }


      // #region XIRR
      let cashflowAmount = txn.amount;
      if (['PURCHASE', 'SIP', 'SWITCH_IN'].includes(txn.type)) {
        cashflowAmount = -Math.abs(cashflowAmount);
      } else if (['REDEMPTION', 'DIVIDEND', 'SWITCH_OUT'].includes(txn.type)) {
        cashflowAmount = Math.abs(cashflowAmount);
      } else {
        // cashflowAmount = -cashflowAmount
      }
      cashflows.push({ date: txn.date, amount: cashflowAmount });
      // console.log('push', dateStr, { date: txn.date, amount: cashflowAmount }, cashflows)
      // #endregion XIRR

      idx++;
    } // while(txn < date)

    currentInvested += dailyInvested;
    // if (formatNumber(currentInvestedTest) !== formatNumber(currentInvested)) console.log(dateStr, currentInvested, currentInvestedTest)

    currentRealisedGains += dailyRealisedGain;


    let currentMarketValue = 0;
    Object.keys(currentHoldingsByFund).forEach(isin => {
      currentHoldingUnitsByFund[isin] = currentHoldingsByFund[isin].reduce((acc, lot) => acc + lot.units, 0);
      const fund = funds.find(f => f.isin === isin);
      const nav = fund?.nav.navs?.[dateStr];
      if (nav) { // else it will have previous day's NAV
        currentHoldingNavByFund[isin] = nav;
      }
      currentMarketValue += currentHoldingNavByFund[isin] * currentHoldingUnitsByFund[isin];
    });

    let xirrValue = 0;
    let xirrPercentage = 0;
    // if (dateStr.endsWith('-01') || dateStr.endsWith('-15') || dateStr === endDate) {
    if (true || (dateStr.split('-')[2] % 10) === 0 || dateStr === endDate) {
      xirrValue = calculateXirr([...cashflows, { date: dateStr, amount: currentMarketValue }]);
      xirrPercentage = xirrValue !== null ? xirrValue * 100 : null;
    }

    allDatesList.push({
      date: dateStr,
      invested: currentInvested,
      marketValue: currentMarketValue,
      pnl: currentMarketValue - currentInvested,
      pnlPercentage: (currentMarketValue - currentInvested) / currentInvested * 100,
      realisedGains: currentRealisedGains,
      xirr: xirrPercentage,
      // xirrValue,
      // cashflows,
    });
  } // for (date)

  // console.log('allDatesList:', allDatesList)

  return allDatesList;
}





async function calculatePeerStats({ baseFolios, peerFund, index }) {
  const peerFundNavData = peerFund ? await getFundNavs(peerFund) : await getIndexNavs(index);

  const peerFundData = {
    ...peerFund,
    nav: peerFundNavData,
  };
  const oldestNavDate = Object.keys(peerFundNavData.navs).sort((a, b) => new Date(a) - new Date(b))[0];

  const allTxns = baseFolios.reduce((acc, folio) => [...acc, ...folio.transactions], []);
  const hasAllNavs = allTxns.every(txn => peerFundData.nav.navs[txn.date] !== undefined);
  if (!hasAllNavs) {
    // console.warn(`Missing NAVs for some transaction dates for ${fund.schemeName} (${fund.schemeCode}); ignoring fund`, oldestDate, sortedNavs[0].date);
    return {
      oldestNavDate,
    };
  }


  // // testFolio = folios.filter((f, i) => f.schemeName.match(/Axis mid/i))[2];
  // let testFolio = folios.filter((f) => f.schemeName.match(/franklin/i))[0];
  // console.log(testFolio);
  // // let fundData = funds.find(fund => fund.isin === testFolio.isin);
  // let fundData = funds.find(fund => fund.schemeName.match(/nippon/i));
  // console.log({testFolio, fundData});
  // const testHoldings = computeHoldings({ folio: testFolio, fundData, sameFund: false });
  // console.warn(testFolio.schemeName, fundData.schemeName);
  // console.warn(testFolio.stats, testHoldings.stats);
  // testHoldings.holdings.forEach((h, i) => {
  //   // const diff = roundOff(testFolio.holdings[i]?.currentInvested - h.currentInvested, 0);
  //   // if (diff !== 0) console.warn(testFolio.schemeName, testFolio.holdings[i], h);
  // });

  // baseFolio = folios.filter((f, i) => f.schemeName.match(/Axis mid/i))[2];
  // let baseFolio = folios.filter((f) => f.schemeName.match(/franklin/i))[0];
  // let peerFundData = funds.find(fund => fund.isin === testFolio.isin);
  // let fundData = funds.find(fund => fund.schemeName.match(/nippon/i));

  const peerFundStats = {
    // ...peerFundData,
    oldestNavDate,
    latestNav: peerFundData.nav.latestNav,
    latestNavDate: peerFundData.nav.latestNavDate,
  };
  const totalCashflows = [];
  baseFolios.forEach((baseFolio) => {
    // console.warn(peerFundData.schemeName, `(${baseFolio.schemeName})`);
    const sameFund = peerFundData.schemeName === baseFolio.schemeName;
    const peerFolioStats = sameFund ? baseFolio : compileFolioStats({ folio: baseFolio, fundData: peerFundData, sameFund });
    // console.warn(baseFolio, peerFolioStats);
    // peerFundStats.holdings.forEach((h, i) => {
    //   const diff = roundOff(baseFolio.holdings[i]?.currentInvested - h.currentInvested, 0);
    //   if (diff !== 0) console.warn(baseFolio.schemeName, baseFolio.holdings[i], h);
    // });

    peerFundStats.currentUnits = (peerFundStats.currentUnits || 0) + peerFolioStats.stats.currentUnits;
    peerFundStats.redeemedValue = (peerFundStats.redeemedValue || 0) + peerFolioStats.stats.redeemedValue;
    peerFundStats.currentValue = (peerFundStats.currentValue || 0) + peerFolioStats.stats.currentValue;
    peerFundStats.totalValue = (peerFundStats.totalValue || 0) + peerFolioStats.stats.totalValue;

    peerFundStats.currentReturns = (peerFundStats.currentReturns || 0) + peerFolioStats.stats.currentReturns;
    peerFundStats.redeemedReturns = (peerFundStats.redeemedReturns || 0) + peerFolioStats.stats.redeemedReturns;
    peerFundStats.totalReturns = (peerFundStats.totalReturns || 0) + peerFolioStats.stats.totalReturns;

    // peerFundStats.totalCashflows = [...(peerFundStats.totalCashflows || []), ...(peerFol.totalCashflows || [])];
    totalCashflows.push(...(peerFolioStats.totalCashflows || []));
  });

  peerFundStats.xirr = calculateXirr(totalCashflows) * 100;
  peerFundStats.cashflowsCount = totalCashflows.length;

  // return peerFundStats;
  return {
    nav: peerFundData.nav,
    stats: peerFundStats,
  };
}

async function peerComparison(options) {
  const { folios: allFolios, fundsMaster, exitPeerOnFundExit = false } = options;

  let category;
  let folios;
  // let transactions = folios.reduce((acc, item) => [...acc, ...item.transactions], []);

  if (options.fund) {
    category = options.category ?? options.fund.category;
    folios = allFolios.filter(f => f.isin === options.fund.isin);
  } else if (options.category) {
    category = options.category.category;
    folios = allFolios.filter(f => f.category === category);
  }
  console.log(category, allFolios, folios);


  const categoryFunds = fundsMaster.funds.filter(f => {
    if (f.category !== category) return false;
    // if (!f.schemeName.match(/direct/i)) return false;
    if (f.schemeName.match(/idcw|dividend|Income Distribution CUM Capital Withdrawal/i)) return false;
    // if (!f.schemeName.match(/axis/i)) return false;
    return true;
  });
  console.log('category:', category);
  // console.log('categoryFunds:', categoryFunds.map(f => f.schemeName));

  // ELSS only 1 direct fund from 2012

  const peersData = await Promise.all(categoryFunds.map(async (peerFund) => {
    // const returnStats = calculatePeerReturns(fund, folios, transactions, exitPeerOnFundExit);
    const returnStats = await calculatePeerStats({ baseFolios: folios, peerFund });
    return {
      ...peerFund,
      // fund: peerFund,
      ...returnStats,
    };
  }));

  console.log(peersData);
  const peers = peersData.filter(p => p?.stats?.totalReturns)
    .sort((a, b) => b?.stats.totalReturns - a?.stats.totalReturns)
    .map((peer, i) => {
      peer.stats.returnsDiff = options.fund
        ? roundOff(peer.stats.totalReturns - options.fund.stats.totalReturns)
        : roundOff(peer.stats.totalReturns - options.category.stats.totalReturns);
      peer.rank = i + 1;
      return peer;
    });
  // console.table(peers);

  return peers;
}






export {
  calculateXirr,
  compileFolioStats,
  calculateStats,
  compilePortfolio,
  peerComparison,
  calculatePeerStats,

  calculatePerformanceGraph,
};
