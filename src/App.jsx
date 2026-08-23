import { useState, useEffect } from 'react';
import { HashRouter, Route, Link } from './components/Router.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { Icon } from './components/Icon.jsx';

import Main from './pages/Main.jsx';
import Screener from './pages/Screener.jsx';
import Settings from './pages/Settings.jsx';

// import ScreenerV1 from './pages/Screener-v1.jsx';
// import FundsList from  './pages/FundsList.jsx';
// import TestPage from  './pages/TestPage.jsx';
// import SipGraph from  './pages/SipGraph.jsx';

export default function App() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('mf-theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    localStorage.setItem('mf-theme', dark ? 'dark' : 'light');
  }, [dark]);

  return (
    <ErrorBoundary>
      <HashRouter>
        <nav style={{ display: 'flex', gap: '15px', padding: '10px', background: 'var(--gray-100)', alignItems: 'center' }}>
          <Link to="/">Portfolio</Link>
          <Link to="/screener">Screener</Link>
          <Link to="/settings">Settings</Link>

          <button
            onClick={() => setDark(d => !d)}
            title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            style={{
              marginLeft: 'auto', padding: '5px 8px', cursor: 'pointer',
              background: 'var(--bg)', border: '1px solid var(--border)',
              borderRadius: 6, display: 'flex', alignItems: 'center', gap: 4,
              color: 'var(--text)',
            }}
          >
            <Icon name={dark ? 'sun' : 'moon'} size={16} />
          </button>
        </nav>

        <main style={{ padding: '10px' }}>
          <Route path="/" element={<Main />} />
          <Route path="/screener" element={<Screener />} />
          <Route path="/settings" element={<Settings />} />

          {/*
          <Route path="/screener-v1" element={<ScreenerV1 />} />
          <Route path="/funds" element={<FundsList />} />
          <Route path="/test" element={<TestPage />} />
          <Route path="/sip-graph" element={<SipGraph />} />
          */}
        </main>
      </HashRouter>
    </ErrorBoundary>
  );
}
