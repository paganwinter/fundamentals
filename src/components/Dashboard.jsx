import React, { useState, useEffect, useMemo } from 'react';

import { Expandable } from './Expandable.jsx';
import { Icon } from './Icon.jsx';
import { Amt, Pct } from './Utils.jsx';
import { PerformanceChart } from './PerformanceChart.jsx';
// import { PortfolioChart } from '../components/PortfolioChart.jsx';


import {
  formatNumber,
  formatDate,
  formatName,
  formatPAN,
  formatFundName,
  formatFinancialYear,
  roundOff,
} from '../utils/utils.js';
import { CATEGORY_BENCHMARKS } from '../utils/constants.js';
import { calculatePerformanceGraphV3 } from '../utils/perf-timeline-stats.js';
import { peerComparison } from '../utils/stats.js';


function keyVal(key, value) {
  return (<div><span>{key}:</span> <span style={{fontWeight: 'bold'}}>{value}</span></div>);
}


// #region PortfolioSummary
function PortfolioSummary({ portfolioSummary }) {
  return (<>
    <StatsTable stats={portfolioSummary} />

    {keyVal('SIPs', portfolioSummary.sipCount)}
    {keyVal('SIP Amount', <Amt val={portfolioSummary.sipAmount} dec={0} curr />)}
    {keyVal('Funds', portfolioSummary.fundsCount)}
    {keyVal('AMCs', portfolioSummary.amcsCount)}
    {keyVal('Folios', portfolioSummary.foliosCount)}

    {/* <DebugObj obj={{ ...portfolioSummary, transactionsByType: 'REMOVED' }} /> */}
  </>);
}
// #endregion PortfolioSummary



function StatsDataCells({ stats, colStyles, showRedeemed = true }) {
  const [cs0, cs1, cs2, cs3, cs4, cs5] = colStyles;
  const cellStyle = {
    borderBottom: '1px solid #ccc',
  };
  return (<>
      <div className="" style={{...cellStyle, ...cs0}}>
        <div style={{ fontWeight: 'bold' }}><Amt val={stats.currentValue} dec={0} /></div>
        <div className="sml"><Amt val={stats.currentInvested} dec={0} /><> + <Amt val={stats.currentStampDuty} dec={0} style={{color: 'red'}}/></></div>
      </div>

      <div style={{...cellStyle, ...cs1}}>
        <div style={{ fontWeight: 'bold' }}><Amt val={stats.currentReturns} dec={0} color /></div>
        <div className="sml"><Pct val={stats.currentReturnsPerc} dec={1} color /></div>
      </div>

      <div style={{...cellStyle, ...cs3}}>
        <div style={{ fontWeight: 'bold' }}><Pct val={stats.totalXirr} dec={2} /></div>
      </div>

      {showRedeemed && <>
        <div style={{...cellStyle, ...cs1}}>
          <div style={{ fontWeight: 'bold' }}><Amt val={stats.redeemedReturns} dec={0} color /></div>
          <div className="sml"><Pct val={stats.redeemedReturnsPerc} dec={1} color /></div>
        </div>
      </>}

      <div style={{...cellStyle, ...cs2}}>
        <div><Amt val={stats.dailyChange} dec={0} color /></div>
        <div className="sml"><Pct val={stats.dailyChangePercentage} dec={1} color /></div>
      </div>

      <div style={{...cellStyle, ...cs4}}>
        <div style={{fontWeight: 'bold'}}><Amt val={stats.sipAmount} dec={0} /></div>
        <div className="sml">{stats.sipCount}</div>
      </div>

      <div style={{...cellStyle, ...cs5}}>
        <div style={{display: 'flex'}}>
          <div style={{marginRight: 5}}>
            <div><Pct val={stats.currentValueShare} dec={0} /></div>
            <div className="sml"><Pct val={stats.currentInvestedShare} dec={0} /></div>
          </div>
          <div><div><Pct val={stats.currentReturnsShare} dec={0} /></div></div>
        </div>
      </div>
    </>);
}
function DetailsBtn({ onClick }) {
  if (!onClick) return null;
  return (
    <button
      onClick={e => { e.stopPropagation(); onClick(); }}
      style={{ marginLeft: 6, padding: '3px 6px', fontSize: 11, verticalAlign: 'middle' }}
    >details
      {/* ↗ */}
    </button>
  );
}
function StatLabel({ expandable, expanded, onToggle, label, subLabel, onDetails }) {
  return (<>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        {expandable
          ? (<span onClick={onToggle} style={{ cursor: 'pointer', _userSelect: 'none' }}>
            <span style={{ display: 'inline-block', width: 14, color: '#555', fontSize: 10 }}>{expanded ? <Icon name='arrowDown' size={14} /> : <Icon name='arrowRight' size={14} />}</span>
            <span>{label}</span>
          </span>)
          : <span>{label}</span>
        }
        <DetailsBtn onClick={onDetails} />
      </span>
      {subLabel && <div className="sml">{subLabel}</div>}
    </>);
}
function StatsTreeTable({ portfolio, fundsList, fundsMaster, benchmarks, showModal }) {
  const { overallStats, panStats, categoryStats, fundStats } = portfolio || {};

  const [showPan, setShowPan] = useState(true);
  const [showCategory, setShowCategory] = useState(true);
  const [showFund, setShowFund] = useState(true);
  const [showFundPan, setShowFundPan] = useState(true);
  const [showFolio, setShowFolio] = useState(true);

  const [overallExpanded, setOverallExpanded] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState(new Set());
  const [expandedFunds, setExpandedFunds] = useState(new Set());
  const [expandedFundPans, setExpandedFundPans] = useState(new Set());

  const [showBars, setShowBars] = useState(true);
  const [showRedeemed, setShowRedeemed] = useState(true);
  

  if (!portfolio || !categoryStats) return null;

  function toggleSet(setter, key) {
    setter(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  // A level "unlocks" its children when it is hidden (no gating) OR the row is expanded.
  // This makes each toggle independent: e.g. folios show even if funds/categories are off.

  // Column widths for the flex layout (name col uses flex:1)
  const COL_W = { value: 110, returns: 90, redeemed: 90, change: 80, xirr: 60, sip: 80, share: 70 };
  const colStyle = {
    textAlign: 'right',
    padding: '4px 8px',
    fontSize: 13,
    flexShrink: 0, width: COL_W.value,
  };
  // Per-column overrides applied inline where needed
  const colStyles = [
    { ...colStyle, width: COL_W.value },
    { ...colStyle, width: COL_W.returns },
    { ...colStyle, width: COL_W.change },
    { ...colStyle, width: COL_W.xirr },
    { ...colStyle, width: COL_W.sip },
    { ...colStyle, width: COL_W.share },
  ];
  const labelColStyle = {
    flex: 1,
    minWidth: 200,
    // marginLeft: 10,
    padding: 5,
    // overflow: 'scroll',
    fontWeight: 'bold',
    borderBottom: '1px solid #ccc',
  };
  const rowStyle = {
    display: 'flex',
    // alignItems: 'center',
    alignItems: 'stretch',
    marginBottom: 6,
  };
  const INDENT = 16;

  const chipStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    // border: '1px solid #ccc',
    // borderRadius: 4,
    // padding: '3px 8px',
    // fontSize: 12,
    // cursor: 'pointer',
    // _userSelect: 'none',
  };
  const chipActiveStyle = { backgroundColor: '#275feb', color: '#fff', borderColor: '#275feb' };

  const headerCellStyle = {
    textAlign: 'right',
    padding: '4px 8px',
    fontWeight: 600,
    flexShrink: 0,
  };


  function bar(stats) {
    if (!showBars) return null;
    // const totalW = COL_W.value + COL_W.returns + COL_W.change + COL_W.xirr + COL_W.sip + COL_W.share;
    const totalW = 110 + COL_W.value + COL_W.returns + COL_W.redeemed + COL_W.change + COL_W.xirr + COL_W.sip + COL_W.share;
    return (
      <div className="stats-row-bar" style={{ display: 'flex' }}>
        <div style={{ flex: 1 }} />
        <div style={{ width: totalW, display: 'flex', _backgroundColor: '#f0f0f0', height: 6, flexShrink: 0 }}>
          <div style={{ width: `${(stats.currentInvested / overallStats.currentValue) * 100}%`, backgroundColor: '#4b70f4' }} />
          <div style={{ width: `${(stats.currentReturns / overallStats.currentValue) * 100}%`, backgroundColor: '#33db21' }} />
        </div>
      </div>
    );
  }

  const rows = [];

  // Overall row
  rows.push(
    <div key="overall" className="stats-table-row stats-level-overall">
      {bar(overallStats)}
      <div className="stats-row-main" style={{ ...rowStyle }}>
        <div className="stats-row-label" style={{ ...labelColStyle, _backgroundColor: '#fafafa' }}>
          <StatLabel
            expandable={showPan}
            expanded={overallExpanded}
            onToggle={() => setOverallExpanded(v => !v)}
            label={<span>Overall</span>}
            // subLabel={`${panStats?.length} PANs`}
            subLabel={`${overallStats.amcsCount} amcs · ${overallStats.fundsCount} funds · ${overallStats.foliosCount} folios`}
            onDetails={null}
          />
        </div>
        <StatsDataCells stats={{ ...overallStats, currentValueShare: 100 }} colStyles={colStyles} showRedeemed={showRedeemed} />
      </div>
    </div>,
  );

  if (showPan && overallExpanded) panStats.forEach((panStat) => {
    rows.push(
      <div key={`pan-${panStat.panNumber}`} className="stats-table-row stats-level-pan" style={{}}>
        {bar(panStat.stats)}
        <div className="stats-row-main" style={{ ...rowStyle }}>
          <div className="stats-row-label" style={{ ...labelColStyle, marginLeft: INDENT, _backgroundColor: '#f4f4f4' }}>
            <StatLabel
              expandable={false}
              expanded={false}
              onToggle={null}
              label={<span>{formatPAN(panStat.panNumber)} <span style={{ fontWeight: 400 }}>{formatName(panStat.panName)}</span></span>}
              // subLabel={`${panStats?.length} PANs`}
              subLabel={`${overallStats.amcsCount} amcs · ${overallStats.fundsCount} funds · ${overallStats.foliosCount} folios`}
              onDetails={null}
            />
          </div>
          <StatsDataCells stats={panStat.stats} colStyles={colStyles} showRedeemed={showRedeemed} />
        </div>
      </div>,
    );
  });

  categoryStats.forEach((categoryStat) => {
    const catKey = categoryStat.category;
    const catExpanded = expandedCategories.has(catKey);

    if (showCategory) {
      rows.push(
        <div key={`cat-${catKey}`} className="stats-table-row stats-level-category" style={{}}>
          {bar(categoryStat.stats)}
          <div className="stats-row-main" style={{ ...rowStyle }}>
            <div className="stats-row-label" style={{ ...labelColStyle, _backgroundColor: '#fafafa' }}>
              <StatLabel
                expandable={(showFund || showFundPan || showFolio)}
                expanded={catExpanded}
                onToggle={() => toggleSet(setExpandedCategories, catKey)}
                label={<span style={{ fontWeight: 600 }}>{categoryStat.name}</span>}
                subLabel={`${categoryStat.stats.amcsCount} amcs · ${categoryStat.stats.fundsCount} funds · ${categoryStat.stats.foliosCount} folios`}
                onDetails={showModal ? () => showModal(<CategoryDetails category={categoryStat} fundStats={fundStats} fundsList={fundsList} fundsMaster={fundsMaster} benchmarks={benchmarks} />) : null}
              />
            </div>
            <StatsDataCells stats={categoryStat.stats} colStyles={colStyles} showRedeemed={showRedeemed} />
          </div>
        </div>,
      );
    }

    // Funds unlocked: categories hidden (no gate) OR this category is expanded
    const fundsUnlocked = !showCategory || catExpanded;

    categoryStat.funds?.forEach((fundStat) => {
      if (!fundStat) return;
      const fundExpanded = expandedFunds.has(fundStat.isin);
      const fundIndent = (showCategory ? INDENT : 0);

      // Pans unlocked: funds hidden (no gate) OR this fund is expanded
      const pansUnlocked = fundsUnlocked && (!showFund || fundExpanded);

      if (showFund && fundsUnlocked) {
        rows.push(
          <div key={`fund-${fundStat.isin}-${catKey}`} className="stats-table-row stats-level-fund" style={{_backgroundColor: '#f4f4f4', _borderBottom: '1px solid #ccc'}}>
            {bar(fundStat.stats)}
            <div className="stats-row-main" style={{ ...rowStyle }}>
              <div className="stats-row-label" style={{ ...labelColStyle, marginLeft: fundIndent, _backgroundColor: '#f4f4f4' }}>
                <StatLabel
                  expandable={(showFundPan || showFolio)}
                  expanded={fundExpanded}
                  onToggle={() => toggleSet(setExpandedFunds, fundStat.isin)}
                  label={<span style={{fontWeight: 'bold'}}>{formatFundName(fundStat.schemeName)}</span>}
                  subLabel={`${fundStat.pans?.length} pans · ${fundStat.stats.foliosCount} folios · ${formatNumber(fundStat.stats.currentUnits, 3)} units · ${formatNumber(fundStat.nav.latestNav)} @ ${formatDate(fundStat.nav.latestNavDate)}`}
                  onDetails={showModal ? () => showModal(<FundDetails fund={fundStat} fundsMaster={fundsMaster} benchmarks={benchmarks} />) : null}
                />
              </div>
              <StatsDataCells stats={fundStat.stats} colStyles={colStyles} showRedeemed={showRedeemed} />
            </div>
          </div>,
        );
      }

      fundStat.pans?.forEach((panStat) => {
        const panKey = `${fundStat.isin}-${panStat.panNumber}`;
        const panExpanded = expandedFundPans.has(panKey);

        // Folios unlocked: pans hidden (no gate) OR this pan is expanded
        const foliosUnlocked = pansUnlocked && (!showFundPan || panExpanded);

        if (showFundPan && pansUnlocked) rows.push(
          <div key={`pan-${catKey}-${panKey}`} className="stats-table-row stats-level-fund-pan" style={{ _borderBottom: '1px solid #ccc' }}>
            <div className="stats-row-main" style={{ ...rowStyle }}>
              <div className="stats-row-label" style={{ ...labelColStyle, _backgroundColor: '#f4f4f4', marginLeft: fundIndent + INDENT }}>
                <StatLabel
                  expandable={showFolio}
                  expanded={panExpanded}
                  onToggle={() => toggleSet(setExpandedFundPans, panKey)}
                  label={<span style={{ fontWeight: 'bold' }}>{formatPAN(panStat.panNumber)} {formatName(panStat.panName)}</span>}
                  subLabel={`${panStat.stats.foliosCount} folios · ${formatNumber(panStat.stats.currentUnits, 3)} units · ${formatFundName(panStat.schemeName)}`}
                  onDetails={null}
                />
              </div>
              <StatsDataCells stats={panStat.stats} colStyles={colStyles} showRedeemed={showRedeemed} />
            </div>
          </div>,
        );

        if (showFolio && foliosUnlocked) {
          panStat.folios?.forEach((folio) => {
            rows.push(
              <div key={`folio-${catKey}-${fundStat.isin}-${folio.folioNumber}`} className="stats-table-row stats-level-folio" style={{ ...rowStyle, _borderBottom: '1px solid #ccc', color: '#555' }}>
                <div className="stats-row-main" style={{ ...labelColStyle, paddingLeft: 10, _background: '#f4f4f4', marginLeft: fundIndent + INDENT * 2, fontSize: 12 }}>
                  <div className="stats-row-label">
                    <StatLabel
                      expandable={false}
                      expanded={false}
                      onToggle={null}
                      label={<span style={{fontWeight: 'bold'}}>{folio.folioNumber}</span>}
                      subLabel={`${formatNumber(folio.stats.currentUnits, 3)} units · ${formatPAN(panStat.panNumber)} · ${formatFundName(panStat.schemeName)}`}
                      onDetails={null}
                    />
                  </div>
                </div>
                <StatsDataCells stats={folio.stats} colStyles={colStyles} showRedeemed={showRedeemed} />
              </div>,
            );
          });
        }
      });
    });
  });

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        <label style={{ ...chipStyle, ...(showPan ? chipActiveStyle : {}) }}>
          <input type="checkbox" checked={showPan} onChange={e => setShowPan(e.target.checked)} style={{ display: 'none' }} />
          PAN
        </label>
        <label style={{ ...chipStyle, ...(showCategory ? chipActiveStyle : {}) }}>
          <input type="checkbox" checked={showCategory} onChange={e => setShowCategory(e.target.checked)} style={{ display: 'none' }} />
          Category
        </label>
        <label style={{ ...chipStyle, ...(showFund ? chipActiveStyle : {}) }}>
          <input type="checkbox" checked={showFund} onChange={e => setShowFund(e.target.checked)} style={{ display: 'none' }} />
          Fund
        </label>
        <label style={{ ...chipStyle, ...(showFundPan ? chipActiveStyle : {}) }}>
          <input type="checkbox" checked={showFundPan} onChange={e => setShowFundPan(e.target.checked)} style={{ display: 'none' }} />
          Fund PAN
        </label>
        <label style={{ ...chipStyle, ...(showFolio ? chipActiveStyle : {}) }}>
          <input type="checkbox" checked={showFolio} onChange={e => setShowFolio(e.target.checked)} style={{ display: 'none' }} />
          Folio
        </label>
        <label style={{ ...chipStyle, ...(showBars ? chipActiveStyle : {}) }}>
          <input type="checkbox" checked={showBars} onChange={e => setShowBars(e.target.checked)} style={{ display: 'none' }} />
          Bars
        </label>
        <label style={{ ...chipStyle, ...(showRedeemed ? chipActiveStyle : {}) }}>
          <input type="checkbox" checked={showRedeemed} onChange={e => setShowRedeemed(e.target.checked)} style={{ display: 'none' }} />
          Redeemed
        </label>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        {(() => {
          const allCatKeys = categoryStats.map(c => c.category);
          const allFundIsins = [...new Set(categoryStats.flatMap(c => c.funds?.map(f => f?.isin).filter(Boolean) ?? []))];
          const allPanKeys = categoryStats.flatMap(c => c.funds?.flatMap(f => f?.pans?.map(p => `${f.isin}-${p.panNumber}`) ?? []) ?? []);
          const allCatsExpanded = allCatKeys.length > 0 && allCatKeys.every(k => expandedCategories.has(k));
          const allFundsExpanded = allFundIsins.length > 0 && allFundIsins.every(k => expandedFunds.has(k));
          const allPansExpanded = allPanKeys.length > 0 && allPanKeys.every(k => expandedFundPans.has(k));
          const toggleBtnStyle = {
            ...chipStyle,
            // background: 'none',
            gap: 3,
          };
          return (<>
            <span style={{ borderLeft: '1px solid #ccc', margin: '0 2px' }} />
            {showPan && (
              <button onClick={() => setOverallExpanded(v => !v)} style={toggleBtnStyle}>
                <span style={{ fontSize: 10 }}>{overallExpanded ? <Icon name="arrowDown" size={10} /> : <Icon name="arrowRight" size={10} />}</span> Overall
              </button>
            )}
            {showCategory && (
              <button onClick={() => setExpandedCategories(allCatsExpanded ? new Set() : new Set(allCatKeys))} style={toggleBtnStyle}>
                <span style={{ fontSize: 10 }}>{allCatsExpanded ? <Icon name="arrowDown" size={10} /> : <Icon name="arrowRight" size={10} />}</span> Categories
              </button>
            )}
            {showFund && (
              <button onClick={() => setExpandedFunds(allFundsExpanded ? new Set() : new Set(allFundIsins))} style={toggleBtnStyle}>
                <span style={{ fontSize: 10 }}>{allFundsExpanded ? <Icon name="arrowDown" size={10} /> : <Icon name="arrowRight" size={10} />}</span> Funds
              </button>
            )}
            {showFundPan && (
              <button onClick={() => setExpandedFundPans(allPansExpanded ? new Set() : new Set(allPanKeys))} style={toggleBtnStyle}>
                <span style={{ fontSize: 10 }}>{allPansExpanded ? <Icon name="arrowDown" size={10} /> : <Icon name="arrowRight" size={10} />}</span> Fund PANs
              </button>
            )}
          </>);
        })()}
      </div>

      <div className="stats-table" style={{ overflowX: 'auto', fontSize: 13 }}>
        {/* Header row */}
        <div className="stats-table-header" style={{ display: 'flex', alignItems: 'flex-end', borderBottom: '2px solid #ddd', _backgroundColor: '#f0f0f0', padding: '2px 0' }}>
          <div style={{ flex: 1, padding: '4px 6px', fontWeight: 600 }} />
          <div style={{ ...headerCellStyle, width: COL_W.value}}>Value<div className="sml">Invested</div></div>
          <div style={{ ...headerCellStyle, width: COL_W.returns }}>Returns<div className="sml">%</div></div>
          <div style={{ ...headerCellStyle, width: COL_W.xirr }}>XIRR<div className="sml">&nbsp;</div></div>
          {showRedeemed && <div style={{ ...headerCellStyle, width: COL_W.returns }}>Redeemed<div className="sml">%</div></div>}
          <div style={{ ...headerCellStyle, width: COL_W.change }}>1D Change<div className="sml">%</div></div>
          <div style={{ ...headerCellStyle, width: COL_W.sip }}>SIP<div className="sml">count</div></div>
          <div style={{ ...headerCellStyle, width: COL_W.share }}>Share</div>
        </div>
        {/* Data rows */}
        <div className="stats-table-body">
          {rows}
        </div>
      </div>
    </div>
  );
}


