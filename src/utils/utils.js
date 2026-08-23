/* eslint-disable no-self-assign */
import { CATEGORY_COLORS_FIXED, CATEGORY_COLORS_RANDOM } from './constants.js';
import db from './db.js';

function formatNumber(value, dec = 2) {
  // return 'xxx'; // mask
  if (value === undefined || value === null) return '-';
  // return value.toFixed(dec);
  return value.toLocaleString('en-IN', { maximumFractionDigits: dec });
}

function formatCurrency(value, dec = 0) {
  if (value === undefined || value === null) return '₹0';
  // return '₹ XXX'; // mask
  // return '₹' + value.toLocaleString('en-IN', { maximumFractionDigits: dec });
  return value.toLocaleString('en-IN', { maximumFractionDigits: dec });
}

function formatPercentage(value, dec = 2) {
  if (value === undefined || value === null) return '-';
  // return 'XX.X %'; // mask
  return value.toFixed(dec) + '%';
}

function formatName(value) {
  // return 'Name'; // mask
  return value.split(' ')[0].substring(0, 3) + '∙∙∙';
}
function formatPAN(value) {
  // return 'PAN***'; // mask
  return value.substring(0, 3) + '∙∙∙';
}
function formatFundName(value) {
  // return value;
  return value
    .replaceAll(/ - /ig, ' ')
    .replaceAll(/direct( plan)?/ig, 'D')
    .replaceAll(/growth( option| plan)?/ig, 'G')
    .replaceAll(/\(.*?\)/ig, '');
  // .replaceAll(/ fund/ig, '')
}
function formatCategoryName(value) {
  // return value;
  return value.replaceAll(/ fund/ig, '');
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function dateToStr(date) {
  if (!date) return null;
  // return date.toISOString().slice(0, 10);
  // const dateStr = (typeof date === 'string') ? date : date.toISOString();
  // return dateStr.split('T')[0];
  if (typeof date === 'string') return date;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function financialYear(date) {
  date = new Date(date);
  const year = date.getFullYear();
  const month = date.getMonth() + 1; // getMonth() returns 0-11
  if (month >= 4) {
    return [year, year + 1];
  } else {
    return [year - 1, year];
  }
}

function formatFinancialYear(date) {
  date = new Date(date);
  const year = date.getFullYear();
  const month = date.getMonth() + 1; // getMonth() returns 0-11

  const startYear = month >= 4 ? year : year - 1;
  const endYear = startYear + 1;
  return `FY ${startYear}-${endYear.toString().slice(-2)}`;
}

function roundOff(num, decimals = 2) {
  // return +val.toFixed(dec);
  const factor = Math.pow(10, decimals);
  return Math.round(num * factor) / factor + 0; // add 0 to get rid of -0 (https://stackoverflow.com/questions/7223359/are-0-and-0-the-same)
}


function getCategory(fund) {
  // TODO: assign more granular categories based on scheme name and other details, instead of relying on broad categories from master data
  // TODO: verify categories
  // thematic/sectoral

  let category = fund.category;
  // let category = fund.categoryFull;

  switch (true) {
    // case (!!fund.categoryFull.match(/overseas/i)): {
    case ((/overseas/i).test(fund.categoryFull)): {
      category = 'International';
      break;
    }


    case ((/large\s*cap/i).test(fund.categoryFull)): {
      // category = 'Large Cap';
      break;
    }
    case ((/large.+mid.*cap/i).test(fund.categoryFull)): {
      // category = 'Large and Mid Cap';
      break;
    }
    case ((/-\s+mid.*cap/i).test(fund.categoryFull)): {
      // category = 'Mid Cap';
      break;
    }
    case ((/small.*cap/i).test(fund.categoryFull)): {
      // category = 'Small Cap';
      break;
    }
    case ((/multi.*cap/i).test(fund.categoryFull)): {
      // category = 'Multi Cap';
      break;
    }


    case ((/index|other\s*scheme|fund\s*of\s*fund/i).test(fund.categoryFull)): {
      if ((/nifty.*multicap/i).test(fund.schemeName)) {
        category = 'Multi Cap Fund';
      } else if ((/nifty.*total.*market|bse.*500|momentum|flexicap/i).test(fund.schemeName)) {
        category = 'Flexi Cap Fund';
      } else if ((/nifty.*value/i).test(fund.schemeName)) {
        category = 'Value Fund';
      } else if ((/nifty\s*50\s|nifty\s*next\s*50\s|nifty\s*100\s|sensex/i).test(fund.schemeName)) {
        category = 'Large Cap Fund';
      } else if ((/nifty\s*200\s/i).test(fund.schemeName) || (/nifty\s*large.*mid/i).test(fund.schemeName)) {
        category = 'Large & Mid Cap Fund';
      } else if ((/nifty\s*midcap\s*150|nifty\s*midcap\s*100|nifty\s*midcap\s*50\s/i).test(fund.schemeName)) {
        category = 'Mid Cap Fund';
      } else if ((/nifty\s*smallcap\s*250\s|nifty\s*smallcap\s*100\s|nifty\s*smallcap\s*50\s/i).test(fund.schemeName)) {
        category = 'Small Cap Fund';
      } else if ((/nifty\s*500\s/i).test(fund.schemeName)) {
        category = 'Multi Cap  Fund';
      } else {
        // category = '- '+fund.category;
        category = fund.category;
      }
      break;
    }

    default: {
      // category = '- '+fund.category;
      category = fund.category;
    }
  }

  return category;
}


function fundNameToCategory(name) {
  let subCategory = 'Other';
  let assetClass;
  // let assetClass = 'Equity';
  switch (true) {
    case ((/elss|tax/i).test(name)): {
      subCategory = 'ELSS';
      break;
    } 
    case ((/nifty.*multicap/i).test(name)): {
      subCategory = 'Multi Cap Fund';
      break;
    } 
    case ((/nifty.*total.*market|bse.*500|momentum|flexicap/i).test(name)): {
      subCategory = 'Flexi Cap Fund';
      break;
    } 
    case ((/nifty.*value/i).test(name)): {
      subCategory = 'Value Fund';
      break;
    } 
    case ((/nifty\s*50\s|nifty\s*next\s*50\s|nifty\s*100\s|sensex/i).test(name)): {
      subCategory = 'Large Cap Fund';
      break;
    } 
    case ((/nifty\s*200\s/i).test(name) || (/nifty\s*large.*mid/i).test(name)) : {
      subCategory = 'Large & Mid Cap Fund';
      break;
    } 
    case ((/nifty\s*midcap\s*150|nifty\s*midcap\s*100|nifty\s*midcap\s*50\s/i).test(name)) : {
      subCategory = 'Mid Cap Fund';
      break;
    } 
    case ((/nifty\s*smallcap\s*250\s|nifty\s*smallcap\s*100\s|nifty\s*smallcap\s*50\s/i).test(name)) : {
      subCategory = 'Small Cap Fund';
      break;
    } 
    case ((/nifty\s*500\s/i).test(name)) : {
      subCategory = 'Multi Cap  Fund';
      break;
    }
  }
  return { assetClass, subCategory };
}
function getCustomCategory(fund) {
  const catFull = fund.categoryFull;
  const schemeName = fund.schemeName;

  let [assetClass, subCategory] = catFull.split(' - ');

  let style;

  const growth = !!schemeName.match(/growth/i);
  const dividend = !!schemeName.match(/idcw|dividend|Income Distribution CUM Capital Withdrawal/i); 

  const regular = !!schemeName.match(/regular/i); 
  const direct = !!schemeName.match(/direct/i);

  if (assetClass && subCategory) {
    switch (true) {
      case (/^Equity Scheme/i.test(catFull)): {
        assetClass = 'Equity';
        // TODO: sectoral / thematic
        subCategory = subCategory;
        break;
      }
      case (/^Debt Scheme/i.test(catFull)): {
        assetClass = 'Debt';
        subCategory = subCategory;
        break;
      }
      case (/^Hybrid Scheme/i.test(catFull)): {
        assetClass = 'Hybrid';
        subCategory = subCategory;
        break;
      }

      case (/Index Funds - Debt Funds/i.test(catFull)): {
        assetClass = 'Debt';
        subCategory = 'Index Funds';
        break;
      }
      case (/Index Funds - Equity Funds/i.test(catFull)): {
        assetClass = 'Equity';
        subCategory = 'Index Funds'; // TODO: derive from fund name
        break;
      }
      case (/Index Funds - Hybrid Fund/i.test(catFull)): {
        assetClass = 'Hybrid';
        subCategory = 'Index Funds';
        break;
      }

      case (/Fund of Funds Scheme \(Domestic\) - Fund of Funds Scheme \(Domestic\)/i.test(catFull)): {
        assetClass = 'Fund of Funds';
        subCategory = 'Domestic';
        break;
      }

      case (/Exchange Traded Funds \(ETFs\) - Debt ETF/i.test(catFull)): {
        assetClass = 'Debt';
        subCategory = 'ETF';
        break;
      }
      case (/Exchange Traded Funds \(ETFs\) - Equity ETF/i.test(catFull)): {
        assetClass = 'Equity';
        subCategory = 'ETF';
        break;
      }
      case (/Exchange Traded Funds \(ETFs\) - Hybrid ETF/i.test(catFull)): {
        assetClass = 'Hybrid';
        subCategory = 'ETF';
        break;
      }
      case (/Exchange Traded Funds \(ETFs\) - Other ETF/i.test(catFull)): {
        assetClass = 'Other';
        subCategory = 'ETF';
        break;
      }


      case (/Other Scheme - Index Funds/i.test(catFull)): {
        // assetClass = 'Other';
        // subCategory = 'Index Funds';
        const res = fundNameToCategory(schemeName);
        // assetClass = res.assetClass + ' Index';
        assetClass = 'Equity';
        subCategory = res.subCategory + ' - Index';
        break;
      }
      case (/Other Scheme - Other {2}ETFs/i.test(catFull)): {
        assetClass = 'Other';
        subCategory = 'Other ETFs';
        break;
      }
      case (/Other Scheme - FoF Domestic/i.test(catFull)): {
        assetClass = 'Other';
        subCategory = 'FoF Domestic';
        break;
      }
      case (/Other Scheme - FoF Overseas/i.test(catFull)): {
        assetClass = 'Other';
        subCategory = 'FoF Overseas';
        break;
      }
      case (/Other Scheme - Gold ETF/i.test(catFull)): {
        assetClass = 'Other';
        subCategory = 'Gold ETF';
        break;
      }

      default: {
        assetClass = assetClass;
        subCategory = subCategory;
      }
    }
  } else {
    // subCategory = '-';
  }

  const key = `${assetClass}${subCategory ? ` : ${subCategory}` : ''}${style ? ` : ${style}` : ''}`;
  // const key = `${assetClass} : ${subCategory} : ${style ?? ''}`;

  return {
    key,

    assetClass,
    subCategory,
    style,

    growth,
    dividend,
    regular,
    direct,
  };
}



function getCategoryColor(category, index) {
  return CATEGORY_COLORS_FIXED[category] ?? CATEGORY_COLORS_RANDOM[index % CATEGORY_COLORS_RANDOM.length];
}

async function loadFundsMaster() {
  const fundsMaster = await fetch('https://paganwinter.github.io/mf-data/data/funds-all.json').then(res => res.json());
  console.log('fundsMaster', fundsMaster);
  // console.log('fundsMaster', fundsMaster.funds.filter(f => {
  //   if (f.schemeName.match(/(IDCW|Income Distribution Cum Capital Withdrawal|Dividend)/i)) return false;
  //   if (f.schemeName.match(/(regular plan)/i)) return false;
  //   return true;
  // }));

  fundsMaster.funds.forEach(fund => {
    // fund.derivedCategory = getCategory(fund);
    fund.categoryOriginal = fund.category;
    fund.category = getCategory(fund);
    fund.growth = fund.schemeName.match(/(Growth)/i) ? true : false;
    fund.dividend = fund.schemeName.match(/idcw|dividend|Income Distribution CUM Capital Withdrawal/i) ? true : false;
  });
  return fundsMaster;
}





// function filterFunds() {
// }

export {
  roundOff,
  dateToStr,
  formatNumber,
  formatCurrency,
  formatPercentage,
  formatDate,
  formatName,
  formatPAN,
  formatFundName,
  formatCategoryName,
  formatFinancialYear,
  // financialYear,

  loadFundsMaster,

  getCategoryColor,
  getCategory,
  getCustomCategory,
};
