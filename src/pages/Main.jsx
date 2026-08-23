import React, { useState, useEffect, useMemo, useTransition, createContext, useContext } from 'react';

import db from '../utils/db.js';
import {
  formatName,
  formatPAN,
  // formatNumber,
  // formatDate,
  // formatCurrency,
  // formatPercentage,
  formatFundName,
  // cleanTransactions,
  // formatCategoryName,
  loadFundsMaster,
} from '../utils/utils.js';
import {
  getFundNavs,
  getIndexNavs,
} from '../utils/nav.js';
import {
  compileFolioStats,
  compilePortfolio,
  // calculateStats,
  // calculatePerformanceGraph,
  // peerComparison,
  // calculatePeerStats,
} from '../utils/stats.js';

import {
  FILTERS_STORAGE_KEY,
  FILTERS_DEFAULT,
  BENCHMARKS,
} from '../utils/constants.js';

import { DebugObj } from '../components/DebugObj.jsx';
import { Icon } from '../components/Icon.jsx';
import { AllocationChart } from '../components/AllocationChart.jsx';
import { InvestmentsChart } from '../components/InvestmentsChart.jsx';
import { Expandable } from '../components/Expandable.jsx';
import { Modal } from '../components/Modal.jsx';
import {
  PortfolioSummary,
  // SummaryTable,
  StatsTreeTable,
  PortfolioPerformanceTimeline,
  // FundDetails,
  SIPList,
  TransactionsList,
  CapitalGainsList,
  HoldingsList,
  RedemptionsList,
} from '../components/Dashboard.jsx';


import DEMO_DATA from '../demo-data.js';


const PortfolioContext = createContext(null);

function getInitialFilters() {
  try {
    const raw = localStorage.getItem(FILTERS_STORAGE_KEY);
    if (!raw) return FILTERS_DEFAULT;

    const parsed = JSON.parse(raw);
    return {
      pans: Array.isArray(parsed?.pans) ? parsed.pans : FILTERS_DEFAULT.pans,
      holdingState: Array.isArray(parsed?.holdingState) ? parsed.holdingState : FILTERS_DEFAULT.holdingState,
      categories: Array.isArray(parsed?.categories) ? parsed.categories : FILTERS_DEFAULT.categories,
      funds: Array.isArray(parsed?.funds) ? parsed.funds : FILTERS_DEFAULT.funds,
      folios: Array.isArray(parsed?.folios) ? parsed.folios : FILTERS_DEFAULT.folios,
    };
  } catch {
    return FILTERS_DEFAULT;
  }
}