// #region CategoryDetails
function CategoryDetails({ category, fundStats, fundsList, fundsMaster, benchmarks }) {
  const [peerFunds, setPeerFunds] = useState([]);
  const [exitPeerOnFundExit, setExitPeerOnFundExit] = useState(false);
  const [peer, setPeer] = useState(null);
  const [benchmark, setBenchmark] = useState(CATEGORY_BENCHMARKS[category.category]?.[0] ?? '');

  console.log('CATEGORY:', category);
  const categoryFolios = category.folios;

  // const categoryTimelineData = expanded ? useMemo(() => calculatePerformanceGraphV3({ folios: categoryFolios, navMap, name: 'category:'+category.category }), []) : [];
  const categoryTimelineData = useMemo(() => {
    const navMap = fundsList.reduce((acc, fund) => ({ ...acc, [fund.isin]: fund.nav.navs }), {});
    return calculatePerformanceGraphV3({ folios: categoryFolios, navMap, name: 'category:'+category.category });
  }, [category.category, categoryFolios, fundsList]);
  // const categoryTimelineData = [];

  const peerTimelineData = useMemo(() => {
    // Peer comparison: folios keep their isin key, but the value is mapped to the peer's NAV data
    if (peer) {
      const peerNavMap = fundsList.reduce((acc, fund) => ({ ...acc, [fund.isin]: peer.nav.navs ?? []}), {});
      return calculatePerformanceGraphV3({ folios: categoryFolios, navMap: peerNavMap, name: 'category:'+category.category });
    }
    return [];
  }, [peer]); // eslint-disable-line react-hooks/exhaustive-deps


  const benchmarkTimelineData = useMemo(() => {
    // Benchmark comparison: folios keep their isin key, but the value is mapped to the benchmark's NAV data
    if (benchmark) {
      const benchmarkNavMap = fundsList.reduce((acc, fund) => ({ ...acc, [fund.isin]: benchmarks[benchmark]?.nav?.navs ?? []}), {});
      return calculatePerformanceGraphV3({ folios: categoryFolios, navMap: benchmarkNavMap, name: 'benchmark:'+benchmark });
    }
    return [];
  }, [benchmark]); // eslint-disable-line react-hooks/exhaustive-deps



  async function handleComparePeers() {
    // setMessage('Comparing with peers...');
    const peerStats = await peerComparison({ category, folios: categoryFolios, fundsMaster, exitPeerOnFundExit });
    setPeerFunds(peerStats);
    // setMessage(null);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    handleComparePeers();
  }, [category]);

  return (<>
    <div>
      <h2>{category.category}</h2>
      {/* {message && <div style={{}}>{message}</div>} */}
      <StatsTable stats={category.stats} />

      {keyVal('SIPs', category.stats.sipCount)}
      {keyVal('SIP Amount', <Amt val={category.stats.sipAmount} dec={0} curr />)}
      {keyVal('Funds', category.stats.fundsCount)}
      {keyVal('AMCs', category.stats.amcsCount)}
      {keyVal('Folios', category.stats.foliosCount)}
      {keyVal('Invested Share', <Pct val={category.stats.currentInvestedShare} />)}
      {keyVal('Value Share', <Pct val={category.stats.currentValueShare} />)}
      {keyVal('P&L Share', <Pct val={category.stats.currentReturnsShare} />)}
      {category.fundSchemes.map((fund, j) => {
        const fundItem = fundStats?.find(f => f.isin === fund.isin);
        return <div key={j}>- {fund.schemeName} (val: <Amt val={fundItem?.stats?.currentValue} />) (sip: <Amt val={fundItem?.stats?.sipAmount} dec={0} curr />)</div>;
      })}


      <PerformanceTimeline baseName={category.name} baseTimelineData={categoryTimelineData} benchmarkTimelineData={benchmarkTimelineData} peerName={peer?.schemeName} peerTimelineData={peerTimelineData} title="" benchmark={benchmark} setBenchmark={setBenchmark} benchmarks={benchmarks} isReady={true} />

      <details open>
        <summary>Peers <button onClick={handleComparePeers}>compare</button></summary>
        <label>
          <input type="checkbox" checked={exitPeerOnFundExit} onChange={(e) => setExitPeerOnFundExit(e.target.checked)} />
          <span>Exit peer fund when exiting fund</span>
        </label>

        <div>Peers: {peerFunds.length}</div>
        <PeerTable base={category} peerFunds={peerFunds} fundsToHighlight={[...category.funds.map(f => f.schemeCode)]} peer={peer} setPeer={setPeer} />
      </details>

      {/* <DebugObj obj={{ ...category, stats: { ...category.stats } }} style={{}} /> */}
    </div>

  </>);
}
// #endregion CategoryDetails

