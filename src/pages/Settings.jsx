/* eslint-disable no-useless-assignment */
import { useState, useEffect } from 'react';

import { parseCAS } from '../utils/cas-parser.js';
import {
  getFundNavs,
} from '../utils/nav.js';
import db from '../utils/db.js';
import {
  roundOff,
  loadFundsMaster,
} from '../utils/utils.js';

import { FILTERS_STORAGE_KEY } from '../utils/constants.js';


function getAMFIInfo(fund, fundsMaster) {
  // TODO: make this more robust
  // some isins refer to different funds at different times
  // eg. PGIM India Global Equity Opportunities Fund of Fund and DWS Global Agribusiness Offshore Fund
  // Edelweiss Mid Cap Fund and JPMorgan India Mid and Small Cap Fund
  // could not use amc earlier, since some folios had incorrect amc
  // hence using first word from schemeName
  // const fundDetails = fundsMaster.funds.filter(f => f).find(f => ((folio.isin === f.isinDivReinvestment || folio.isin === f.isinGrowth)));
  let fundDetails = fundsMaster.funds.filter(f => ((fund.isin === f.isinDivReinvestment || fund.isin === f.isinGrowth)));
  if (fundDetails.length > 1) {
    console.warn(`Multiple funds found for ISIN ${fund.isin} (Scheme: ${fund.schemeName}), trying to narrow down using Scheme name...`, fund);
    console.log(fundDetails.map(f => f.schemeName), fundDetails);
    fundDetails = fundDetails.filter(f => f.schemeName.split(' ')[0].toLowerCase().startsWith(fund.schemeName.split(' ')[0].toLowerCase()));
    console.log('Using', [fundDetails[0]?.schemeName], fundDetails[0]);
  }
  // fundDetails = fundDetails.length === 1 ? fundDetails[0] : null;
  // console.log(folio.amc, folio.isin, folio.schemeName, fundDetails)

  return fundDetails?.[0];
}


function validateStatements(statements) {
  statements.forEach(stmt => {
    console.log('Warnings:', stmt.data.warnings);

    stmt.data.folios.forEach(folio => {
      let closingBalance = folio.openingBalance;
      // let costValue = 0;
      folio.transactions.forEach(txn => {
        closingBalance += txn.units;
        // costValue += txn.amount;
      });
      closingBalance = roundOff(closingBalance, 3);
      // costValue = roundOff(costValue, 2);
      if (Math.abs(folio.closingBalance - closingBalance) > 1) {
        console.warn(`${folio.schemeName} ${folio.folioNumber}: Closing balance summary ${folio.closingBalance} != ${closingBalance} (calculated)`);
        console.warn('Transactions:', folio.transactions.map(t => ({ date: t.date, description: t.description, amount: t.amount, units: t.units })));
      }
      // calculated `costValue` will include realised gains/losses, so it may not match with summary from CAS
      // if (Math.abs(folio.costValue - costValue) > 1)
      console.log();
    });
  });
}

function cleanTransactions(folio) {
  const transactionsRaw = folio.transactions;
  let transactions = transactionsRaw.map(t => ({ ...t })).sort((a, b) => new Date(a.date) - new Date(b.date));

  // Remove reversals and their corresponding PURCHASE/SIP transactions
  const reversals = transactions.filter(t => t.type === 'REVERSAL');
  reversals.forEach(rev => {
    const purchaseTxnIdx = transactions.findIndex(t => (t.date === rev.date && t.amount === -rev.amount && t.units === -rev.units && (['PURCHASE', 'SIP'].includes(t.type))));
    if (purchaseTxnIdx !== -1) {
      transactions[purchaseTxnIdx].type = `${transactions[purchaseTxnIdx].type}_REVERSED`;
    } else {
      // TODO: some past funds dont have matching reversals
      console.log('REVERSAL: matching purchase/SIP not found', rev);
    }
  });
  return transactions;
}