// #region FilterControls
function FilterControls(props) {
  // const { categories, funds } = props;
  const {
    pans,
    folios,
    filters,
    setFilters,
  } = props;

  console.log('<FilterControls>', props);

  useEffect(() => {
    // // needed since pans is not popluated at the time of initial filters state setup
    // async function updateDefaultPans() {
    //   setFilters(prev => ({ ...prev, pans: Object.keys(pans) }));
    // }
    // updateDefaultPans();
  }, [setFilters, pans]);


  function handleFilterChange(key, values) {
    setFilters((prev) => {
      const updated = { ...prev, [key]: values };
      switch (key) {
        case 'pans': {
          updated.categories = [];
          updated.funds = [];
          updated.folios = [];
          break;
        }
        case 'holdingState': {
          updated.categories = [];
          updated.funds = [];
          updated.folios = [];
          break;
        }
        case 'categories': {
          updated.funds = [];
          updated.folios = [];
          break;
        }
        case 'funds': {
          updated.folios = [];
          break;
        }
      }
      console.log('filters:', updated);

      return updated;
    });
  }


  const foliosAfterPanAndHoldingStateFilter = useMemo(() => {
    return folios.filter((folio) => {
      if (filters.pans.length > 0 && !filters.pans.includes(folio.pan)) {
        return false;
      }
      if (filters.holdingState.length > 0) {
        if (filters.holdingState.includes('current') && !filters.holdingState.includes('past') && folio.closingBalance <= 0) return false;
        if (!filters.holdingState.includes('current') && filters.holdingState.includes('past') && folio.closingBalance > 0) return false;
      }
      return true;
    });
  }, [filters, folios]);

  const foliosAfterCategoryFilter = useMemo(() => {
    if (filters.categories.length === 0) return foliosAfterPanAndHoldingStateFilter;
    return foliosAfterPanAndHoldingStateFilter.filter((folio) => filters.categories.includes(folio.category));
  }, [filters, foliosAfterPanAndHoldingStateFilter]);

  const foliosAfterFundFilter = useMemo(() => {
    if (filters.funds.length === 0) return foliosAfterCategoryFilter;
    return foliosAfterCategoryFilter.filter((folio) => filters.funds.includes(folio.isin));
  }, [filters, foliosAfterCategoryFilter]);


  // const filteredFolios = useMemo(() => {
  //   if (filters.funds.length === 0) return foliosAfterCategoryFilter;
  //   return foliosAfterCategoryFilter.filter((folio) => filters.funds.includes(folio.isin));
  // }, [filters, foliosAfterCategoryFilter]);


  // useEffect(() => {
  //   setFilteredFolios(filteredFolios);
  // }, [setFilteredFolios, filters, folios, filteredFolios]) // [filters.pans, filters.holdingState, filters.categories, filters.funds, folios]);



  const panOptions = Object.values(pans).map(pan => ({
    label: `${formatName(pan.name)} (${formatPAN(pan.number)})`,
    value: pan.number,
  }));

  const holdingStateOptions = ['current', 'past'].map(st => ({
    label: st,
    value: st,
  }));

  // depends on earlier filters
  const categoryOptions = useMemo(() => {
    return [...new Set(foliosAfterPanAndHoldingStateFilter.map(f => f.category))].map(category => {
      // console.log('>>>', foliosAfterPanAndHoldingStateFilter.filter(f => f.category === category));
      return {
        label: category + (foliosAfterPanAndHoldingStateFilter.filter(f => f.category === category).length > 0 ? ` (${foliosAfterPanAndHoldingStateFilter.filter(f => f.category === category).length} folios)` : ''),
        value: category,
      };
    });
  }, [foliosAfterPanAndHoldingStateFilter]);

  // depends on earlier filters
  const fundOptions = useMemo(() => {
    const options = [];
    foliosAfterCategoryFilter.forEach(fol => {
      if (options.find(o => o.value === fol.isin)) return;
      options.push({
        label: formatFundName(fol.schemeName) + (foliosAfterCategoryFilter.filter(f => f.isin === fol.isin).length > 0 ? ` (${foliosAfterCategoryFilter.filter(f => f.isin === fol.isin).length} folios)` : ''),
        value: fol.isin,
      });
    });
    return options;
  }, [foliosAfterCategoryFilter]);

  // depends on earlier filters
  const folioOptions = useMemo(() => {
    const options = [];
    foliosAfterFundFilter.forEach(fol => {
      if (options.find(o => o.value === fol.folioNumber)) return;
      options.push({
        label: `${formatFundName(fol.schemeName)} (${fol.folioNumber} ${formatPAN(fol.pan)})` + (foliosAfterFundFilter.filter(f => f.folioNumber === fol.folioNumber).length > 0 ? ` (${foliosAfterFundFilter.filter(f => f.folioNumber === fol.folioNumber).length} folios)` : ''),
        value: fol.folioNumber,
      });
    });
    return options;
  }, [foliosAfterFundFilter]);


  const optionsLabelStyle = {
    fontSize: 14,
  };
  const filterContainerStyle = {
    marginRight: 10,
  };


  return (<>
    <div style={{ display: 'flex' }}>
      <div className="filter-pan" style={filterContainerStyle}>
        <div className="filter-pan-options">
          <details>
            <summary>
              PANs {panOptions.length > 0 ? `(${filters.pans.length} / ${panOptions.length})` : ''}
              <button onClick={() => handleFilterChange('pans', [])} className="filter-btn reset"><Icon name="x" size={10} /></button>
            </summary>
            {[...panOptions].map(pan => (
              <div key={pan.value}>
                <label className={`pan-option ${filters.pans.includes(pan.value) ? 'selected' : ''}`} style={optionsLabelStyle}>
                  <input type="checkbox" checked={filters.pans.includes(pan.value)}
                    onChange={(e) => {
                      handleFilterChange('pans', e.target.checked ? [...filters.pans, pan.value] : filters.pans.filter(p => p !== pan.value));
                    }}
                  />
                  <span>{pan.label}</span>
                </label>
              </div>
            ))}
          </details>
        </div>
      </div>

      <div className="filter-holding-state" style={filterContainerStyle}>
        <div className="filter-holding-state-options">
          <details>
            <summary>
              State {holdingStateOptions.length > 0 ? `(${filters.holdingState.length} / ${holdingStateOptions.length})` : ''}
              <button onClick={() => handleFilterChange('holdingState', [])} className="filter-btn reset">x</button>
            </summary>
            {[...holdingStateOptions].map(st => (
              <div key={st.value}>
                <label className={`holding-state-option ${filters.holdingState.includes(st.value) ? 'selected' : ''}`} style={optionsLabelStyle}>
                  <input type="checkbox" checked={filters.holdingState.includes(st.value)}
                    onChange={(e) => {
                      handleFilterChange('holdingState', e.target.checked ? [...filters.holdingState, st.value] : filters.holdingState.filter(p => p !== st.value));
                    }}
                  />
                  <span>{st.label}</span>
                </label>
              </div>
            ))}
          </details>
        </div>
      </div>

      <div className="filter-category" style={filterContainerStyle}>
        <div className="filter-category-options">
          <details>
            <summary>
              Categories {categoryOptions.length > 0 ? `(${filters.categories.length} / ${categoryOptions.length})` : ''}
              {/* <button onClick={() => handleFilterChange('categories', categoryOptions.map(c => c.value))} className="filter-btn select-all">Select All</button> */}
              <button onClick={() => handleFilterChange('categories', [])} className="filter-btn reset">x</button>
            </summary>
            {[...categoryOptions].map(category => {
              return (
                <div key={category.value} >
                  <label className={`category-option ${filters.categories.includes(category.value) ? 'selected' : ''}`} style={optionsLabelStyle}>
                    <input type="checkbox" checked={filters.categories.includes(category.value)}
                      onChange={(e) => {
                        handleFilterChange('categories', e.target.checked ? [...filters.categories, category.value] : filters.categories.filter(c => c !== category.value));
                      }}
                    />
                    <span>{category.label}</span>
                  </label>
                </div>
              );
            })}
          </details>
        </div>
      </div>

      <div className="filter-fund" style={filterContainerStyle}>
        <div className="filter-fund-options">
          <details>
            <summary>
              Funds {fundOptions.length > 0 ? `(${filters.funds.length} / ${fundOptions.length})` : ''}
              {/* <button onClick={() => handleFilterChange('funds', fundOptions.map(f => f.value))} className="filter-btn select-all">Select All</button> */}
              <button onClick={() => handleFilterChange('funds', [])} className="filter-btn reset">x</button>
            </summary>
            {[...fundOptions].map(fund => {
              return (
                <div key={fund.value}>
                  <label className={`fund-option ${filters.funds.includes(fund.value) ? 'selected' : ''}`} style={optionsLabelStyle}>
                    <input type="checkbox" checked={filters.funds.includes(fund.value)}
                      onChange={(e) => {
                        handleFilterChange('funds', e.target.checked ? [...filters.funds, fund.value] : filters.funds.filter(f => f !== fund.value));
                      }}
                    />
                    <span>{fund.label}</span>
                  </label>
                </div>
              );
            })}
          </details>
        </div>
      </div>

      <div className="filter-folio" style={filterContainerStyle}>
        <div className="filter-folio-options">
          <details>
            <summary>
              Folios {folioOptions.length > 0 ? `(${filters.folios.length} / ${folioOptions.length})` : ''}
              {/* <button onClick={() => handleFilterChange('folios', folioOptions.map(f => f.value))} className="filter-btn select-all">Select All</button> */}
              <button onClick={() => handleFilterChange('folios', [])} className="filter-btn reset">x</button>
            </summary>
            {[...folioOptions].map(folio => {
              return (
                <div key={folio.value}>
                  <label className={`folio-option ${filters.folios.includes(folio.value) ? 'selected' : ''}`} style={optionsLabelStyle}>
                    <input type="checkbox" checked={filters.folios.includes(folio.value)}
                      onChange={(e) => {
                        handleFilterChange('folios', e.target.checked ? [...filters.folios, folio.value] : filters.folios.filter(f => f !== folio.value));
                      }}
                    />
                    <span>{folio.label}</span>
                  </label>
                </div>
              );
            })}
          </details>
        </div>
      </div>
    </div>
  </>);
}
// #endregion FilterControls