// #region FundDetails
function FundDetails({ fund, fundsMaster, benchmarks }) {
  const [peerFunds, setPeerFunds] = useState([]);
  const [peer, setPeer] = useState(null);
  const [exitPeerOnFundExit, setExitPeerOnFundExit] = useState(false);
  const [benchmark, setBenchmark] = useState(CATEGORY_BENCHMARKS[fund.category]?.[0] ?? '');

  console.log('FUND:', fund);
  const fundFolios = fund.folios;

  const fundTimelineData = useMemo(() => {
    const navMap = { [fund.isin]: fund.nav.navs };
    return calculatePerformanceGraphV3({ folios: fund.folios, navMap, name: 'fund:'+fund.schemeName });
  }, [fund]);
  // const fundTimelineData = calculatePerformanceGraphV3({ folios: fundFolios, navMap, name: 'fund:'+fund.schemeName });

  const peerTimelineData = useMemo(() => {
    // Peer comparison: folios keep their isin key, but the value is mapped to the peer's NAV data
    if (peer) {
      console.log(peer);
      const navMap = { [fund.isin]: peer.nav.navs };
      return calculatePerformanceGraphV3({ folios: fundFolios, navMap, name: 'fund:'+fund.schemeName });
    }
    return [];
  }, [peer]); // eslint-disable-line react-hooks/exhaustive-deps

  const benchmarkTimelineData = useMemo(() => {
    // Benchmark comparison: folios keep their isin key, but the value is mapped to the benchmark's NAV data
    if (benchmark) {
      const benchmarkNavMap = { [fund.isin]: benchmarks[benchmark]?.nav?.navs };
      return calculatePerformanceGraphV3({ folios: fundFolios, navMap: benchmarkNavMap, name: 'benchmark:'+benchmark });
    }
    return [];
  }, [benchmark]); // eslint-disable-line react-hooks/exhaustive-deps


  async function handleComparePeers() {
    // setMessage('Comparing with peers...');
    const peerStats = await peerComparison({ fund, folios: fundFolios, fundsMaster, exitPeerOnFundExit });
    setPeerFunds(peerStats);
    // setMessage(null);
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    handleComparePeers();
  }, [fund]);

  // const data = useContext(PortfolioContext);
  // console.log('>>>>>>>', data);

  return (<>
    <h2>{fund.schemeName}</h2>
    <StatsTable stats={fund.stats} />

    <div>
      {keyVal('Category', fund.category)}
      {keyVal('ISIN', fund.isin)}
      {keyVal('Scheme Code', fund.schemeCode)}

      {keyVal('SIPs', fund.stats.sipCount)}
      {keyVal('SIP Amount', <Amt val={fund.stats.sipAmount} dec={0} curr />)}
      {keyVal('Folios', fund.stats.foliosCount)}
      {keyVal('Invested Share', <Pct val={fund.stats.currentInvestedShare} />)}
      {keyVal('Value Share', <Pct val={fund.stats.currentValueShare} />)}
      {keyVal('P&L Share', <Pct val={fund.stats.currentReturnsShare} />)}
      {keyVal('NAV', formatNumber(fund.nav.latestNav, 3) + ' @ ' + formatDate(fund.nav.latestNavDate))}
      {keyVal('Units', formatNumber(fund.stats.currentUnits, 3))}
      <strong>SIPs</strong>
      {fund.stats?.sips?.map(sip => (<div>- <Amt val={sip.amount} /> @ {sip.date} {formatPAN(sip.pan)} {sip.folio}</div>))}
    </div>
    {/* <DebugObj obj={{ ...fund, nav: 'REMOVED', stats: {...fund.stats, transactionsByType: 'REMOVED'}, pans: 'REMOVED' }} style={{}} /> */}


    <PerformanceTimeline baseName={fund.schemeName} baseTimelineData={fundTimelineData} benchmarkTimelineData={benchmarkTimelineData} peerName={peer?.schemeName} peerTimelineData={peerTimelineData} title="" benchmark={benchmark} setBenchmark={setBenchmark} benchmarks={benchmarks} isReady={true} />


    <details open>
      <summary>Peers <button onClick={handleComparePeers}>Compare</button></summary>

      {/* <label>
        <input type="checkbox" checked={exitPeerOnFundExit} onChange={(e) => setExitPeerOnFundExit(e.target.checked)} />
        <span>Exit peer fund when exiting fund</span>
      </label> */}

      <div>Peers: {peerFunds.length}</div>
      <PeerTable base={fund} peerFunds={peerFunds} fundsToHighlight={[fund.schemeCode]} peer={peer} setPeer={setPeer} />
    </details>

    <Expandable summary={<><Icon name="transactions" /><strong>Transactions</strong></>} open={false}>
      <TransactionsList folios={fundFolios}/>
    </Expandable>

    <Expandable summary={<><Icon name="redemptions" /><strong>Redemptions</strong></>} open={false}>
      <RedemptionsList folios={fundFolios}/>
    </Expandable>

    <Expandable summary={<><Icon name="holdings" /><strong>Holdings</strong></>} open={false}>
      <HoldingsList folios={fundFolios}/>
    </Expandable>


    <div>
      {/* PAN */}
      <h3>PANs</h3>
      {fund.pans.map((pan, j) => {
        return (
          <details style={{ marginLeft: '20px' }} key={j}>
            <summary><strong>{formatName(pan.panName)} ({formatPAN(pan.panNumber)})</strong>(<Amt val={pan.stats.currentValue} />) (SIP: <Amt val={pan.stats.sipAmount} />)</summary>
            <div>
              <StatsTable stats={pan.stats} />

              {keyVal('SIPs', pan.stats.sipCount)}
              {keyVal('SIP Amount', <Amt val={pan.stats.sipAmount} dec={0} curr />)}
              {keyVal('Folios', pan.stats.foliosCount)}
              {keyVal('Units', formatNumber(pan.stats.currentUnits, 3))}
              <strong>SIPs</strong>
              {pan.stats.sips?.map(sip => (<div>- <Amt val={sip.amount} /> @ {sip.date} {formatPAN(sip.pan)} {sip.folio}</div>))}
              {/* <DebugObj open={false} obj={{ ...pan, stats: {...pan.stats, transactionsByType: 'REMOVED'}, folios: 'REMOVED' }} style={{}} /> */}

              <div>
                {/* FOLIO */}
                <h3>Folios</h3>
                {pan.folios.map((folio, k) => {
                  return (
                    <details style={{ marginLeft: '20px' }} key={k}>
                      <summary><strong>{folio.folioNumber}</strong> (<Amt val={folio.stats.currentValue} />) (<Amt val={folio.stats.sipAmount} dec={0} curr />/{folio.stats.sipCount})</summary>
                      <div>
                        <div></div>
                        <StatsTable stats={folio.stats} />

                        {keyVal('SIPs', folio.stats.sipCount)}
                        {keyVal('SIP Amount', <Amt val={folio.stats.sipAmount} dec={0} curr />)}
                        {keyVal('Units', formatNumber(folio.stats.currentUnits, 3))}
                        <strong>SIPs</strong>
                        {folio.stats.sips?.map(sip => (<div>- <Amt val={sip.amount} /> @ {sip.date} {formatPAN(sip.pan)} {sip.folio}</div>))}
                        {/* <DebugObj open={false} obj={{ ...folio, stats: {...folio.stats, transactionsByType: 'REMOVED'}, transactions: 'REMOVED' }} style={{}} /> */}
                        <details style={{marginBottom: 10}}>
                          <summary><Icon name="transactions" /><strong>Transactions</strong></summary>
                          <TransactionsList folios={[folio]} />
                        </details>
                      </div>
                    </details>
                  );
                })}
              </div>
            </div>
          </details>
        );
      })}
    </div>
  </>);
}
// #endregion FundDetails