function getRecentSIPs(folio) {
  // const currentMonth = '2026-05'
  const currentMonth = new Date().toISOString().slice(0, 7);
  let recentSips = folio.transactions.filter(t => t.date.startsWith(currentMonth) && t.type === 'SIP').map(t => ({
    date: t.date,
    amount: Math.round(t.amount),
    folio: folio.folioNumber,
    pan: folio.pan,
  }));

  if (recentSips.length === 0) {
    // if no SIP in current month, check for SIP in previous month
    const previousMonth = new Date();
    previousMonth.setMonth(previousMonth.getMonth() - 1);
    const previousMonthStr = previousMonth.toISOString().slice(0, 7);
    recentSips = folio.transactions.filter(t => t.date.startsWith(previousMonthStr) && t.type === 'SIP').map(t => ({
      date: t.date,
      amount: Math.round(t.amount),
      folio: folio.folioNumber,
      pan: folio.pan,
    }));
  }

  const totalSips = recentSips.reduce((acc, t) => acc += t.amount, 0);
  if (recentSips.length) {
    return {
      list: recentSips,
      total: totalSips,
    };
  }
  return null;
}



function StatementsManager() {
  const [statements, setStatements] = useState([]);

  const [selectedFile, setSelectedFile] = useState(null);
  const [password, setPassword] = useState('');

  const [importing, setImporting] = useState(false);
  const [processing, setProcessing] = useState(false);

  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);


  useEffect(() => {
    async function loadStatements() {
      try {
        const savedStatements = await db.loadData('statements');
        console.log('Statements from DB:', savedStatements);
        if (savedStatements) {
          setStatements(savedStatements);
        }
      } catch (err) {
        console.error('Error loading statements:', err);
        setError('Error loading statements: '+err.message);
      }
    }
    loadStatements();
  }, []);


  async function processStatements() {
    setProcessing(true);
    validateStatements(statements);

    setMessage('Getting funds master data...');
    const fundsMaster = await loadFundsMaster();
    console.log('fundsMaster', fundsMaster);

    const pans = {};
    let funds = [];
    const folios = [];
    let categories = [];

    const fundsCache = {};
    // combine data from all statements
    statements.forEach(stmt => {
      Object.entries(stmt.data.pans).forEach(([panNumber, pan]) => {
        pans[panNumber] = pan;
      });

      stmt.data.folios.forEach(folio => {
        if (!fundsCache[folio.isin]) {
          const amfiInfo = getAMFIInfo({ isin: folio.isin, schemeName: folio.schemeName }, fundsMaster);
          if (!amfiInfo) {
            const errMessage = `Fund details not found for ISIN ${folio.isin} (Scheme: ${folio.schemeName})`;
            // const err = new Error(errMessage)
            // setError(() => { throw err });
            setError(errMessage);
          }
          let {
            amc,
            schemeName,
            schemeCode,
            category = 'UNKNOWN',
            categoryFull = 'UNKNOWN',
            dividend,
            growth,
          } = amfiInfo ?? {};
          // console.log('>>>', folio, amfiInfo);
          fundsCache[folio.isin] = {
            isin: folio.isin,
            schemeNameCAS: folio.schemeName,
            amcCAS: folio.amc,
            schemeCode,
            schemeName,
            amc,
            category,
            categoryFull,
            dividend,
            growth,
          };
        }

        const fundInfo = fundsCache[folio.isin];
        const transactions = cleanTransactions(folio);
        const sips = getRecentSIPs(folio);
        folios.push({
          ...folio,
          ...fundInfo,
          fund: fundInfo,
          transactions,
          sips,
        });
      });
    });
    funds = Object.values(fundsCache);
    categories = [...new Set(funds.map(f => f.category))];

    console.log('PANs:', pans);
    console.log('Folios:', folios);
    console.log('Funds:', funds);
    console.log('Categories:', categories);


    // update NAVs
    await Promise.all(funds.map(async (fund) => {
      if (fund.schemeCode) {
        setMessage('Getting NAVs for '+fund.schemeName);
        const navRes = await getFundNavs(fund);
        fund.nav = navRes;
      } else {
        console.warn(`No scheme code for ${fund.schemeName} (${fund.isin}), skipping NAV fetch`);
        fund.nav = null;
      }
    }));
    console.log('Funds:', funds);


    await db.saveData('portfolio', {
      pans,
      folios,
      funds,
      categories,
    });
    // save funds in a separate key so that we can update NAVs without disturbing the other static CAS data
    await db.saveData('funds', funds);
    await db.saveData('fundsMaster', fundsMaster);

    setProcessing(false);
    setMessage('Processed statements');
  }
  


  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile && selectedFile.type === 'application/pdf') {
      setSelectedFile(selectedFile);
      setError(null);
    } else {
      setError('Please select a valid PDF file');
    }
  };

  const handleUpload = async () => {
    setImporting(true);
    setMessage('Importing...');
    setError(null);

    const { name: fileName } = selectedFile;
    try {
      const parsedCAS = await parseCAS(selectedFile, password);
      console.log('Parsed CAS:', parsedCAS);
      const updatedStatements = [...statements, {
        fileName,
        date: new Date().toISOString().split('T')[0],
        data: parsedCAS,
      }];
      setStatements(updatedStatements);
      setSelectedFile(null);
      setPassword('');
      await db.saveData('statements', updatedStatements);
      // processStatements(); statements would not have been updated in state by this time
    } catch (err) {
      console.error('Error parsing CAS:', err);
      setError('Error parsing CAS: '+err.message);
    }

    setImporting(false);
    setMessage(null);
  };

  async function handleDelete(index) {
    if (confirm('Are you sure you want to delete this statement?')) {
      const updatedStatements = statements.filter((_, i) => i !== index);
      setStatements(updatedStatements);
      await db.saveData('statements', updatedStatements);
      // processStatements(); statements would not have been updated in state by this time
    }
  }





  return (<>
    <header>
      <h3>Manage Statements</h3>
    </header>
    <div style={{ padding: '20px' }}>
      {error && <div className="error-message">{error}</div>}
      {message && <div>{message}</div>}

      <ul>
        {statements.map((statement, index) => (
          <li key={index}>
            <div style={{}}>
              <div>File: {statement.fileName}</div>
              <div>Uploaded on: {statement.date}</div>
              <div>Period: {statement.data.period.start} to {statement.data.period.end}</div>
              <div>PANs: {Object.keys(statement.data.pans).length}</div>
              <div>Funds: {statement.data.funds.length}</div>
              <div>Folios: {statement.data.folios.length}</div>
              <div>Transactions: {statement.data.folios.reduce((acc, folio) => acc + folio.transactions.length, 0)}</div>
              <div onClick={() => handleDelete(index)}>Clear</div>
            </div>
          </li>
        ))}
      </ul>

      <div>
        <label htmlFor="cas-file" className="cas-file-label">{selectedFile ? selectedFile.name : 'Choose CAS File'}</label>
        <input type="file" id="cas-file" className="cas-file-input" accept=".pdf" onChange={handleFileChange} />
        {selectedFile && (
          <div style={{ marginTop: '16px' }}>
            <input type="password" className="cas-password-input" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <div style={{ marginTop: '16px' }}>
              <button className="btn btn-primary" onClick={handleUpload} disabled={importing} >
                {importing ? 'Importing...' : 'Import'}
              </button>
            </div>
          </div>
        )}
      </div>

      <button className="btn btn-primary" onClick={processStatements} disabled={processing}>
        {processing ? 'Processing...' : 'Refresh'}
      </button>
    </div>
  </>);
}

function DangerZone() {
  const [clearing, setClearing] = useState(false);

  async function handleClearAll() {
    if (!confirm('This will delete ALL data (statements, portfolio, funds, NAVs). Are you sure?')) return;
    setClearing(true);
    // also clear the filters from localStorage
    localStorage.removeItem(FILTERS_STORAGE_KEY);
    await db.clearAllData();
    setClearing(false);
    alert('All data cleared. Reload the page.');
  }

  return (
    <div style={{ padding: '20px' }}>
      <h3>Danger Zone</h3>
      <button className="btn btn-danger" onClick={handleClearAll} disabled={clearing}>
        {clearing ? 'Clearing...' : 'Clear All Data'}
      </button>
    </div>
  );
}

function Settings() {
  return (<>
    <header>
      <h2>Settings</h2>
    </header>
    <StatementsManager />
    <DangerZone />
  </>);
};

export default Settings;