// #region Main
function Main() {
  console.log('');
  console.log('<Main>');
  const mainStartTime = new Date();

  // const [fundsMaster, setFundsMaster] = useState({});
  // const [pans, setPans] = useState({});
  // const [funds, setFunds] = useState([]);
  // const [folios, setFolios] = useState([]);
  // const [categories, setCategories] = useState([]);
  // const [benchmark, setBenchmark] = useState(null);
  const [dbData, setDbData] = useState(null);
  const [benchmark, setBenchmark] = useState('NIFTY_500');

  const [filters, setFilters] = useState(getInitialFilters);
  const [sortBy, setSortBy] = useState('currentValue');
  const [sortDirection, setSortDirection] = useState('desc');

  const [showTransactions, setShowTransactions] = useState(true);
  const [showHoldings, setShowHoldings] = useState(true);
  const [showRedemptions, setShowRedemptions] = useState(true);

  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalContent, setModalContent] = useState(null);
  const [demoMode, setDemoMode] = useState((new URLSearchParams(window.location.search)).has('demo'));


  const { fundsMaster = {}, funds = [], pans = {}, folios = [], categories = [], benchmarks = {} } = dbData || {};


  console.log('<Main> state:', { pans, funds, folios, categories, fundsMaster, filters, sortBy, sortDirection });

  const benchmarksList = BENCHMARKS;

  useEffect(() => {
    async function loadDbData() {
      // let demoMode = (new URLSearchParams(window.location.search)).has('demo');
      if (demoMode) {
        setLoading(true);
        try {
          let { portfolioData, fundsData } = DEMO_DATA;
          let fundsMasterData = await loadFundsMaster();
          // let benchmarksData = BENCHMARKS.reduce((acc, item) => ({...acc, [item]: { name: item }}), {});


          const sortedBenchmarks = {};
          BENCHMARKS.forEach(b => {
            sortedBenchmarks[b] = { name: b };
          });
          await Promise.all(Object.keys(sortedBenchmarks).map(async (benchmarkName) => {
            if (!sortedBenchmarks[benchmarkName]) {
              sortedBenchmarks[benchmarkName] = { name: benchmarkName };
            }
            sortedBenchmarks[benchmarkName].nav = await getIndexNavs(benchmarkName);
            // if (sortedBenchmarks[benchmarkName]?.nav?.navUpdateDate !== new Date().toISOString().split('T')[0]) {
            //   // console.log('Updating NAV for', benchmarkName);
            //   const navRes = await getIndexNavs(benchmarkName);
            //   // console.log('benchmark nav:', benchmarkName, navRes);
            //   sortedBenchmarks[benchmarkName].nav = navRes;
            // }
          }));
          await Promise.all(fundsData.map(async (fund) => {
            fund.nav = await getFundNavs(fund);
            // if (fund.nav?.navUpdateDate !== new Date().toISOString().split('T')[0]) {
            //   console.log('Updating NAV for', fund.schemeName);
            //   const navRes = await getFundNavs(fund);
            //   console.log('fund navRes', fund.schemeName, navRes);
            //   fund.nav = navRes;
            // }
          }));
          console.log('HEREEEEE');


          // update navs and units based on actual navs
          portfolioData.folios.forEach(fol => {
            const fund = fundsData.find(fund => fund.isin === fol.isin);
            fol.transactions.forEach(t => {
              t.nav = fund?.nav?.navs[t.date];
              t.units = t.nav ? t.amount / t.nav : 0;
            });
          });

          setDbData({
            fundsMaster: fundsMasterData,
            funds: fundsData,
            pans: portfolioData.pans || {},
            categories: portfolioData.categories || [],
            folios: portfolioData.folios.map((fol) => {
              const folioStats = compileFolioStats({ folio: fol, fundData: fundsData.find(fund => fund.isin === fol.isin) });
              return {
                ...fol,
                ...folioStats,
              };
            }),
            benchmarks: sortedBenchmarks,
          });
        } catch(err) {
          console.error(err);
        }
        setLoading(false);
        return;
      }



      const loadDbDataTime = new Date();
      setLoading(true);
      try {
        // const t1 = new Date();
        // TODO: fix db and state data sync
        let [portfolioData, fundsData, fundsMasterData = {}, benchmarksCache = {}] = await Promise.all([
          db.loadData('portfolio'),
          db.loadData('funds'),
          db.loadData('fundsMaster'),
          db.loadData('benchmarks'),
        ]);
        // const portfolioData = await db.loadData('portfolio');
        // const fundsData = await db.loadData('funds');
        // const fundsMasterData = await db.loadData('fundsMaster');
        // let benchmarksData = await db.loadData('benchmarks');
        console.log('Data loaded from DB', {portfolioData, fundsData, fundsMasterData, benchmarksCache});
        // console.warn('loadData', new Date() - t1);


        // benchmarksData = BENCHMARKS.reduce((acc, item) => ({...acc, [item]: { name: item }}), {});
        const sortedBenchmarks = {};
        BENCHMARKS.forEach(b => {
          sortedBenchmarks[b] = benchmarksCache[b] || { name: b };
        });
        await Promise.all(Object.keys(sortedBenchmarks).map(async (benchmarkName) => {
          if (!sortedBenchmarks[benchmarkName]) {
            sortedBenchmarks[benchmarkName] = { name: benchmarkName };
          }
          if (sortedBenchmarks[benchmarkName]?.nav?.navUpdateDate !== new Date().toISOString().split('T')[0]) {
            console.warn('Updating NAV for', benchmarkName);
            const navRes = await getIndexNavs(benchmarkName);
            console.log('benchmark navRes:', benchmarkName, navRes);
            sortedBenchmarks[benchmarkName].nav = navRes;
          }
        }));
        // not needed when explicitly adding benchmarks from BENCHMARKS
        // Object.keys(sortedBenchmarks).forEach((benchmarkName) => {
        //   if (!sortedBenchmarks[benchmarkName]) {
        //     console.warn('Removing benchmark not in list:', benchmarkName);
        //     delete sortedBenchmarks[benchmarkName];
        //   }
        // });
        await db.saveData('benchmarks', sortedBenchmarks); // NOTE: no need to await this


        if (fundsMasterData) {
          // setFundsMaster(fundsMasterData);
        }

        if (fundsData) {
          await Promise.all(fundsData.map(async (fund) => {
            // if (fund.nav?.navUpdateDate !== new Date().toISOString().split('T')[0]) {
            //   console.log('Updating NAV for', fund.schemeName);
            //   const navRes = await getFundNavs(fund);
            //   console.log('fund navRes', fund.schemeName, navRes);
            //   fund.nav = navRes;
            // }
            // console.log('Updating NAV for', fund.schemeName);
            const navRes = await getFundNavs(fund);
            // console.log('fund navRes', fund.schemeName, navRes);
            fund.nav = navRes;
          }));
          // await db.saveData('funds', fundsData);
          db.saveData('funds', fundsData); // NOTE: no need to await this
          // setFunds(fundsData);
          // setFilters((prev) => { return { ...prev, pans: Object.keys(portfolioData.pans || {}) } })
        }

        if (portfolioData) {
          // setPans(portfolioData.pans || {});
          // setCategories(portfolioData.categories || []);
          // // setFolios(portfolioData.folios || []);
          // setFolios(portfolioData.folios.map((fol) => ({ ...fol, transactions: cleanTransactions(fol) })) || []);

          // // setFunds(portfolioData.funds || []);
          // // setFilters((prev) => { return { ...prev, pans: Object.keys(portfolioData.pans || {}) } })
        }


        // return filterFolios(folios, filters).map(fol => {
        //   // fol.transactions = cleanTransactions(fol);
        //   const folioStats = compileFolioStats({ folio: fol, fundData: funds.find(fund => fund.isin === fol.isin) });
        //   return {
        //     ...fol,
        //     ...folioStats,
        //   };
        // });
        setDbData({
          fundsMaster: fundsMasterData,
          funds: fundsData,
          pans: portfolioData.pans || {},
          categories: portfolioData.categories || [],
          folios: portfolioData.folios.map((fol) => {
            // // TODO: move this to Settings.jsx where folio sips are derived
            // fol.transactions = cleanTransactions(fol);
            const folioStats = compileFolioStats({ folio: fol, fundData: fundsData.find(fund => fund.isin === fol.isin) });
            return {
              ...fol,
              ...folioStats,
            };
          }),
          benchmarks: sortedBenchmarks,
        });

      } catch (err) {
        console.error('Error loading portfolio from DB:', err);
        setError('Error loading portfolio from DB: ' + err.message);
      }
      // console.warn('loadDbData:', new Date() - loadDbDataTime);
      setLoading(false);
    }
    loadDbData();
  }, []);

  useEffect(() => {
    if (demoMode) return;
    localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(filters));
  }, [demoMode, filters]);



  function showModal(component) {
    setModalOpen(true);
    setModalContent(component);
  }



  function filterFolios(folios, filters) {
    const filteredFolios = folios.filter((folio) => {
      if (filters.pans.length > 0 && !filters.pans.includes(folio.pan)) {
        return false;
      }
      if (filters.holdingState.length > 0) {
        if (filters.holdingState.includes('current') && !filters.holdingState.includes('past') && folio.closingBalance <= 0) return false;
        if (!filters.holdingState.includes('current') && filters.holdingState.includes('past') && folio.closingBalance > 0) return false;
      }
      if (filters.categories.length > 0 && !filters.categories.includes(folio.category)) {
        return false;
      }
      if (filters.funds.length > 0 && !filters.funds.includes(folio.isin)) {
        return false;
      }
      if (filters.folios.length > 0 && !filters.folios.includes(folio.folioNumber)) {
        return false;
      }
      return true;
    });
    return filteredFolios;
  }
  // console.time('filterFolios');
  // let filteredFolios = useMemo(() => {
  //   return filterFolios(folios, filters).map(fol => {
  //     // fol.transactions = cleanTransactions(fol);
  //     const folioStats = compileFolioStats({ folio: fol, fundData: funds.find(fund => fund.isin === fol.isin) });
  //     return {
  //       ...fol,
  //       ...folioStats,
  //     };
  //   });
  // }, [folios, filters, funds]);
  // filteredFolios = filteredFolios.map(f => compileFolio(f, funds));
  // console.timeEnd('filterFolios');
  let filteredFolios = filterFolios(folios, filters);
  console.log('filteredFolios', filteredFolios);



  const toggleSortDirection = () => {
    setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
  };

  // console.time('compilePortfolio');
  const compilePortfolioTime = new Date();
  const portfolio = useMemo(() => {
    function sortFunds(fundStats, sortBy) {
      const sortedFunds = (!fundStats)
        ? []
        : [...fundStats].sort((a, b) => {
          let aVal, bVal;
          switch(sortBy) {
            case 'name':
              aVal = a.schemeName.toLowerCase();
              bVal = b.schemeName.toLowerCase();
              return sortDirection === 'asc' 
                ? aVal.localeCompare(bVal)
                : bVal.localeCompare(aVal);
            case 'category':
              aVal = a.category.toLowerCase();
              bVal = b.category.toLowerCase();
              return sortDirection === 'asc' 
                ? aVal.localeCompare(bVal)
                : bVal.localeCompare(aVal);
            case 'currentInvested':
              aVal = a.stats.currentInvested;
              bVal = b.stats.currentInvested;
              break;
            case 'currentValue':
              aVal = a.stats.currentValue;
              bVal = b.stats.currentValue;
              break;
            case 'currentReturns':
              aVal = a.stats.currentReturns;
              bVal = b.stats.currentReturns;
              break;
            case 'currentReturnsPerc':
              aVal = a.stats.currentReturnsPerc;
              bVal = b.stats.currentReturnsPerc;
              break;
            case 'totalXirr':
              aVal = a.stats.totalXirr || 0;
              bVal = b.stats.totalXirr || 0;
              break;
            default:
              aVal = a.stats.currentValue;
              bVal = b.stats.currentValue;
          }
    
          return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
        });
      return sortedFunds;
    }
    const compiledPortFolio = compilePortfolio({ folios: filteredFolios, funds, pans, filters, fundsMaster });
    compiledPortFolio.fundStats = sortFunds(compiledPortFolio.fundStats, sortBy);
    compiledPortFolio.categoryStats = compiledPortFolio.categoryStats?.sort((a, b) => (b.stats.currentValue - a.stats.currentValue));
    return compiledPortFolio;
  }, [filteredFolios, funds, pans, filters, fundsMaster, sortBy, sortDirection]);
  // console.timeEnd('compilePortfolio');
  console.info('compilePortfolio time:', new Date() - compilePortfolioTime);
  console.log('portfolio', portfolio);
  let { overallStats, panStats, categoryStats, fundStats, monthlyStats } = portfolio;



  // const calculatePerformanceGraphV3Time = new Date();
  // // const perfGraph = calculatePerformanceGraph(filteredFolios, funds);
  // const overallTimelineData = useMemo(() => {
  //   return [];
  //   const navMap = funds.reduce((acc, fund) => ({ ...acc, [fund.isin]: fund.nav.navs }), {});
  //   const result = calculatePerformanceGraphV3({ folios: filteredFolios, navMap, name: 'total' });
  //   return result;
  // }, [filteredFolios, funds]);

  // const benchmarkTimelineData = useMemo(() => {
  //   return [];
  //   if (!benchmark || !benchmarks[benchmark]) return [];
  //   // TODO: allow custom benchmarks ?
  //   const navMap = funds.reduce((acc, fund) => ({ ...acc, [fund.isin]: benchmarks[benchmark]?.nav?.navs ?? []}), {});
  //   const result = calculatePerformanceGraphV3({ folios: filteredFolios, navMap, title: '', name: 'total' });
  //   return result;
  // }, [benchmark, benchmarks, filteredFolios, funds]);
  // console.warn('calculatePerformanceGraphV3 time:', new Date() - calculatePerformanceGraphV3Time);
  // console.log('calculatePerformanceGraphV3', {overallTimelineData, benchmarkTimelineData});


  // benchmarkCompare();
  // async function benchmarkCompare() {
  //   // const peerFundStats = await peerComparison({ fund, folios: fundFolios, fundsMaster, exitPeerOnFundExit });
  //   // setPeersFunds(peerFundStats);
  //   const benchmarksData = await Promise.all(benchmarks.map(async (benchmark) => {
  //     const returnStats = await calculatePeerStats({ baseFolios: filteredFolios, index: benchmark.name });
  //     console.log('>>', returnStats);
  //     return {
  //       ...benchmark,
  //       // fund: benchmark,
  //       ...returnStats
  //     };
  //   }));
  // }


  console.info('<Main>:', new Date() - mainStartTime);

  // filteredFolios.forEach(f => {
  //   // if (f.gainsStatement.length) console.log(f.schemeName, f.folioNumber, f.gainsStatement);
  //   if (f.isin === 'INF209K01LF3') {
  //     console.log(f.schemeName, f.folioNumber, f.gainsStatement);
  //     const stmt1 = f.gainsStatement[0];
  //     console.log(stmt1.purchaseValue, stmt1.purchaseAcquisitionValue, stmt1.redemptionValue, stmt1.stcg, stmt1.ltcg);
  //     stmt1.purchases.forEach(p => {
  //       console.log(p.units, p.date, p.value, p.acquisitionValue, p.redemptionDate, p.redemptionValue, p.redemptionValue, p.stcg, p.ltcg);
  //     });
  //   }
  // });


  if (!loading && folios.length < 1) {
    return (<div>No data found. Go to Settings and add CAS</div>);
  }

  if (loading) {
    return (
      <div className="app">
        <div className="loading">
          <div className="spinner" style={{margin: '0 auto 16px'}}></div>
          <p>Loading...</p>
        </div>
      </div>
    );
  }


  return (<>
    {/* <PortfolioContext.Provider value={{
      fundsMaster,
      pans,
      funds,
      folios,
      categories,
      filters,

      filteredFolios,
      overallStats,
      categoryStats,
      fundStats,
      monthlyStats,
    }}>
    </PortfolioContext.Provider> */}

    {error && <div className="error-message">{error}</div>}

    {/* <Expandable summary={<><Icon name="filter" /><strong>Filters</strong></>} open={true}>
    </Expandable> */}
    <div>
      <div style={{display: 'flex', alignItems: 'center', marginBottom: 10}}>
        {/* <Icon name="filter" /><strong>Filters</strong> */}
        <FilterControls pans={pans} folios={folios} filters={filters} setFilters={setFilters} />
      </div>
    </div>
    

    {/* <div>
      {filteredFolios.map((folio, i) => {
        return <div key={i}>{folio.folioNumber} {folio.pan} {folio.schemeName} {folio.category}</div>
      })}
    </div> */}

    <div className="dashboard">

      {/* Summary */}
      <Expandable summary={<><Icon name="summary" /><strong>Portfolio</strong></>} open={true}>
        <PortfolioSummary portfolioSummary={overallStats}/>
      </Expandable>

      {/* Performance Chart */}
      <Expandable summary={<><Icon name="performance" /><strong>Performance</strong></>} open={false}>
        <PortfolioPerformanceTimeline filteredFolios={filteredFolios} funds={funds} benchmarks={benchmarks} />
        {/* <PerformanceChart baseData={overallTimelineData} peerData={benchmarkTimelineData} peerName={benchmark} /> */}
      </Expandable>

      {/* Summary Stats */}
      <Expandable summary={<><Icon name="statsList" /><strong>Summary Stats</strong></>} open={true}>
        <StatsTreeTable portfolio={portfolio} fundsList={funds} fundsMaster={fundsMaster} benchmarks={benchmarks} showModal={showModal} />
      </Expandable>
      {/* <Expandable summary={<><Icon name="summary" /><strong>Summary Stats</strong></>} open={true}>
        <SummaryTable portfolio={portfolio} sortBy={sortBy} showModal={showModal} fundsList={funds} fundsMaster={fundsMaster} />
      </Expandable> */}


      {/* Allocation Charts */}
      <Expandable summary={<><Icon name="allocation" /><strong>Allocation</strong></>} open={false}>
        <AllocationChart categoryStats={categoryStats} fundStats={fundStats} />
      </Expandable>

      {/* Investments Chart */}
      <Expandable summary={<><Icon name="investments" /><strong>Investments</strong></>} open={false}>
        <InvestmentsChart monthlyStats={monthlyStats ?? {}} />
      </Expandable>

      {/* SIPs List */}
      <Expandable summary={<><Icon name="sipList" /><strong>SIPs</strong></>} open={false}>
        <SIPList folios={filteredFolios}/>
      </Expandable>

      {/* Transactions */}
      {showTransactions && <Expandable summary={<><Icon name="transactions" /><strong>Transactions</strong></>} open={false}>
        <TransactionsList folios={filteredFolios}/>
      </Expandable>}

      {/* CapitalGains */}
      {<Expandable summary={<><Icon name="gains" /><strong>Capital Gains</strong></>} open={false}>
        <CapitalGainsList folios={folios}/>
      </Expandable>}

      {/* Redemptions */}
      {showRedemptions && <Expandable summary={<><Icon name="redemptions" /><strong>Redemptions</strong></>} open={false}>
        <RedemptionsList folios={filteredFolios}/>
      </Expandable>}

      {/* Holdings */}
      {showHoldings && <Expandable summary={<><Icon name="holdings" /><strong>Holdings</strong></>} open={false}>
        <HoldingsList folios={filteredFolios}/>
      </Expandable>}



      {/* Category */}
      {/*
      <Expandable summary={<><Icon name="category" /><strong>Category</strong></>} open={false}>
        <table>
          <thead>
            <tr>
              <th></th>
              <th>
                <div>Value</div>
                <div>Invested</div>
              </th>
              <th>
                <div>Returns</div>
                <div>%</div>
              </th>
              <th>
                <div>1D Change</div>
                <div>%</div>
              </th>
              <th>XIRR</th>
              <th>SIP</th>
              <th>
                <div>Val Share</div>
                <div>Ret Share</div>
              </th>
            </tr>
          </thead>
          <tbody>
            {categoryStats.map((category, i) => {
              const investedPerc = (Math.max(category.stats.currentInvested, 0) / overallStats.currentValue) * 100;
              const returnsPerc = (Math.max(category.stats.currentReturns, 0) / overallStats.currentValue) * 100;

              return (
                <React.Fragment key={i}>
                  <tr style={{ backgroundColor: '' }}>
                    <td>
                      <div onClick={() => showModal(<CategoryDetails category={category} fundStats={fundStats} fundsList={funds} fundsMaster={fundsMaster}/>)} style={{ cursor: 'pointer', fontWeight: 'bold' }}>{category.name}</div>
                      <div><span style={{fontSize: 12, color: '#888'}}>funds: {category.stats.fundsCount} / folios: {category.stats.foliosCount} / sips: {category.stats.sipCount}</span></div>
                    </td>
                    <td style={{textAlign: 'right', verticalAlign: 'top'}}>
                      <div style={{fontWeight: 'bold'}}><Amt val={category.stats.currentValue} dec={0} /></div>
                      <div style={{ fontSize: 12, color: '#888' }}><Amt val={category.stats.currentInvested} dec={0} /></div>
                      <div style={{ fontSize: 12, color: '#888' }}><Amt val={category.stats.currentCost} dec={0} /></div>
                    </td>
                    <td style={{textAlign: 'right', verticalAlign: 'top'}}>
                      <div style={{fontWeight: 'bold'}}><Amt val={category.stats.currentReturns} dec={0} color /></div>
                      <div style={{ fontSize: 12, color: '#888' }}><Pct val={category.stats.currentReturnsPerc} dec={0} color /></div>
                    </td>
                    <td style={{textAlign: 'right', verticalAlign: 'top'}}>
                      <div><Amt val={category.stats.dailyChange} dec={0} color /></div>
                      <div style={{ fontSize: 12, color: '#888' }}><Pct val={category.stats.dailyChangePercentage} dec={0} color /></div>
                    </td>
                    <td style={{textAlign: 'right', verticalAlign: 'top'}}>
                      <div style={{fontWeight: 'bold'}}><Pct val={category.stats.totalXirr} dec={2} /></div>
                    </td>
                    <td style={{textAlign: 'right', verticalAlign: 'top'}}>
                      <div style={{fontWeight: 'bold'}} ><Amt val={category.stats.sipAmount} dec={0} /></div>
                      <div style={{fontSize: 12, color: '#888'}}>{category.stats.sipCount}</div>
                    </td>
                    <td style={{textAlign: 'right', verticalAlign: 'top'}}>
                      <div><Pct val={category.stats.currentValueShare} dec={0}/></div>
                      <div style={{fontSize: 12, color: '#888'}}>ret: <Pct val={category.stats.currentReturnsShare} dec={0} /></div>
                      <div style={{fontSize: 12, color: '#888'}}>inv: <Pct val={category.stats.currentInvestedShare} dec={0} /></div>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={7}>
                      <div style={{width: '100%', backgroundColor: '#f0f0f0', display: 'flex'}}>
                        <div title={formatPercentage(investedPerc)} style={{width: `${investedPerc}%`, backgroundColor: '#4b70f4', height: 10}}></div>
                        <div title={formatPercentage(returnsPerc)} style={{width: `${returnsPerc}%`, backgroundColor: '#33db21', height: 10}}></div>
                      </div>
                    </td>
                  </tr>
                </React.Fragment>);
            })}
          </tbody>
        </table>
      </Expandable>
      */}

      {/* Funds */}
      {/*
      <Expandable summary={<><Icon name="funds" /><strong>Funds</strong></>} open={false}>
        <div className="sort-controls">
          <select className="sort-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)} style={{ padding: 10, borderRadius: 5, margin: '8px' }}>
            <option value="name">Fund Name</option>
            <option value="category">Category</option>
            <option value="currentValue">Value</option>
            <option value="currentInvested">Invested</option>
            <option value="currentReturns">P&L (Absolute)</option>
            <option value="currentReturnsPerc">P&L %</option>
            <option value="totalXirr">XIRR</option>
          </select>
          <button className="sort-direction-btn" onClick={toggleSortDirection} title={sortDirection === 'asc' ? 'Ascending' : 'Descending'} style={{ padding: 10, borderRadius: 5, border: '1px solid #aaa', margin: '8px' }}>
            {sortDirection === 'asc' ? '↑' : '↓'}
          </button>
        </div>

        <table>
          <thead>
            <tr>
              <th></th>
              <th>
                <div>Value</div>
                <div>Invested</div>
              </th>
              <th>
                <div>Returns</div>
                <div>%</div>
              </th>
              <th>
                <div>1D Change</div>
                <div>%</div>
              </th>
              <th>XIRR</th>
              <th>SIP</th>
              <th>
                <div>Val Share</div>
                <div>Ret Share</div>
              </th>
            </tr>
          </thead>
          <tbody>
            {fundStats.map((fundItem, i) => {
              const investedPerc = overallStats.currentValue ? (Math.max(fundItem.stats.currentInvested, 0) / overallStats.currentValue) * 100 : 0;
              const returnsPerc = overallStats.currentValue ? (Math.max(fundItem.stats.currentReturns, 0) / overallStats.currentValue) * 100 : 0;

              // TODO: show past details for fully redeemed funds ?
              return (
                <React.Fragment key={i}>
                  <tr style={{ backgroundColor: '' }}>
                    <td>
                      <div onClick={() => showModal(<FundDetails fund={fundItem} fundsMaster={fundsMaster}/>)} style={{ cursor: 'pointer', fontWeight: 'bold' }}>{formatFundName(fundItem.schemeName)}</div>
                      <div><span style={{fontSize: 12, color: '#888'}}>{fundItem.category} {fundItem.nav.latestNav} @ {fundItem.nav.latestNavDate}</span></div>
                      <div><span style={{fontSize: 12, color: '#888'}}>folios: {fundItem.stats.foliosCount} / sips: {fundItem.stats.sipCount}</span></div>
                    </td>
                    <td style={{textAlign: 'right', verticalAlign: 'top'}}>
                      <div style={{fontWeight: 'bold'}}><Amt val={fundItem.stats.currentValue} dec={0} /></div>
                      <div style={{ fontSize: 12, color: '#888' }}><Amt val={fundItem.stats.currentInvested} dec={0} /></div>
                      <div style={{ fontSize: 12, color: '#888' }}><Amt val={fundItem.stats.currentCost} dec={0} /></div>
                    </td>
                    <td style={{textAlign: 'right', verticalAlign: 'top'}}>
                      <div style={{fontWeight: 'bold'}}><Amt val={fundItem.stats.currentReturns} dec={0} color /></div>
                      <div style={{ fontSize: 12, color: '#888' }}><Pct val={fundItem.stats.currentReturnsPerc} dec={2} color /></div>
                    </td>
                    <td style={{textAlign: 'right', verticalAlign: 'top'}}>
                      <div><Amt val={fundItem.stats.dailyChange} dec={0} color /></div>
                      <div style={{ fontSize: 12, color: '#888' }}><Pct val={fundItem.stats.dailyChangePercentage} dec={2} color/></div>
                    </td>
                    <td style={{textAlign: 'right', verticalAlign: 'top'}}>
                      <div style={{fontWeight: 'bold'}}><Pct val={fundItem.stats.totalXirr} dec={2} /></div>
                    </td>
                    <td style={{textAlign: 'right', verticalAlign: 'top'}}>
                      <div style={{fontWeight: 'bold'}}><Amt val={fundItem.stats.sipAmount} dec={0} /></div>
                      <div><span style={{fontSize: 12, color: '#888'}}>{fundItem.stats.sipCount}</span></div>
                    </td>
                    <td style={{textAlign: 'right', verticalAlign: 'top'}}>
                      <div><Pct val={fundItem.stats.currentValueShare} dec={0} /></div>
                      <div style={{ fontSize: 12, color: '#888' }}>ret: <Pct val={fundItem.stats.currentReturnsShare} dec={0} /></div>
                      <div style={{ fontSize: 12, color: '#888' }}>inv: <Pct val={fundItem.stats.currentInvestedShare} dec={0} /></div>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={7}>
                      <div style={{width: '100%', backgroundColor: '#f0f0f0', display: 'flex'}}>
                        <div title={formatPercentage(investedPerc)} style={{width: `${investedPerc}%`, backgroundColor: '#4b70f4', height: 10}}></div>
                        <div title={formatPercentage(returnsPerc)} style={{width: `${returnsPerc}%`, backgroundColor: '#33db21', height: 10}}></div>
                      </div>
                    </td>
                  </tr>
                </React.Fragment>);
            })}
          </tbody>
        </table>
      </Expandable>
      */}

      {/*
      <Expandable summary={<><Icon name="category" /><strong>Category Stats Old</strong></>} open={false}>
        <AllocationChart categoryStats={categoryStats} fundStats={fundStats} />
        <CategorySection categoryStats={categoryStats} fundsList={funds} folios={folios} fundsMaster={fundsMaster} />
      </Expandable>
      */}

      {/*
      <Expandable summary={<><Icon name="funds" /><strong>Funds Old</strong></>} open={false}>
        <div>
          <div className="sort-controls">
            <select className="sort-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)} style={{ padding: 10, borderRadius: 5, margin: '8px' }}>
              <option value="name">Fund Name</option>
              <option value="category">Category</option>
              <option value="currentValue">Value</option>
              <option value="currentInvested">Invested</option>
              <option value="currentReturns">P&L (Absolute)</option>
              <option value="currentReturnsPerc">P&L %</option>
              <option value="totalXirr">XIRR</option>
            </select>
            <button className="sort-direction-btn" onClick={toggleSortDirection} title={sortDirection === 'asc' ? 'Ascending' : 'Descending'} style={{ padding: 10, borderRadius: 5, border: '1px solid #aaa', margin: '8px' }}>
              {sortDirection === 'asc' ? '↑' : '↓'}
            </button>
          </div>

          <style>{`
          table.fund-stats-list td.num {
            text-align: right;
          }
          `}</style>
          <table className="fund-stats-list">
            <thead>
              <tr>
                <th>Fund (folios)</th>
                <th>1D change</th>
                <th>Value (share)</th>
                <th>Invested (share)</th>
                <th>Returns (share)</th>
                <th>XIRR</th>
                <th>SIP</th>
                <th>Units</th>
              </tr>
            </thead>
            <tbody>
              {fundStats.map((fund, i) => (<FundCard fund={fund} fundsList={funds} folios={folios} fundsMaster={fundsMaster} key={i} />))}
            </tbody>
          </table>
        </div>
      </Expandable>
      */}
    </div> {/* dashboard close */}

    <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} content={modalContent} />
  </>);
};
// #endregion Main


export default Main;