// #region SIPList
function SIPList({ folios }) {
  const sips = useMemo(() =>
    folios.reduce((acc, item) => {
      return [...acc, ...((item.sips?.list ?? []).map(s => ({
        ...s,
        schemeName: formatFundName(item.schemeName),
        folioNumber: item.folioNumber,
        pan: item.pan,
        category: item.category,
      })))];
    }, []).sort((a, b) => new Date(a.date) - new Date(b.date)),
  [folios]);

  const [groupBy,      setGroupBy]      = useState('category');
  const [showGroupAgg, setShowGroupAgg] = useState(true);
  const [collapsedGroups, setCollapsedGroups] = useState(null); // null = all collapsed (default)

  const GROUP_OPTIONS = [
    { value: 'none',     label: 'None' },
    { value: 'category', label: 'Category' },
    { value: 'fund',     label: 'Fund' },
    { value: 'pan',      label: 'PAN' },
  ];

  function getGroupKey(sip) {
    if (groupBy === 'category') return sip.category || '(Uncategorised)';
    if (groupBy === 'fund')     return sip.schemeName;
    if (groupBy === 'pan')      return formatPAN(sip.pan);
    return null;
  }

  const groupedSips = useMemo(() => {
    if (groupBy === 'none') return [{ key: null, rows: sips }];
    const map = new Map();
    for (const sip of sips) {
      const k = getGroupKey(sip);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(sip);
    }
    return [...map.entries()]
      .map(([key, rows]) => ({ key, rows }))
      .sort((a, b) => b.rows.reduce((s, r) => s + r.amount, 0) - a.rows.reduce((s, r) => s + r.amount, 0));
  }, [sips, groupBy]);

  const allGroupKeys = useMemo(() => groupedSips.map(g => g.key).filter(k => k !== null), [groupedSips]);
  // null means every group is collapsed; an empty Set means every group is expanded
  const allCollapsed = collapsedGroups === null || collapsedGroups.size === allGroupKeys.length;

  function toggleGroup(key) {
    setCollapsedGroups(prev => {
      // Materialise from null (all-collapsed) before toggling
      const base = prev ?? new Set(allGroupKeys);
      const next = new Set(base);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  const totalAmount = sips.reduce((acc, sip) => acc + sip.amount, 0);

  return (<>
    <div style={{ marginBottom: 6, fontSize: 12, color: '#888', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <span>Total: <Amt val={totalAmount} style={{ fontWeight: 'bold' }} /></span>
      <span>{sips.length} SIPs</span>
      <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        Group by&nbsp;
        <select value={groupBy} onChange={e => { setGroupBy(e.target.value); setCollapsedGroups(null); }} style={{ fontSize: 12 }}>
          {GROUP_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
      {groupBy !== 'none' && (<>
        <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <input type="checkbox" checked={showGroupAgg} onChange={e => setShowGroupAgg(e.target.checked)} />
          Show totals
        </label>
        <button
          onClick={() => setCollapsedGroups(allCollapsed ? new Set() : null)}
          style={{}}
        >
          {allCollapsed ? 'Expand all' : 'Collapse all'}
        </button>
      </>)}
    </div>
    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Folio/PAN</th>
          <th>Category</th>
          <th>Fund</th>
          <th style={{ textAlign: 'right' }}>Amount</th>
        </tr>
      </thead>
      <tbody>
        {groupedSips.map(({ key, rows }) => {
          const groupTotal = rows.reduce((acc, sip) => acc + sip.amount, 0);
          const collapsed  = key !== null && (collapsedGroups === null || collapsedGroups.has(key));
          return (
            <React.Fragment key={key ?? '__all'}>
              {key !== null && (
                <tr
                  style={{ _background: 'var(--color-bg-subtle, #f5f5f5)', fontWeight: 600, cursor: 'pointer', _userSelect: 'none' }}
                  onClick={() => toggleGroup(key)}
                >
                  <td colSpan={showGroupAgg ? 1 : 1} style={{ paddingLeft: 6 }}>
                    <span style={{ marginRight: 6, fontSize: 10 }}>{collapsed ? <Icon name="arrowRight" size={16} /> : <Icon name="arrowDown" size={16} />}</span>
                    {key} <span className="sml">({rows.length})</span>
                  </td>
                  <td />
                  <td />
                  <td />
                  {showGroupAgg && <td style={{ textAlign: 'right' }}><Amt val={groupTotal} /></td>}
                </tr>
              )}
              {!collapsed && rows.map((sip, i) => (
                <tr key={i}>
                  <td>{sip.date}</td>
                  <td><span className="sml">{formatPAN(sip.pan)} {sip.folio}</span></td>
                  <td>{sip.category}</td>
                  <td>
                    <div>{formatFundName(sip.schemeName)}</div>
                  </td>
                  <td style={{ textAlign: 'right' }}><Amt val={sip.amount} style={{ fontWeight: 'bold' }} /></td>
                </tr>
              ))}
            </React.Fragment>
          );
        })}
      </tbody>
    </table>
  </>);
}



// #region CapitalGainsList
function CapitalGainsList({ folios }) {
  // combine gains statements for all folios
  const gainsStatements = useMemo(() => {
    const flat = folios.reduce((acc, item) => {
      return [...acc, ...(item.gainsStatements.map(s => ({
        ...s,
        schemeName: item.schemeName,
        folioNumber: item.folioNumber,
        pan: item.pan,
        category: item.category,
      })))];
    }, []);
    return flat;
  }, [folios]);

  // group statements by FY and aggregate by fund and folio
  const gainsByFYMap = useMemo(() => {
    const map = {};
    Object.entries(Object.groupBy(gainsStatements, (item) => item.fy)).forEach(([fy, fyStatements]) => {
      map[fy] = {
        fy,
        fundFolios: {},
      };
      Object.entries(Object.groupBy(fyStatements, (item) => item.schemeName)).forEach(([schemeName, schemeStatements]) => {
        Object.entries(Object.groupBy(schemeStatements, (item) => item.folioNumber)).forEach(([folioNumber, fyFundFolioStatements]) => {
          let purchaseValue = 0;
          let purchaseAcquisitionValue = 0;
          let redemptionValue = 0;
          let stcg = 0;
          let ltcg = 0;
          let purchases = [];
          fyFundFolioStatements.forEach(s => {
            purchaseValue = roundOff(purchaseValue + s.purchaseValue);
            purchaseAcquisitionValue = roundOff(purchaseAcquisitionValue + s.purchaseAcquisitionValue);
            redemptionValue = roundOff(redemptionValue + s.redemptionValue);
            stcg = roundOff(stcg + s.stcg);
            ltcg = roundOff(ltcg + s.ltcg);
            s.purchases.forEach(p => purchases.push(p));
          });
          purchases.sort((a, b) => new Date(a.date) - new Date(b.date));
          map[fy].fundFolios[schemeName + ':' + folioNumber] = {
            fy, schemeName, folioNumber,
            purchaseValue, purchaseAcquisitionValue, redemptionValue, stcg, ltcg, purchases,
          };
        });
      });
    });
    return map;
  }, [gainsStatements]);

  const gainsByFY = Object.values(gainsByFYMap).sort((a, b) => b.fy.localeCompare(a.fy));

  const allFYKeys   = useMemo(() => gainsByFY.map(g => g.fy), [gainsByFY]);
  const allFundKeys = useMemo(() => gainsByFY.flatMap(({ fundFolios }) => Object.keys(fundFolios)), [gainsByFY]);

  const [collapsedFYs,   setCollapsedFYs]   = useState(new Set());
  const [collapsedFunds, setCollapsedFunds] = useState(new Set(allFundKeys));

  function toggleFY(fy) {
    setCollapsedFYs(prev => {
      const next = new Set(prev);
      next.has(fy) ? next.delete(fy) : next.add(fy);
      return next;
    });
  }

  function toggleFund(key) {
    setCollapsedFunds(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  const allFYsCollapsed   = collapsedFYs.size   === allFYKeys.length;
  const allFundsCollapsed = collapsedFunds.size  === allFundKeys.length;

  const flexRowStyle        = { display: 'flex', width: '100%', padding: 4, borderBottom: '1px solid #eee' };
  const flexHeaderCellStyle = { flex: 1 };
  const flexCellStyle       = { flex: 1 };
  const flexValueCellStyle  = { flex: 1, textAlign: 'right' };
  // const chevron = (collapsed) => collapsed ? '▶' : '▼';
  const chevron = (collapsed) => collapsed ? <Icon name="arrowRight" size={16} /> : <Icon name="arrowDown" size={16} />;

  return (<>
    <div>
      <div style={{ marginBottom: 6, fontSize: 12, color: '#888', display: 'flex', alignItems: 'center', gap: 10 }}>
        <span>{gainsStatements.length} statements</span>
        <button
          onClick={() => setCollapsedFYs(allFYsCollapsed ? new Set() : new Set(allFYKeys))}
          style={{}}
        >
          {allFYsCollapsed ? 'Expand all FYs' : 'Collapse all FYs'}
        </button>
        <button
          onClick={() => setCollapsedFunds(allFundsCollapsed ? new Set() : new Set(allFundKeys))}
          style={{}}
        >
          {allFundsCollapsed ? 'Expand all funds' : 'Collapse all funds'}
        </button>
      </div>

      <div className="cg-table" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 8, border: '1px solid #ccc', borderRadius: 4 }}>
        <div className="cg-row-header" style={{ ...flexRowStyle, _backgroundColor: '#f5f5f5', fontWeight: 'bold' }}>
          <div className="cg-header-cell" style={{ ...flexHeaderCellStyle }}>Fund</div>
          <div className="cg-header-cell" style={{ ...flexHeaderCellStyle }}>Dates</div>
          <div className="cg-header-cell" style={{ ...flexHeaderCellStyle, textAlign: 'right' }}>Purchase Value</div>
          <div className="cg-header-cell" style={{ ...flexHeaderCellStyle, textAlign: 'right' }}>Acquisition Value</div>
          <div className="cg-header-cell" style={{ ...flexHeaderCellStyle, textAlign: 'right' }}>Redemption Value</div>
          <div className="cg-header-cell" style={{ ...flexHeaderCellStyle, textAlign: 'right' }}>STCG</div>
          <div className="cg-header-cell" style={{ ...flexHeaderCellStyle, textAlign: 'right' }}>LTCG</div>
        </div>
        {gainsByFY.map(({ fy, fundFolios: fundFolioMap }) => {
          const rows = Object.values(fundFolioMap);
          const agg = rows.reduce((acc, s) => ({
            purchaseValue:            roundOff(acc.purchaseValue            + s.purchaseValue),
            purchaseAcquisitionValue: roundOff(acc.purchaseAcquisitionValue + s.purchaseAcquisitionValue),
            redemptionValue:          roundOff(acc.redemptionValue          + s.redemptionValue),
            stcg:                     roundOff(acc.stcg                     + s.stcg),
            ltcg:                     roundOff(acc.ltcg                     + s.ltcg),
          }), { purchaseValue: 0, purchaseAcquisitionValue: 0, redemptionValue: 0, stcg: 0, ltcg: 0 });
          const fyCollapsed = collapsedFYs.has(fy);
          return (
            <React.Fragment key={fy}>
              {/* FY header row with aggregates */}
              <div
                style={{ ...flexRowStyle, _backgroundColor: 'var(--color-bg-subtle, #f5f5f5)', fontWeight: '600', cursor: 'pointer', _userSelect: 'none' }}
                onClick={() => toggleFY(fy)}
              >
                <div style={flexCellStyle}>
                  <span style={{ marginRight: 6, fontSize: 10 }}>{chevron(fyCollapsed)}</span>
                  <span>{fy}</span> <span className="sml">({rows.length})</span>
                </div>
                <div style={flexCellStyle}></div>
                <div style={flexValueCellStyle}><Amt val={agg.purchaseValue} dec={0} /></div>
                <div style={flexValueCellStyle}><Amt val={agg.purchaseAcquisitionValue} dec={0} /></div>
                <div style={flexValueCellStyle}><Amt val={agg.redemptionValue} dec={0} /></div>
                <div style={flexValueCellStyle}><Amt val={agg.stcg} dec={2} /></div>
                <div style={flexValueCellStyle}><Amt val={agg.ltcg} dec={2} /></div>
              </div>
              {!fyCollapsed && rows.map((s) => {
                const fundKey = s.schemeName + ':' + s.folioNumber;
                const fundCollapsed = collapsedFunds.has(fundKey);
                return (
                  <React.Fragment key={fundKey}>
                    <div
                      className="cg-row cg-redemption"
                      style={{ ...flexRowStyle, cursor: s.purchases.length > 0 ? 'pointer' : 'default', _userSelect: 'none', fontWeight: '600' }}
                      onClick={() => s.purchases.length > 0 && toggleFund(fundKey)}
                    >
                      <div className="cg-cell" style={{ ...flexCellStyle, flex: 2 }}>
                        {s.purchases.length > 0 && (
                          <span style={{ marginRight: 6, fontSize: 10 }}>{chevron(fundCollapsed)}</span>
                        )}
                        <span style={{ fontWeight: '600' }}>{formatFundName(s.schemeName)}</span> <span className="sml">{s.folioNumber}</span>
                      </div>
                      <div className="cg-cell" style={{ ...flexValueCellStyle }}><Amt val={s.purchaseValue} dec={0} /></div>
                      <div className="cg-cell" style={{ ...flexValueCellStyle }}><Amt val={s.purchaseAcquisitionValue} dec={2} /></div>
                      <div className="cg-cell" style={{ ...flexValueCellStyle }}><Amt val={s.redemptionValue} dec={0} /></div>
                      <div className="cg-cell" style={{ ...flexValueCellStyle }}><Amt val={s.stcg} dec={0} /></div>
                      <div className="cg-cell" style={{ ...flexValueCellStyle }}><Amt val={s.ltcg} dec={0} /></div>
                    </div>
                    {!fundCollapsed && s.purchases.map((p, j) => (
                      <div key={j} className="cg-row cg-purchase" style={{ ...flexRowStyle, _background: '#f8f8f8' }}>
                        <div className="cg-cell" style={{ ...flexValueCellStyle, textAlign: 'left' }}>
                          <span className="sml">{p.units} units</span>
                        </div>
                        <div className="cg-cell" style={{ ...flexCellStyle }}>{formatDate(p.date)} - {formatDate(p.redemptionDate)}</div>
                        <div className="cg-cell" style={{ ...flexValueCellStyle }}><Amt val={p.value} dec={2} /></div>
                        <div className="cg-cell" style={{ ...flexValueCellStyle }}><Amt val={p.acquisitionValue} dec={2} /></div>
                        <div className="cg-cell" style={{ ...flexValueCellStyle }}><Amt val={p.redemptionValue} dec={2} /></div>
                        <div className="cg-cell" style={{ ...flexValueCellStyle }}>{p.stcg ? <Amt val={p.stcg} dec={2} /> : ''}</div>
                        <div className="cg-cell" style={{ ...flexValueCellStyle }}>{p.ltcg ? <Amt val={p.ltcg} dec={2} /> : ''}</div>
                      </div>
                    ))}
                  </React.Fragment>
                );
              })}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  </>);
}
// #endregion CapitalGainsList

// #region RedemptionsList
function RedemptionsList({ folios }) {
  const redemptions = useMemo(() => {
    const flat = folios.reduce((acc, item) => {
      return [...acc, ...(item.redemptions.map(t => ({
        ...t,
        schemeName: formatFundName(item.schemeName),
        // folioNumber: item.folioNumber,
        // pan: item.pan,
        // category: item.category,
      })))];
    }, []);
    return flat;
  }, [folios]);

  // Available options
  const allPans       = useMemo(() => [...new Set(redemptions.map(h => h.pan))].sort(), [redemptions]);
  const allCategories = useMemo(() => [...new Set(redemptions.map(h => h.category).filter(Boolean))].sort(), [redemptions]);
  const allFunds      = useMemo(() => [...new Set(redemptions.map(h => h.schemeName))].sort(), [redemptions]);
  const allFolios     = useMemo(() => [...new Set(redemptions.map(h => h.folioNumber))].sort(), [redemptions]);
  const dateMin       = useMemo(() => redemptions[0]?.date ?? '', [redemptions]);
  const dateMax       = useMemo(() => redemptions[redemptions.length - 1]?.date ?? '', [redemptions]);

  // Filter state
  const [selPans,       setSelPans]       = useState([]);
  const [selCategories, setSelCategories] = useState([]);
  const [selFunds,      setSelFunds]      = useState([]);
  const [selFolios,     setSelFolios]     = useState([]);
  const [startDate,     setStartDate]     = useState('');
  const [endDate,       setEndDate]       = useState('');
  const [minValue,      setMinValue]      = useState('');
  const [maxValue,      setMaxValue]      = useState('');
  const [sortOrder,     setSortOrder]     = useState('asc');
  const [groupBy,           setGroupBy]           = useState('none');
  const [showGroupAgg,      setShowGroupAgg]      = useState(true);
  const [expandedPurchases, setExpandedPurchases] = useState(new Set());

  function togglePurchase(key) {
    setExpandedPurchases(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  function toggle(setter, val) {
    setter(prev => prev.includes(val) ? prev.filter(v => v !== val) : [...prev, val]);
  }

  function clearFilters() {
    setSelPans([]); setSelCategories([]); setSelFunds([]); setSelFolios([]);
    setStartDate(''); setEndDate('');
    setMinValue(''); setMaxValue('');
    setSortOrder('asc');
  }

  function getGroupKey(r) {
    if (groupBy === 'fy') {
      return formatFinancialYear(r.date);
      // const d = new Date(r.date);
      // const y = d.getFullYear();
      // const m = d.getMonth(); // 0-indexed; April = 3
      // const fyStart = m >= 3 ? y : y - 1;
      // return `FY${String(fyStart).slice(2)}-${String(fyStart + 1).slice(2)}`;
    }
    if (groupBy === 'cy') {
      return String(new Date(r.date).getFullYear());
    }
    if (groupBy === 'fund')     return r.schemeName;
    if (groupBy === 'category') return r.category || '(Uncategorised)';
    return null;
  }

  const filteredRedemptions = useMemo(() => [...redemptions].sort((a, b) =>
    sortOrder === 'asc' ? new Date(a.date) - new Date(b.date) : new Date(b.date) - new Date(a.date),
  ).filter(h => {
    if (selPans.length       > 0 && !selPans.includes(h.pan))            return false;
    if (selCategories.length > 0 && !selCategories.includes(h.category)) return false;
    if (selFunds.length      > 0 && !selFunds.includes(h.schemeName))    return false;
    if (selFolios.length     > 0 && !selFolios.includes(h.folioNumber))  return false;
    if (startDate && h.date < startDate)                                  return false;
    if (endDate   && h.date > endDate)                                    return false;
    const totalVal = (h.currentValue ?? 0) + (h.redeemedValue ?? 0);
    if (minValue !== '' && totalVal < parseFloat(minValue))               return false;
    if (maxValue !== '' && totalVal > parseFloat(maxValue))               return false;
    return true;
  }), [redemptions, selPans, selCategories, selFunds, selFolios, startDate, endDate, minValue, maxValue, sortOrder]);

  const allPurchaseKeys     = useMemo(() => filteredRedemptions.filter(l => l.purchases?.length > 0).map(l => l.date + '|' + l.folioNumber + '|' + l.schemeName), [filteredRedemptions]);
  const allPurchasesExpanded = allPurchaseKeys.length > 0 && allPurchaseKeys.every(k => expandedPurchases.has(k));

  const groupedRedemptions = useMemo(() => {
    if (groupBy === 'none') return [{ key: null, rows: filteredRedemptions }];
    const map = new Map();
    for (const r of filteredRedemptions) {
      const k = getGroupKey(r);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    }
    return [...map.entries()].map(([key, rows]) => ({ key, rows }));
  }, [filteredRedemptions, groupBy]);

  function groupAgg(rows) {
    return rows.reduce((acc, r) => ({
      invested:  acc.invested  + (r.invested  ?? 0),
      value:     acc.value     + (r.value     ?? 0),
      returns:   acc.returns   + (r.returns   ?? 0),
      units:     acc.units     + (r.units     ?? 0),
    }), { invested: 0, value: 0, returns: 0, units: 0 });
  }

  const filterLabelStyle = { fontSize: 12, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' };
  const filterDropStyle  = { fontSize: 12, marginBottom: 4 };
  const filterBodyStyle  = { display: 'flex', flexDirection: 'column', gap: 3, padding: '4px 0 4px 12px', maxHeight: 200, overflowY: 'auto' };

  function filterSummary(label, sel, total) {
    return `${label}${sel.length > 0 ? ` (${sel.length}/${total})` : ''}`;
  }

  const GROUP_OPTIONS = [
    { value: 'none',     label: 'None' },
    { value: 'fy',       label: 'Financial Year' },
    { value: 'cy',       label: 'Calendar Year' },
    { value: 'fund',     label: 'Fund' },
    { value: 'category', label: 'Category' },
  ];

  return (
    <div>
      <details className="redemption-filters" style={{ marginBottom: 8 }}>
        <summary style={{ cursor: 'pointer', _userSelect: 'none' }}>
          Filters &nbsp;
          <button onClick={(e) => { e.preventDefault(); clearFilters(); }} style={{}}>Clear all</button>
        </summary>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '8px 0' }}>

          {/* PAN */}
          {allPans.length > 1 && (
            <details style={filterDropStyle}>
              <summary>{filterSummary('PAN', selPans, allPans.length)}</summary>
              <div style={filterBodyStyle}>
                {allPans.map(p => (
                  <label key={p} style={filterLabelStyle}>
                    <input type="checkbox" checked={selPans.includes(p)} onChange={() => toggle(setSelPans, p)} />
                    {formatPAN(p)}
                  </label>
                ))}
              </div>
            </details>
          )}

          {/* Category */}
          <details style={filterDropStyle}>
            <summary>{filterSummary('Category', selCategories, allCategories.length)}</summary>
            <div style={filterBodyStyle}>
              {allCategories.map(c => (
                <label key={c} style={filterLabelStyle}>
                  <input type="checkbox" checked={selCategories.includes(c)} onChange={() => toggle(setSelCategories, c)} />
                  {c}
                </label>
              ))}
            </div>
          </details>

          {/* Fund */}
          <details style={filterDropStyle}>
            <summary>{filterSummary('Fund', selFunds, allFunds.length)}</summary>
            <div style={{ ...filterBodyStyle, maxWidth: 280 }}>
              {allFunds.map(f => (
                <label key={f} style={filterLabelStyle}>
                  <input type="checkbox" checked={selFunds.includes(f)} onChange={() => toggle(setSelFunds, f)} />
                  {f}
                </label>
              ))}
            </div>
          </details>

          {/* Folio */}
          {allFolios.length > 1 && (
            <details style={filterDropStyle}>
              <summary>{filterSummary('Folio', selFolios, allFolios.length)}</summary>
              <div style={{ ...filterBodyStyle, maxWidth: 240 }}>
                {allFolios.map(f => (
                  <label key={f} style={filterLabelStyle}>
                    <input type="checkbox" checked={selFolios.includes(f)} onChange={() => toggle(setSelFolios, f)} />
                    {f}
                  </label>
                ))}
              </div>
            </details>
          )}

          {/* Date range */}
          <details style={filterDropStyle}>
            <summary>Date{(startDate || endDate) ? ` (${startDate || '…'} → ${endDate || '…'})` : ''}</summary>
            <div style={{ ...filterBodyStyle, gap: 6 }}>
              <label style={filterLabelStyle}>
                From&nbsp;
                <input type="date" value={startDate} min={dateMin} max={dateMax}
                  onChange={e => setStartDate(e.target.value)} style={{ fontSize: 12 }} />
              </label>
              <label style={filterLabelStyle}>
                To&nbsp;&nbsp;&nbsp;
                <input type="date" value={endDate} min={dateMin} max={dateMax}
                  onChange={e => setEndDate(e.target.value)} style={{ fontSize: 12 }} />
              </label>
            </div>
          </details>

          {/* Total value range */}
          <details style={filterDropStyle}>
            <summary>Total Value{(minValue || maxValue) ? ` (${minValue || '0'} – ${maxValue || '∞'})` : ''}</summary>
            <div style={{ ...filterBodyStyle, gap: 6 }}>
              <label style={filterLabelStyle}>
                Min&nbsp;
                <input type="number" value={minValue} placeholder="0"
                  onChange={e => setMinValue(e.target.value)} style={{ fontSize: 12, width: 90 }} />
              </label>
              <label style={filterLabelStyle}>
                Max&nbsp;
                <input type="number" value={maxValue} placeholder="any"
                  onChange={e => setMaxValue(e.target.value)} style={{ fontSize: 12, width: 90 }} />
              </label>
            </div>
          </details>

        </div>
      </details>

      <div style={{ marginBottom: 6, fontSize: 12, color: '#888', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span>{filteredRedemptions.length} / {redemptions.length} redemptions</span>
        <button onClick={() => setSortOrder(o => o === 'asc' ? 'desc' : 'asc')} style={{}}>
          Date {sortOrder === 'asc' ? '↑' : '↓'}
        </button>
        <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          Group by&nbsp;
          <select value={groupBy} onChange={e => setGroupBy(e.target.value)} style={{ fontSize: 12 }}>
            {GROUP_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        {groupBy !== 'none' && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input type="checkbox" checked={showGroupAgg} onChange={e => setShowGroupAgg(e.target.checked)} />
            Show totals
          </label>
        )}
        {allPurchaseKeys.length > 0 && (
          <button onClick={() => setExpandedPurchases(allPurchasesExpanded ? new Set() : new Set(allPurchaseKeys))} style={{}}>
            {allPurchasesExpanded ? 'Collapse Buys' : 'Expand Buys'}
          </button>
        )}
      </div>

      <table style={{width: '100%'}}>
        <thead>
          <tr>
            <th>Date</th>
            <th>Units</th>
            <th>Avg Buy NAV</th>
            <th>Sell NAV</th>
            <th>Purchase Price</th>
            <th>Redeem Value</th>
            <th>Returns</th>
            <th>XIRR</th>
            <th>Buys</th>
            <th>Fund</th>
            <th>Folio/PAN</th>
          </tr>
        </thead>
        <tbody>
          {groupedRedemptions.map(({ key, rows }) => {
            const agg = showGroupAgg && key !== null ? groupAgg(rows) : null;
            const returnsPerc = agg && agg.invested > 0 ? (agg.returns / agg.invested) * 100 : null;
            return (
              <React.Fragment key={key ?? '__all'}>
                {key !== null && (
                  <tr style={{ _background: 'var(--color-bg-subtle, #f5f5f5)', fontWeight: 600 }}>
                    <td colSpan={4} style={{ paddingLeft: 6 }}>{key}</td>
                    {agg ? (
                      <>
                        <td><Amt val={agg.invested} dec={2} /></td>
                        <td><Amt val={agg.value}    dec={2} /></td>
                        <td><Amt val={agg.returns}  dec={2} color /> (<Pct val={returnsPerc}  dec={0} color />)</td>
                        <td colSpan={4} />
                      </>
                    ) : (
                      <td colSpan={9} />
                    )}
                  </tr>
                )}
                {rows.map((l, i) => {
                  const itemKey = l.date + '|' + l.folioNumber + '|' + l.schemeName;
                  const hasPurchases = l.purchases?.length > 0;
                  const expanded = expandedPurchases.has(itemKey);
                  return (
                    <React.Fragment key={i}>
                      <tr
                        style={{ cursor: hasPurchases ? 'pointer' : 'default', _userSelect: 'none' }}
                        onClick={() => hasPurchases && togglePurchase(itemKey)}
                      >
                        <td>
                          {hasPurchases && <span style={{ marginRight: 4, fontSize: 10 }}>{expanded ? <Icon name="arrowDown" size={16} /> : <Icon name="arrowRight" size={16} />}</span>}
                          {formatDate(l.date)}
                        </td>
                        <td>{formatNumber(l.units, 3)}</td>
                        <td><Amt val={l.navAvg} dec={3} /></td>
                        <td><Amt val={l.nav} dec={3} /></td>
                        <td><Amt val={l.invested} dec={2} /></td>
                        <td><Amt val={l.value} dec={2} /></td>
                        <td><Amt val={l.returns} dec={2} color style={{fontWeight: 600}} /> (<Pct val={l.returnsPerc} dec={2} color style={{}} />)</td>
                        <td><Pct val={l.xirr} dec={2} color style={{fontWeight: 600}} /></td>
                        <td>{l.purchases.length}</td>
                        <td>{formatFundName(l.schemeName)}</td>
                        <td><span className="sml">{formatPAN(l.pan)} {l.folioNumber}</span></td>
                      </tr>
                      {expanded && l.purchases.map((p, j) => (
                        <tr key={j} style={{ _background: '#f8f8f8', fontSize: 12, color: '#555' }}>
                          <td style={{ paddingLeft: 20 }}>{formatDate(p.date)}</td>
                          <td>{formatNumber(p.units, 3)}</td>
                          <td><Amt val={p.nav} dec={3} /></td>
                          <td><Amt val={l.nav} dec={3} /></td>
                          <td><Amt val={p.invested} dec={2} /></td>
                          <td><Amt val={p.value} dec={2} /></td>
                          <td><Amt val={p.returns} dec={2} color /> (<Pct val={p.returnsPerc} dec={2} color />)</td>
                          <td />
                          <td />
                          <td />
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
// #endregion RedemptionsList


// #region HoldingsList
function HoldingsList({ folios }) {
  const holdings = useMemo(() => {
    const flat = folios.reduce((acc, item) => {
      return [...acc, ...(item.holdings.map(t => ({
        ...t,
        schemeName: formatFundName(item.schemeName),
        // folioNumber: item.folioNumber,
        // pan: item.pan,
        // category: item.category,
      })))];
    }, []);
    return flat;
  }, [folios]);

  // Available options
  const allPans       = useMemo(() => [...new Set(holdings.map(h => h.pan))].sort(), [holdings]);
  const allCategories = useMemo(() => [...new Set(holdings.map(h => h.category).filter(Boolean))].sort(), [holdings]);
  const allFunds      = useMemo(() => [...new Set(holdings.map(h => h.schemeName))].sort(), [holdings]);
  const allFolios     = useMemo(() => [...new Set(holdings.map(h => h.folioNumber))].sort(), [holdings]);
  const dateMin       = useMemo(() => holdings[0]?.date ?? '', [holdings]);
  const dateMax       = useMemo(() => holdings[holdings.length - 1]?.date ?? '', [holdings]);

  // Filter state
  const [selPans,       setSelPans]       = useState([]);
  const [selCategories, setSelCategories] = useState([]);
  const [selFunds,      setSelFunds]      = useState([]);
  const [selFolios,     setSelFolios]     = useState([]);
  const [startDate,     setStartDate]     = useState('');
  const [endDate,       setEndDate]       = useState('');
  const [minValue,      setMinValue]      = useState('');
  const [maxValue,      setMaxValue]      = useState('');
  const [holdingState,  setHoldingState]  = useState('all'); // 'all' | 'current' | 'redeemed'
  const [sortOrder,     setSortOrder]     = useState('asc');
  const [expandedSales, setExpandedSales] = useState(new Set());

  function toggleSale(key) {
    setExpandedSales(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  function toggle(setter, val) {
    setter(prev => prev.includes(val) ? prev.filter(v => v !== val) : [...prev, val]);
  }

  function clearFilters() {
    setSelPans([]); setSelCategories([]); setSelFunds([]); setSelFolios([]);
    setStartDate(''); setEndDate('');
    setMinValue(''); setMaxValue('');
    setHoldingState('all');
    setSortOrder('asc');
  }

  const filteredHoldings = useMemo(() => [...holdings].sort((a, b) =>
    sortOrder === 'asc' ? new Date(a.date) - new Date(b.date) : new Date(b.date) - new Date(a.date),
  ).filter(h => {
    if (selPans.length       > 0 && !selPans.includes(h.pan))            return false;
    if (selCategories.length > 0 && !selCategories.includes(h.category)) return false;
    if (selFunds.length      > 0 && !selFunds.includes(h.schemeName))    return false;
    if (selFolios.length     > 0 && !selFolios.includes(h.folioNumber))  return false;
    if (startDate && h.date < startDate)                                  return false;
    if (endDate   && h.date > endDate)                                    return false;
    const totalVal = (h.currentValue ?? 0) + (h.redeemedValue ?? 0);
    if (minValue !== '' && totalVal < parseFloat(minValue))               return false;
    if (maxValue !== '' && totalVal > parseFloat(maxValue))               return false;
    if (holdingState === 'current'  && !(h.currentValue  > 0))           return false;
    if (holdingState === 'redeemed' && !(h.currentValue <= 0))           return false;
    return true;
  }), [holdings, selPans, selCategories, selFunds, selFolios, startDate, endDate, minValue, maxValue, holdingState, sortOrder]);

  const allSaleKeys      = useMemo(() => filteredHoldings.filter(l => l.sales?.length > 0).map(l => l.date + '|' + l.folioNumber), [filteredHoldings]);
  const allSalesExpanded = allSaleKeys.length > 0 && allSaleKeys.every(k => expandedSales.has(k));

  const filterLabelStyle = { fontSize: 12, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' };
  const filterDropStyle  = { fontSize: 12, marginBottom: 4 };
  const filterBodyStyle  = { display: 'flex', flexDirection: 'column', gap: 3, padding: '4px 0 4px 12px', maxHeight: 200, overflowY: 'auto' };

  function filterSummary(label, sel, total) {
    return `${label}${sel.length > 0 ? ` (${sel.length}/${total})` : ''}`;
  }

  return (
    <div>
      <details className="holdings-filter" style={{ marginBottom: 8 }}>
        <summary style={{ cursor: 'pointer', _userSelect: 'none' }}>
          Filters &nbsp;
          <button onClick={(e) => { e.preventDefault(); clearFilters(); }} style={{}}>Clear all</button>
        </summary>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '8px 0' }}>

          {/* Holding state */}
          <details style={filterDropStyle}>
            <summary>State{holdingState !== 'all' ? ` (${holdingState})` : ''}</summary>
            <div style={{ ...filterBodyStyle, gap: 6 }}>
              {['all', 'current', 'redeemed'].map(s => (
                <label key={s} style={filterLabelStyle}>
                  <input type="radio" name="holdingState" value={s} checked={holdingState === s} onChange={() => setHoldingState(s)} />
                  {s}
                </label>
              ))}
            </div>
          </details>

          {/* PAN */}
          {allPans.length > 1 && (
            <details style={filterDropStyle}>
              <summary>{filterSummary('PAN', selPans, allPans.length)}</summary>
              <div style={filterBodyStyle}>
                {allPans.map(p => (
                  <label key={p} style={filterLabelStyle}>
                    <input type="checkbox" checked={selPans.includes(p)} onChange={() => toggle(setSelPans, p)} />
                    {formatPAN(p)}
                  </label>
                ))}
              </div>
            </details>
          )}

          {/* Category */}
          <details style={filterDropStyle}>
            <summary>{filterSummary('Category', selCategories, allCategories.length)}</summary>
            <div style={filterBodyStyle}>
              {allCategories.map(c => (
                <label key={c} style={filterLabelStyle}>
                  <input type="checkbox" checked={selCategories.includes(c)} onChange={() => toggle(setSelCategories, c)} />
                  {c}
                </label>
              ))}
            </div>
          </details>

          {/* Fund */}
          <details style={filterDropStyle}>
            <summary>{filterSummary('Fund', selFunds, allFunds.length)}</summary>
            <div style={{ ...filterBodyStyle, maxWidth: 280 }}>
              {allFunds.map(f => (
                <label key={f} style={filterLabelStyle}>
                  <input type="checkbox" checked={selFunds.includes(f)} onChange={() => toggle(setSelFunds, f)} />
                  {f}
                </label>
              ))}
            </div>
          </details>

          {/* Folio */}
          {allFolios.length > 1 && (
            <details style={filterDropStyle}>
              <summary>{filterSummary('Folio', selFolios, allFolios.length)}</summary>
              <div style={{ ...filterBodyStyle, maxWidth: 240 }}>
                {allFolios.map(f => (
                  <label key={f} style={filterLabelStyle}>
                    <input type="checkbox" checked={selFolios.includes(f)} onChange={() => toggle(setSelFolios, f)} />
                    {f}
                  </label>
                ))}
              </div>
            </details>
          )}

          {/* Date range */}
          <details style={filterDropStyle}>
            <summary>Date{(startDate || endDate) ? ` (${startDate || '…'} → ${endDate || '…'})` : ''}</summary>
            <div style={{ ...filterBodyStyle, gap: 6 }}>
              <label style={filterLabelStyle}>
                From&nbsp;
                <input type="date" value={startDate} min={dateMin} max={dateMax}
                  onChange={e => setStartDate(e.target.value)} style={{ fontSize: 12 }} />
              </label>
              <label style={filterLabelStyle}>
                To&nbsp;&nbsp;&nbsp;
                <input type="date" value={endDate} min={dateMin} max={dateMax}
                  onChange={e => setEndDate(e.target.value)} style={{ fontSize: 12 }} />
              </label>
            </div>
          </details>

          {/* Total value range */}
          <details style={filterDropStyle}>
            <summary>Total Value{(minValue || maxValue) ? ` (${minValue || '0'} – ${maxValue || '∞'})` : ''}</summary>
            <div style={{ ...filterBodyStyle, gap: 6 }}>
              <label style={filterLabelStyle}>
                Min&nbsp;
                <input type="number" value={minValue} placeholder="0"
                  onChange={e => setMinValue(e.target.value)} style={{ fontSize: 12, width: 90 }} />
              </label>
              <label style={filterLabelStyle}>
                Max&nbsp;
                <input type="number" value={maxValue} placeholder="any"
                  onChange={e => setMaxValue(e.target.value)} style={{ fontSize: 12, width: 90 }} />
              </label>
            </div>
          </details>

        </div>
      </details>

      <div style={{ marginBottom: 6, fontSize: 12, color: '#888', display: 'flex', alignItems: 'center', gap: 10 }}>
        <span>{filteredHoldings.length} / {holdings.length} holdings</span>
        <button onClick={() => setSortOrder(o => o === 'asc' ? 'desc' : 'asc')} style={{}}>
          Date {sortOrder === 'asc' ? '↑' : '↓'}
        </button>
        {allSaleKeys.length > 0 && (
          <button onClick={() => setExpandedSales(allSalesExpanded ? new Set() : new Set(allSaleKeys))} style={{}}>
            {allSalesExpanded ? 'Collapse Sales' : 'Expand Sales'}
          </button>
        )}
      </div>

      <table style={{width: '100%'}}>
        <thead>
          <tr>
            <th>Date</th>
            <th>Units</th>
            <th>NAV</th>
            <th>Invested</th>
            <th>Redeemed Inv</th>
            <th>Redeemed Val</th>
            <th>Redeemed Ret</th>
            <th>Current Inv</th>
            <th>Current Val</th>
            <th>Current Ret</th>
            <th>Sales</th>
            <th>Fund</th>
            <th>Folio/PAN</th>
          </tr>
        </thead>
        <tbody>
          {filteredHoldings.map((l, i) => {
            const itemKey = l.date + '|' + l.folioNumber;
            const hasSales = l.sales?.length > 0;
            const expanded = expandedSales.has(itemKey);
            return (
              <React.Fragment key={i}>
                <tr
                  style={{ cursor: hasSales ? 'pointer' : 'default', _userSelect: 'none' }}
                  onClick={() => hasSales && toggleSale(itemKey)}
                >
                  <td>
                    {hasSales && <span style={{ marginRight: 4, fontSize: 10 }}>{expanded ? <Icon name="arrowDown" size={16} /> : <Icon name="arrowRight" size={16} />}</span>}
                    {formatDate(l.date)}
                  </td>
                  <td>{formatNumber(l.units, 3)}</td>
                  <td><Amt val={l.nav} dec={2} /></td>
                  <td><Amt val={l.invested} dec={0} /></td>
                  <td><Amt val={l.redeemedInvestment} dec={2} /></td>
                  <td><Amt val={l.redeemedValue} dec={2} /></td>
                  <td><Amt val={l.redeemedReturns} dec={2} color style={{fontWeight: 600}} /> (<Pct val={l.redeemedReturnsPerc} dec={2} color />)</td>
                  <td><Amt val={l.currentInvested} dec={2} /></td>
                  <td><Amt val={l.currentValue} dec={2} /></td>
                  <td><Amt val={l.currentReturns} dec={2} color /> (<Pct val={l.currentReturnsPerc} dec={2} color />)</td>
                  <td>{hasSales && l.sales.length}</td>
                  <td>{l.schemeName}</td>
                  <td><span className="sml">{formatPAN(l.pan)} {l.folioNumber}</span></td>
                </tr>
                {expanded && l.sales.map((s, j) => (
                  <tr key={j} style={{ _background: '#f8f8f8', fontSize: 12, color: '#555' }}>
                    <td style={{ paddingLeft: 20 }}>{formatDate(s.date)}</td>
                    <td>{formatNumber(s.units, 3)}</td>
                    <td><Amt val={s.nav} dec={2} /></td>
                    <td></td>
                    <td><Amt val={s.invested} dec={2} /></td>
                    <td><Amt val={s.value} dec={2} /></td>
                    <td><Amt val={s.returns} dec={2} color style={{}} /> (<Pct val={s.returnsPerc} dec={2} color style={{}} />)</td>
                    <td></td>
                    <td></td>
                    <td></td>
                    <td></td>
                    <td></td>
                    <td></td>
                  </tr>
                ))}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
// #endregion HoldingsList


// #region TransactionsList
function TransactionsList({ folios }) {
  const transactions = useMemo(() =>
    folios.reduce((acc, item) => {
      return [...acc, ...(item.transactions.map(t => ({
        ...t,
        schemeName: item.schemeName,
        folioNumber: item.folioNumber,
        pan: item.pan,
        category: item.category,
      })))];
    }, []).sort((a, b) => new Date(a.date) - new Date(b.date)),
  [folios]);

  const [sortOrder, setSortOrder] = useState('desc');

  // Available options derived from data
  const allPans      = useMemo(() => [...new Set(transactions.map(t => t.pan))].sort(), [transactions]);
  const allTypes     = useMemo(() => [...new Set(transactions.map(t => t.type))].sort(), [transactions]);
  const allCategories = useMemo(() => [...new Set(transactions.map(t => t.category).filter(Boolean))].sort(), [transactions]);
  const allFunds     = useMemo(() => [...new Set(transactions.map(t => t.schemeName))].sort(), [transactions]);
  const allFolios    = useMemo(() => [...new Set(transactions.map(t => t.folioNumber))].sort(), [transactions]);
  const dateMin      = useMemo(() => transactions[0]?.date ?? '', [transactions]);
  const dateMax      = useMemo(() => transactions[transactions.length - 1]?.date ?? '', [transactions]);

  // Filter state
  const [selPans,       setSelPans]       = useState([]);
  const [selTypes,      setSelTypes]      = useState(['SIP', 'PURCHASE', 'REDEMPTION']);
  const [selCategories, setSelCategories] = useState([]);
  const [selFunds,      setSelFunds]      = useState([]);
  const [selFolios,     setSelFolios]     = useState([]);
  const [startDate,     setStartDate]     = useState('');
  const [endDate,       setEndDate]       = useState('');
  const [minAmount,     setMinAmount]     = useState('');
  const [maxAmount,     setMaxAmount]     = useState('');
  const [descSearch,    setDescSearch]    = useState('');
  const [groupBy,         setGroupBy]         = useState('none');
  const [collapsedGroups, setCollapsedGroups] = useState(null); // null = all collapsed

  function toggle(setter, val) {
    setter(prev => prev.includes(val) ? prev.filter(v => v !== val) : [...prev, val]);
  }

  function clearFilters() {
    setSelPans([]); setSelTypes([]); setSelCategories([]);
    setSelFunds([]); setSelFolios([]);
    setStartDate(''); setEndDate('');
    setMinAmount(''); setMaxAmount('');
    setDescSearch('');
  }

  const filteredTransactions = useMemo(() => {
    const sorted = [...transactions].sort((a, b) =>
      sortOrder === 'asc' ? new Date(a.date) - new Date(b.date) : new Date(b.date) - new Date(a.date),
    );
    return sorted.filter(txn => {
      if (selPans.length       > 0 && !selPans.includes(txn.pan))             return false;
      if (selTypes.length      > 0 && !selTypes.includes(txn.type))           return false;
      if (selCategories.length > 0 && !selCategories.includes(txn.category))  return false;
      if (selFunds.length      > 0 && !selFunds.includes(txn.schemeName))     return false;
      if (selFolios.length     > 0 && !selFolios.includes(txn.folioNumber))   return false;
      if (startDate && txn.date < startDate)                                   return false;
      if (endDate   && txn.date > endDate)                                     return false;
      if (minAmount !== '' && txn.amount < parseFloat(minAmount))              return false;
      if (maxAmount !== '' && txn.amount > parseFloat(maxAmount))              return false;
      if (descSearch && !txn.description?.toLowerCase().includes(descSearch.toLowerCase())) return false;
      return true;
    });
  }, [transactions, sortOrder, selPans, selTypes, selCategories, selFunds, selFolios, startDate, endDate, minAmount, maxAmount, descSearch]);

  function getGroupKey(t) {
    if (groupBy === 'fund')     return t.schemeName;
    if (groupBy === 'category') return t.category || '(Uncategorised)';
    if (groupBy === 'type')     return t.type;
    if (groupBy === 'month')    return t.date.substring(0, 7);
    if (groupBy === 'year')     return t.date.substring(0, 4);
    return null;
  }

  const groupedTransactions = useMemo(() => {
    if (groupBy === 'none') return [{ key: null, rows: filteredTransactions }];
    const map = new Map();
    for (const t of filteredTransactions) {
      const k = getGroupKey(t);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(t);
    }
    return [...map.entries()].map(([key, rows]) => ({ key, rows }));
  }, [filteredTransactions, groupBy]);

  const allGroupKeys = useMemo(() => groupedTransactions.map(g => g.key).filter(k => k !== null), [groupedTransactions]);
  const allCollapsed = collapsedGroups === null || collapsedGroups.size === allGroupKeys.length;

  function toggleGroup(key) {
    setCollapsedGroups(prev => {
      const base = prev ?? new Set(allGroupKeys);
      const next = new Set(base);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  const filterLabelStyle = { fontSize: 12, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' };
  const filterDropStyle  = { fontSize: 12, marginBottom: 4 };
  const filterBodyStyle  = { display: 'flex', flexDirection: 'column', gap: 3, padding: '4px 0 4px 12px', maxHeight: 200, overflowY: 'auto' };

  function filterSummary(label, sel, total) {
    return `${label}${sel.length > 0 ? ` (${sel.length}/${total})` : ''}`;
  }

  const typeSummary = useMemo(() =>
    allTypes.map(type => ({
      type,
      count: filteredTransactions.filter(t => t.type === type).length,
      amount: filteredTransactions.filter(t => t.type === type).reduce((s, t) => s + t.amount, 0),
    })).filter(r => r.count > 0),
  [filteredTransactions, allTypes]);

  return (
    <div>
      <details style={{ marginBottom: 8 }}>
        <summary style={{ cursor: 'pointer', _userSelect: 'none' }}>
          Filters &nbsp;
          <button onClick={(e) => { e.preventDefault(); clearFilters(); }} style={{}}>Clear all</button>
        </summary>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '8px 0' }}>

          {/* Type */}
          <details style={filterDropStyle}>
            <summary>{filterSummary('Type', selTypes, allTypes.length)}</summary>
            <div style={filterBodyStyle}>
              {allTypes.map(t => (
                <label key={t} style={filterLabelStyle}>
                  <input type="checkbox" checked={selTypes.includes(t)} onChange={() => toggle(setSelTypes, t)} />
                  {t}
                </label>
              ))}
            </div>
          </details>

          {/* PAN */}
          {allPans.length > 1 && (
            <details style={filterDropStyle}>
              <summary>{filterSummary('PAN', selPans, allPans.length)}</summary>
              <div style={filterBodyStyle}>
                {allPans.map(p => (
                  <label key={p} style={filterLabelStyle}>
                    <input type="checkbox" checked={selPans.includes(p)} onChange={() => toggle(setSelPans, p)} />
                    {formatPAN(p)}
                  </label>
                ))}
              </div>
            </details>
          )}

          {/* Category */}
          <details style={filterDropStyle}>
            <summary>{filterSummary('Category', selCategories, allCategories.length)}</summary>
            <div style={filterBodyStyle}>
              {allCategories.map(c => (
                <label key={c} style={filterLabelStyle}>
                  <input type="checkbox" checked={selCategories.includes(c)} onChange={() => toggle(setSelCategories, c)} />
                  {c}
                </label>
              ))}
            </div>
          </details>

          {/* Fund */}
          <details style={filterDropStyle}>
            <summary>{filterSummary('Fund', selFunds, allFunds.length)}</summary>
            <div style={{ ...filterBodyStyle, maxWidth: 280 }}>
              {allFunds.map(f => (
                <label key={f} style={filterLabelStyle}>
                  <input type="checkbox" checked={selFunds.includes(f)} onChange={() => toggle(setSelFunds, f)} />
                  {formatFundName(f)}
                </label>
              ))}
            </div>
          </details>

          {/* Folio */}
          {allFolios.length > 1 && (
            <details style={filterDropStyle}>
              <summary>{filterSummary('Folio', selFolios, allFolios.length)}</summary>
              <div style={{ ...filterBodyStyle, maxWidth: 240 }}>
                {allFolios.map(f => (
                  <label key={f} style={filterLabelStyle}>
                    <input type="checkbox" checked={selFolios.includes(f)} onChange={() => toggle(setSelFolios, f)} />
                    {f}
                  </label>
                ))}
              </div>
            </details>
          )}

          {/* Date range */}
          <details style={filterDropStyle}>
            <summary>Date{(startDate || endDate) ? ` (${startDate || '…'} → ${endDate || '…'})` : ''}</summary>
            <div style={{ ...filterBodyStyle, gap: 6 }}>
              <label style={filterLabelStyle}>
                From&nbsp;
                <input type="date" value={startDate} min={dateMin} max={dateMax}
                  onChange={e => setStartDate(e.target.value)} style={{ fontSize: 12 }} />
              </label>
              <label style={filterLabelStyle}>
                To&nbsp;&nbsp;&nbsp;
                <input type="date" value={endDate} min={dateMin} max={dateMax}
                  onChange={e => setEndDate(e.target.value)} style={{ fontSize: 12 }} />
              </label>
            </div>
          </details>

          {/* Amount range */}
          <details style={filterDropStyle}>
            <summary>Amount{(minAmount || maxAmount) ? ` (${minAmount || '0'} – ${maxAmount || '∞'})` : ''}</summary>
            <div style={{ ...filterBodyStyle, gap: 6 }}>
              <label style={filterLabelStyle}>
                Min&nbsp;
                <input type="number" value={minAmount} placeholder="0"
                  onChange={e => setMinAmount(e.target.value)} style={{ fontSize: 12, width: 90 }} />
              </label>
              <label style={filterLabelStyle}>
                Max&nbsp;
                <input type="number" value={maxAmount} placeholder="any"
                  onChange={e => setMaxAmount(e.target.value)} style={{ fontSize: 12, width: 90 }} />
              </label>
            </div>
          </details>

          {/* Description */}
          <details style={filterDropStyle}>
            <summary>Description{descSearch ? ` "${descSearch}"` : ''}</summary>
            <div style={{ padding: '4px 0 4px 12px' }}>
              <input type="search" value={descSearch} placeholder="Search description…"
                onChange={e => setDescSearch(e.target.value)} style={{ fontSize: 12, width: 200 }} />
            </div>
          </details>

        </div>
      </details>

      <div style={{ marginBottom: 6, fontSize: 12, color: '#888', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span>{filteredTransactions.length} / {transactions.length} transactions</span>
        <button onClick={() => setSortOrder(o => o === 'asc' ? 'desc' : 'asc')} style={{}}>
          Date {sortOrder === 'asc' ? '↑' : '↓'}
        </button>
        <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          Group by&nbsp;
          <select value={groupBy} onChange={e => { setGroupBy(e.target.value); setCollapsedGroups(null); }} style={{ fontSize: 12 }}>
            {[
              { value: 'none',     label: 'None' },
              { value: 'type',     label: 'Type' },
              { value: 'category', label: 'Category' },
              { value: 'fund',     label: 'Fund' },
              { value: 'month',    label: 'Month' },
              { value: 'year',     label: 'Year' },
            ].map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        {groupBy !== 'none' && allGroupKeys.length > 0 && (
          <button onClick={() => setCollapsedGroups(allCollapsed ? new Set() : null)} style={{}}>
            {allCollapsed ? 'Expand all' : 'Collapse all'}
          </button>
        )}
      </div>

      {/* Type summary */}
      <table style={{ fontSize: 12, marginBottom: 12, borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            {typeSummary.map(r => (
              <th key={r.type} style={{ padding: '2px 12px 2px 0', textAlign: 'left', color: '#888', fontWeight: 'normal' }}>{r.type}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {typeSummary.map(r => (
              <td key={r.type} style={{ padding: '0 12px 4px 0', fontWeight: 'bold' }}><Amt val={r.amount} dec={0} /></td>
            ))}
          </tr>
          <tr>
            {typeSummary.map(r => (
              <td key={r.type} style={{ padding: '0 12px 4px 0', color: '#888' }}>{r.count} txns</td>
            ))}
          </tr>
        </tbody>
      </table>

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Type</th>
            <th>Amount</th>
            <th>NAV</th>
            <th>Units</th>
            <th>Fund</th>
            <th>Folio/PAN</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>
          {groupedTransactions.map(({ key, rows }) => {
            const collapsed = key !== null && (collapsedGroups === null || collapsedGroups.has(key));
            const groupTotal = rows.reduce((s, t) => s + (t.amount ?? 0), 0);
            return (
              <React.Fragment key={key ?? '__all'}>
                {key !== null && (
                  <tr
                    style={{ _background: 'var(--color-bg-subtle, #f5f5f5)', fontWeight: 600, cursor: 'pointer', userSelect: 'none' }}
                    onClick={() => toggleGroup(key)}
                  >
                    <td colSpan={7} style={{ paddingLeft: 6 }}>
                      <span style={{ marginRight: 6, fontSize: 10 }}>{collapsed ? '▶' : '▼'}</span>
                      {key}
                      <span style={{ fontWeight: 400, color: '#888', fontSize: 11, marginLeft: 6 }}>({rows.length})</span>
                    </td>
                    <td style={{ textAlign: 'right' }}><Amt val={groupTotal} dec={0} /></td>
                  </tr>
                )}
                {!collapsed && rows.map((t, i) => (
                  <tr key={i}>
                    <td>{formatDate(t.date)}</td>
                    <td>{t.type}</td>
                    <td><Amt val={t.amount} dec={2} /></td>
                    <td><Amt val={t.nav} dec={2} /></td>
                    <td>{formatNumber(t.units, 3)}</td>
                    <td>{formatFundName(t.schemeName)}</td>
                    <td><span className="sml">{formatPAN(t.pan)} {t.folioNumber}</span></td>
                    <td>{t.description}</td>
                  </tr>
                ))}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
// #endregion TransactionsList




// #region StatsTable
function StatsTableV1({ stats }) {
  const cellStyle = {
    padding: '10px 30px 10px 30px',
  };

  return (<>
    <style>{`
    .market-value {
      font-weight: bold;
    }
    .returns {
      font-weight: bold;
    }
    .xirr {
      font-weight: bold;
    }
    `}</style>
    <table>
      <thead>
        <tr>
          <th></th>
          <th>Current</th>
          <th>Redeemed</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>1D Returns</td>
          <td style={cellStyle}>
            <div><Amt val={stats.dailyChange} dec={0} color /></div>
            <div><Pct val={stats.dailyChangePercentage} dec={2} color /></div>
          </td>
          <td style={cellStyle}></td>
          <td style={cellStyle}></td>
        </tr>
        <tr>
          <td>Value</td>
          <td style={cellStyle}><span className="market-value"><Amt val={stats.currentValue} dec={0} /></span></td>
          <td style={cellStyle}><span className="market-value"><Amt val={stats.redeemedValue} dec={0} /></span></td>
          <td style={cellStyle}><span className="market-value"><Amt val={stats.totalValue} dec={0} /></span></td>
        </tr>
        <tr>
          <td>Returns</td>
          <td style={cellStyle}>
            <div className="returns"><Amt val={stats.currentReturns} dec={0} color /></div>
            <div><Pct val={stats.currentReturnsPerc} dec={2} color /></div>
          </td>
          <td style={cellStyle}>
            <div className="returns"><Amt val={stats.redeemedReturns} dec={0} color /></div>
            <div><Pct val={stats.redeemedReturnsPerc} dec={2} color /></div>
          </td>
          <td style={cellStyle}>
            <div className="returns"><Amt val={stats.totalReturns} dec={0} color /></div>
            <div><Pct val={stats.totalReturnsPerc} dec={2} color /></div>
          </td>
        </tr>
        <tr>
          <td>XIRR</td>
          <td style={cellStyle}><span className="xirr"><Pct val={stats.currentXirr} dec={2} color /></span></td>
          <td style={cellStyle}><span className="xirr"><Pct val={stats.redeemedXirr} dec={2} color /></span></td>
          <td style={cellStyle}><span className="xirr"><Pct val={stats.totalXirr} dec={2} color /></span></td>
        </tr>
        <tr>
          <td>Invested</td>
          <td style={cellStyle}>
            <div><Amt val={stats.currentInvested} dec={0} /></div>
            <div><Amt val={stats.currentCost} dec={0} /></div>
          </td>
          <td style={cellStyle}>
            <div><Amt val={stats.redeemedInvestment} dec={0} /></div>
            <div><Amt val={stats.redeemedCost} dec={0} /></div>
          </td>
          <td style={cellStyle}>
            <div><Amt val={stats.totalInvested} dec={0} /></div>
            <div><Amt val={stats.totalCost} dec={0} /></div>
          </td>
        </tr>
      </tbody>
    </table>
  </>);
}





const Label = ({ children }) => (
  <div style={{ fontSize: 10, color: '#888', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>{children}</div>
);
const Chip = ({ val, dec = 2, size = 13, pad = '3px 10px' }) => {
  if (val == null) return null;
  const pos = val >= 0;
  return (
    <span style={{
      background:   pos ? 'rgba(52,211,153,0.15)' : 'rgba(248,113,113,0.15)',
      color:        pos ? '#34d399'               : '#f87171',
      borderRadius: 999, padding: pad, fontSize: size, fontWeight: 700,
    }}>
      {pos ? '+' : ''}{val.toFixed(dec)}%
    </span>
  );
};
function StatsTable({ stats }) {
  const cellStyle = {
    padding: '10px 30px 10px 30px',
  };

  return (<>
    <style>{`
    .market-value {
      font-weight: bold;
    }
    .returns {
      font-weight: bold;
    }
    .xirr {
      font-weight: bold;
    }
    `}</style>

    {(() => {
      const statCard = { display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' };
      return (<>
        <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap', alignItems: 'flex-end', padding: '4px 0 12px' }}>
          {/* Current Value */}
          <div style={statCard}>
            <Label>Current Value</Label>
            <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.1 }}><Amt val={stats.currentValue} dec={0} /></div>
            <div style={{ fontSize: 12, color: '#888', marginTop: 3 }}><Amt val={stats.currentInvested} dec={0} /> invested</div>
          </div>

          {/* Returns */}
          <div style={statCard}>
            <Label>Returns</Label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, lineHeight: 1.1 }}>
              <span style={{ fontSize: 24, fontWeight: 700 }}><Amt val={stats.currentReturns} dec={0} color /></span>
            </div>
            <div style={{ fontSize: 12, color: '#888', marginTop: 3 }}><Chip val={stats.currentReturnsPerc} size={13} pad="3px 11px" /></div>
          </div>

          {/* XIRR */}
          <div style={statCard}>
            <Label>XIRR</Label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, lineHeight: 1.1 }}>
              <span style={{ fontSize: 24, fontWeight: 700 }}><Pct val={stats.totalXirr} dec={0} color /></span>
            </div>
            {/* <Chip val={stats.totalXirr} size={22} pad="5px 16px" /> */}
            <div style={{ fontSize: 12, color: '#888', marginTop: 3 }}></div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap', alignItems: 'flex-end', padding: '4px 0 12px' }}>
          {/* 1D */}
          <div style={statCard}>
            <Label>1 Day Change</Label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, lineHeight: 1.1 }}>
              <span style={{ fontSize: 13 }}><Amt val={stats.dailyChange} dec={0} color /></span>
              <div style={{ fontSize: 12, color: '#888', marginTop: 3 }}><Chip val={stats.dailyChangePercentage} size={12} pad="2px 8px" /></div>
            </div>
          </div>
        </div>
      </>);
    })()}


    <hr />

    <table>
      <thead>
        <tr>
          <th></th>
          <th>Current</th>
          <th>Redeemed</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>1D Returns</td>
          <td style={cellStyle}>
            <div><Amt val={stats.dailyChange} dec={0} color /></div>
            <div><Pct val={stats.dailyChangePercentage} dec={2} color /></div>
          </td>
          <td style={cellStyle}></td>
          <td style={cellStyle}></td>
        </tr>
        <tr>
          <td>Value</td>
          <td style={cellStyle}><span className="market-value"><Amt val={stats.currentValue} dec={0} /></span></td>
          <td style={cellStyle}><span className="market-value"><Amt val={stats.redeemedValue} dec={0} /></span></td>
          <td style={cellStyle}><span className="market-value"><Amt val={stats.totalValue} dec={0} /></span></td>
        </tr>
        <tr>
          <td>Returns</td>
          <td style={cellStyle}>
            <div className="returns"><Amt val={stats.currentReturns} dec={0} color /></div>
            <div><Pct val={stats.currentReturnsPerc} dec={2} color /></div>
          </td>
          <td style={cellStyle}>
            <div className="returns"><Amt val={stats.redeemedReturns} dec={0} color /></div>
            <div><Pct val={stats.redeemedReturnsPerc} dec={2} color /></div>
          </td>
          <td style={cellStyle}>
            <div className="returns"><Amt val={stats.totalReturns} dec={0} color /></div>
            <div><Pct val={stats.totalReturnsPerc} dec={2} color /></div>
          </td>
        </tr>
        <tr>
          <td>XIRR</td>
          <td style={cellStyle}><span className="xirr"><Pct val={stats.currentXirr} dec={2} color /></span></td>
          <td style={cellStyle}><span className="xirr"><Pct val={stats.redeemedXirr} dec={2} color /></span></td>
          <td style={cellStyle}><span className="xirr"><Pct val={stats.totalXirr} dec={2} color /></span></td>
        </tr>
        <tr>
          <td>Invested</td>
          <td style={cellStyle}>
            <div><Amt val={stats.currentInvested} dec={0} /></div>
            <div><Amt val={stats.currentCost} dec={0} /></div>
          </td>
          <td style={cellStyle}>
            <div><Amt val={stats.redeemedInvestment} dec={0} /></div>
            <div><Amt val={stats.redeemedCost} dec={0} /></div>
          </td>
          <td style={cellStyle}>
            <div><Amt val={stats.totalInvested} dec={0} /></div>
            <div><Amt val={stats.totalCost} dec={0} /></div>
          </td>
        </tr>
      </tbody>
    </table>
  </>);
}
// #endregion StatsTable


// #region PeerTable
function PeerTable({ base, peerFunds = [], fundsToHighlight = [], peer, setPeer }) {
  // console.log(peerFunds);
  return (<>
    <table style={{ fontSize: 14 }}>
      <thead>
        <tr>
          <th>Rank</th>
          <th>Fund</th>
          <th>Age</th>

          <th>Returns<br />Diff</th>
          <th>Current<br />Value</th>
          <th>Unrealised<br />Returns</th>
          <th>Realised<br />Returns</th>
          <th>Total<br />Returns</th>
          <th>XIRR</th>
          {/* <th>Redeemed Val</th> */}
          {/* <th>Total Val</th> */}
          {/* <th>Units Bal</th> */}
          {/* <th>Curr NAV</th> */}
          <th>Cashflows</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>0</td>
          <td>Current</td>
          <td>{formatDate(base.stats.oldestNavDate)}</td>

          <td>-</td>
          <td><Amt val={base.stats.currentValue} dec={0} style={{fontWeight: 'bold'}} /></td>
          <td><Amt val={base.stats.currentReturns} dec={0} /></td>
          <td><Amt val={base.stats.redeemedReturns} dec={0} /></td>
          <td><Amt val={base.stats.totalReturns} dec={0} style={{fontWeight: 'bold'}} /></td>
          <td><Pct val={base.stats.xirr} style={{fontWeight: 'bold'}} /></td>
          {/* <td><Amt val={p.stats.redeemedValue} dec={0} /></td> */}
          {/* <td><Amt val={p.stats.totalValue} /></td> */}
          {/* <td>{formatNumber(p.stats.currentUnits, 3)}</td> */}
          {/* <td>{formatNumber(p.stats.latestNav, 3)}</td> */}
          <td></td>
        </tr>
        {peerFunds.map((p, i) => {
          return (<tr key={i}>
            <td>{i + 1}</td>
            <td onClick={() => setPeer(p)} style={{cursor: 'pointer', background: fundsToHighlight.includes(p.schemeCode) ? '#eaeaea' : undefined}}>
              <span>{(peer?.schemeCode === p.schemeCode) ? <strong>{p.schemeName}</strong> : p.schemeName}</span>
              {/* <span>{p.schemeName}</span> */}
            </td>
            <td>{formatDate(p.stats.oldestNavDate)}</td>

            <td><span style={{ fontWeight: p.stats.returnsDiff > 0 ? 'bold' : undefined}}><Amt val={p.stats.returnsDiff} dec={0} color /></span></td>
            <td><Amt val={p.stats.currentValue} dec={0} style={{fontWeight: 'bold'}} /></td>
            <td><Amt val={p.stats.currentReturns} dec={0} /></td>
            <td><Amt val={p.stats.redeemedReturns} dec={0} /></td>
            <td><Amt val={p.stats.totalReturns} dec={0} style={{fontWeight: 'bold'}} /></td>
            <td><Pct val={p.stats.xirr} style={{fontWeight: 'bold'}} /></td>
            {/* <td><Amt val={p.stats.redeemedValue} dec={0} /></td> */}
            {/* <td><Amt val={p.stats.totalValue} /></td> */}
            {/* <td>{formatNumber(p.stats.currentUnits, 3)}</td> */}
            {/* <td>{formatNumber(p.stats.latestNav, 3)}</td> */}
            <td>{p.stats.cashflowsCount}</td>
          </tr>);
        })}
      </tbody>
    </table>
  </>);
}
// #endregion PeerTable


// #region PerformanceTimeline
function PerformanceTimeline(props) {
  const { baseName, baseTimelineData, benchmarkTimelineData, peerName, peerTimelineData, benchmark, setBenchmark, benchmarks, isReady } = props;
  return (<>
    <label>Select Benchmark to compare against:<select onChange={(e) => setBenchmark(e.target.value)} value={benchmark} style={{ padding: 10, borderRadius: 5, margin: '8px' }}>
      <option value={''}>-</option>
      {Object.keys(benchmarks).map((benchmark, i) => {
        return <option key={i} value={benchmark}>{benchmark}</option>;
      })}
    </select>
    </label>
    <span>{!isReady && 'Calculating...'}</span>

    <PerformanceChart baseData={baseTimelineData} baseName={baseName} benchmarkData={benchmarkTimelineData} benchmarkName={benchmark} peerData={peerTimelineData} peerName={peerName} title="" />
  </>);
}
// #endregion PerformanceTimeline


// #region PortfolioPerformanceTimeline
function PortfolioPerformanceTimeline({ filteredFolios, funds, benchmarks }) {
  const [isReady, setIsReady] = useState(false);
  const [overallTimelineData, setOverallTimelineData] = useState([]);
  const [benchmarkTimelineData, setBenchmarkTimelineData] = useState([]);
  const [benchmark, setBenchmark] = useState('NIFTY_500');


  // const deferredFolios    = React.useDeferredValue(filteredFolios);
  // const isStale = deferredFolios !== filteredFolios;
  // const calculatePerformanceGraphV3Time = new Date();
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


  useEffect(() => {
    // workaround for slow calculation
    function refreshChartDate() {
      const navMap = funds.reduce((acc, fund) => ({ ...acc, [fund.isin]: fund.nav.navs }), {});
      const overallTimelineData_ = calculatePerformanceGraphV3({ folios: filteredFolios, navMap, name: 'total' });
      // TODO: allow custom benchmarks ?
      const benchmarkNavMap = funds.reduce((acc, fund) => ({ ...acc, [fund.isin]: benchmarks[benchmark]?.nav?.navs ?? []}), {});
      const benchmarkTimelineData_ = (!benchmark || !benchmarks[benchmark]) ? [] : calculatePerformanceGraphV3({ folios: filteredFolios, navMap: benchmarkNavMap, title: '', name: 'total' });

      // console.log('calculatePerformanceGraphV3', {overallTimelineData: overallTimelineData_, benchmarkTimelineData: benchmarkTimelineData_});
      return { overallTimelineData: overallTimelineData_, benchmarkTimelineData: benchmarkTimelineData_ };
    }

    let timer;
    async function delayRefresh() {
      setIsReady(false);
      timer = setTimeout(() => {
        const result = refreshChartDate();
        setOverallTimelineData(result.overallTimelineData);
        setBenchmarkTimelineData(result.benchmarkTimelineData);
        setIsReady(true);
      }, 50);
    }
    delayRefresh();

    return () => clearTimeout(timer);
  }, [benchmark, benchmarks, filteredFolios, funds]);


  return (<>
    <PerformanceTimeline baseTimelineData={overallTimelineData} baseName="Portfolio" benchmarkTimelineData={benchmarkTimelineData} title="" benchmark={benchmark} setBenchmark={setBenchmark} benchmarks={benchmarks} isReady={isReady} />
  </>);
}
// #endregion PortfolioPerformanceTimeline











export {
  PortfolioSummary,
  StatsTreeTable,
  // SummaryTable,
  // StatsRow,

  CategoryDetails,
  FundDetails,

  PortfolioPerformanceTimeline,

  SIPList,
  TransactionsList,
  CapitalGainsList,
  HoldingsList,
  RedemptionsList,
};