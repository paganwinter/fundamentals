import { useState, useMemo } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

const RANGES = [
  { label: '1Y', months: 12 },
  { label: '3Y', months: 36 },
  { label: '5Y', months: 60 },
  { label: 'All', months: null },
];

const ALL_SERIES = [
  { key: 'currentInvested',   name: 'Invested',           color: '#fac55b', gradId: 'fpgInvested',  yAxis: 'left' },
  { key: 'currentValue',      name: 'Current Value',      color: '#55bcf7', gradId: 'fpgValue',     yAxis: 'left' },
  { key: 'totalValue',        name: 'Total Value',        color: '#e879f9', gradId: 'fpgTotalVal',  yAxis: 'left' },
  { key: 'realisedReturns',   name: 'Realised Returns',   color: '#16a34a', gradId: 'fpgReal',      yAxis: 'left' },
  { key: 'unrealisedReturns', name: 'Unrealised Returns', color: '#4ade80', gradId: 'fpgUnreal',    yAxis: 'left' },
  { key: 'totalReturns',      name: 'Total Returns',      color: '#4ae282', gradId: 'fpgTotal',     yAxis: 'left' },
  { key: 'xirr',              name: 'XIRR %',             color: '#aaaaaa', gradId: 'fpgXirr',      yAxis: 'right' },

  // Peer series — only shown when peerData is provided
  { key: 'peer_currentInvested',    name: 'Peer Invested',            color: '#fa6e5b', gradId: 'fpgPeerInvested',  yAxis: 'left',  peer: true, dashed: true },
  { key: 'peer_currentValue',       name: 'Peer Value',               color: '#b3e3ff', gradId: 'fpgPeerValue',     yAxis: 'left',  peer: true, dashed: true },
  { key: 'peer_totalValue',         name: 'Peer Total Value',         color: '#f0abfc', gradId: 'fpgPeerTotalVal',  yAxis: 'left',  peer: true, dashed: true },
  { key: 'peer_realisedReturns',    name: 'Peer Realised Returns',    color: '#86efac', gradId: 'fpgPeerReal',      yAxis: 'left',  peer: true, dashed: true },
  { key: 'peer_unrealisedReturns',  name: 'Peer Unrealised Returns',  color: '#bbf7d0', gradId: 'fpgPeerUnreal',    yAxis: 'left',  peer: true, dashed: true },
  { key: 'peer_totalReturns',       name: 'Peer Total Returns',       color: '#9bf6bc', gradId: 'fpgPeerTotal',     yAxis: 'left',  peer: true, dashed: true },
  { key: 'peer_xirr',               name: 'Peer XIRR %',              color: '#aaaaaa', gradId: 'fpgPeerXirr',      yAxis: 'right', peer: true, dashed: true },

  // Benchmark series — only shown when benchmarkData is provided
  { key: 'benchmark_currentInvested',   name: 'Benchmark Invested',            color: '#fab427', gradId: 'fpgBmkInvested',  yAxis: 'left',  benchmark: true, dashed: true },
  { key: 'benchmark_currentValue',      name: 'Benchmark Value',               color: '#0d87ce', gradId: 'fpgBmkValue',     yAxis: 'left',  benchmark: true, dashed: true },
  { key: 'benchmark_totalValue',        name: 'Benchmark Total Value',         color: '#a70bbf', gradId: 'fpgBmkTotalVal',  yAxis: 'left',  benchmark: true, dashed: true },
  { key: 'benchmark_realisedReturns',   name: 'Benchmark Realised Returns',    color: '#1b7a3e', gradId: 'fpgBmkReal',      yAxis: 'left',  benchmark: true, dashed: true },
  { key: 'benchmark_unrealisedReturns', name: 'Benchmark Unrealised Returns',  color: '#36a960', gradId: 'fpgBmkUnreal',    yAxis: 'left',  benchmark: true, dashed: true },
  { key: 'benchmark_totalReturns',      name: 'Benchmark Total Returns',       color: '#0b8839', gradId: 'fpgBmkTotal',     yAxis: 'left',  benchmark: true, dashed: true },
  { key: 'benchmark_xirr',              name: 'Benchmark XIRR %',              color: '#888888', gradId: 'fpgBmkXirr',      yAxis: 'right', benchmark: true, dashed: true },
];

function formatYAxis(value) {
  if (value >= 1_00_00_000) return `${(value / 1_00_00_000).toFixed(1)}Cr`;
  if (value >= 1_00_000) return `${(value / 1_00_000).toFixed(1)}L`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return value;
}

const fmtCurrency = v =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v);

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: '#1e1e2e', border: '1px solid #444', borderRadius: 6, padding: '10px 14px', fontSize: 13 }}>
      <div style={{ marginBottom: 6, color: '#aaa' }}>{label}</div>
      {payload.map(entry => {
        const series = ALL_SERIES.find(s => s.key === entry.dataKey);
        const formatted = series?.yAxis === 'right'
          ? `${entry.value?.toFixed(1)}%`
          : fmtCurrency(entry.value);
        return (
          <div key={entry.dataKey} style={{ color: entry.color, marginBottom: 3 }}>
            {entry.name}: <strong>{formatted}</strong>
          </div>
        );
      })}
    </div>
  );
};

/**
 * Chart component for data produced by calculateFolioPerformanceGraph().
 *
 * Props:
 *   data   {Array}  — array of { date, currentInvested, currentValue, unrealisedReturns, realisedReturns, xirr }
 *   title  {string} — optional heading shown above the controls
 */
export function PerformanceChart({ baseData, baseName, peerData, peerName, benchmarkData, benchmarkName, title }) {
  const [range, setRange] = useState('All');
  // Peer series included by default; SERIES useMemo below filters them out when !hasPeer
  const [activeSeries, setActiveSeries] = useState(
    () => new Set([
      'currentInvested', 'currentValue', 'totalReturns',
      'peer_currentValue', 'peer_totalReturns',
      'benchmark_currentValue', 'benchmark_totalReturns',
    ]),
  );

  function toggleSeries(key) {
    setActiveSeries(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  const hasPeer = !!peerData?.length;
  const hasBenchmark = !!benchmarkData?.length;

  // Visible series: filter out peer/benchmark entries when no data; inject fund names
  const SERIES = useMemo(() =>
    ALL_SERIES
      .filter(s => (!s.peer || hasPeer) && (!s.benchmark || hasBenchmark))
      .map(s => {
        if (s.peer && peerName) {
          const shortName = peerName.split(' ').slice(0, 4).join(' ');
          return { ...s, name: `${shortName} ${s.name.replace(/^Peer /, '')}` };
        }
        if (s.benchmark && benchmarkName) {
          const shortName = benchmarkName.split(' ').slice(0, 4).join(' ');
          return { ...s, name: `${shortName} ${s.name.replace(/^Benchmark /, '')}` };
        }
        return s;
      }),
  [hasPeer, peerName, hasBenchmark, benchmarkName]);

  // Merge peerData and benchmarkData into base data by date
  const mergedData = useMemo(() => {
    let data = baseData;
    if (hasPeer) {
      const peerByDate = Object.fromEntries((peerData || []).map(d => [d.date, d]));
      data = data.map(d => ({
        ...d,
        peer_currentInvested:   peerByDate[d.date]?.currentInvested ?? null,
        peer_currentValue:      peerByDate[d.date]?.currentValue ?? null,
        peer_totalValue:        peerByDate[d.date]?.totalValue   ?? null,
        peer_realisedReturns:   peerByDate[d.date]?.realisedReturns ?? null,
        peer_unrealisedReturns: peerByDate[d.date]?.unrealisedReturns ?? null,
        peer_totalReturns:      peerByDate[d.date]?.totalReturns ?? null,
        peer_xirr:              peerByDate[d.date]?.xirr         ?? null,
      }));
    }
    if (hasBenchmark) {
      const bmkByDate = Object.fromEntries((benchmarkData || []).map(d => [d.date, d]));
      data = data.map(d => ({
        ...d,
        benchmark_currentInvested:   bmkByDate[d.date]?.currentInvested ?? null,
        benchmark_currentValue:      bmkByDate[d.date]?.currentValue ?? null,
        benchmark_totalValue:        bmkByDate[d.date]?.totalValue   ?? null,
        benchmark_realisedReturns:   bmkByDate[d.date]?.realisedReturns ?? null,
        benchmark_unrealisedReturns: bmkByDate[d.date]?.unrealisedReturns ?? null,
        benchmark_totalReturns:      bmkByDate[d.date]?.totalReturns ?? null,
        benchmark_xirr:              bmkByDate[d.date]?.xirr         ?? null,
      }));
    }
    return data;
  }, [baseData, peerData, hasPeer, benchmarkData, hasBenchmark]);

  if (!baseData?.length) return null;

  const selectedRange = RANGES.find(r => r.label === range);
  const filtered = selectedRange.months
    ? (() => {
      const cutoff = new Date();
      cutoff.setMonth(cutoff.getMonth() - selectedRange.months);
      return mergedData.filter(d => new Date(d.date) >= cutoff);
    })()
    : mergedData;

  // Downsample to max ~500 points for rendering performance
  const step = Math.max(1, Math.floor(filtered.length / 500));
  const sampled = filtered.filter((_, i) => i % step === 0 || i === filtered.length - 1);

  const hasRightAxis = SERIES.some(s => s.yAxis === 'right' && activeSeries.has(s.key));

  return (
    <div>
      {title && (
        <div style={{ marginBottom: 10, fontSize: 14, color: '#ccc', fontWeight: 500 }}>{title}</div>
      )}
      <div _style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          {RANGES.map(r => (
            <button
              key={r.label}
              onClick={() => setRange(r.label)}
              style={{
                padding: '4px 12px',
                background: range === r.label ? '#4f9cf9' : 'transparent',
                color: range === r.label ? '#fff' : '#aaa',
              }}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr>
                <th style={{ padding: '3px 12px 3px 0', color: '#555', fontWeight: 400, textAlign: 'left' }} />
                {['Invested', 'Value', 'Total Value', 'Realised', 'Unrealised', 'Total Returns', 'XIRR %'].map(col => (
                  <th key={col} style={{ padding: '3px 10px', color: '#666', fontWeight: 400, textAlign: 'center', whiteSpace: 'nowrap' }}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                {
                  label: baseName ?? 'Base',
                  keys: ['currentInvested', 'currentValue', 'totalValue', 'realisedReturns', 'unrealisedReturns', 'totalReturns', 'xirr'],
                  show: true,
                },
                {
                  label: peerName ? peerName.split(' ').slice(0, 3).join(' ') : 'Peer',
                  keys: ['peer_currentInvested', 'peer_currentValue', 'peer_totalValue', 'peer_realisedReturns', 'peer_unrealisedReturns', 'peer_totalReturns', 'peer_xirr'],
                  show: hasPeer,
                },
                {
                  label: benchmarkName ? benchmarkName.split(' ').slice(0, 3).join(' ') : 'Benchmark',
                  keys: ['benchmark_currentInvested', 'benchmark_currentValue', 'benchmark_totalValue', 'benchmark_realisedReturns', 'benchmark_unrealisedReturns', 'benchmark_totalReturns', 'benchmark_xirr'],
                  show: hasBenchmark,
                },
              ].filter(row => row.show).map(row => (
                <tr key={row.label}>
                  <td style={{ padding: '3px 12px 3px 0', color: '#aaa', whiteSpace: 'nowrap' }}>{row.label}</td>
                  {row.keys.map(key => {
                    const s = SERIES.find(s => s.key === key);
                    if (!s) return <td key={key} />;
                    const active = activeSeries.has(key);
                    return (
                      <td key={key} style={{ padding: '3px 10px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => toggleSeries(key)}
                          style={{ accentColor: s.color, cursor: 'pointer' }}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ResponsiveContainer width="100%" height={340}>
        <AreaChart data={sampled} margin={{ top: 10, right: hasRightAxis ? 55 : 20, left: 10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#333" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fontSize: 11, fill: '#888' }}
            tickFormatter={d => d.slice(0, 7)}
            interval="preserveStartEnd"
          />
          <YAxis
            yAxisId="left"
            tickFormatter={formatYAxis}
            tick={{ fontSize: 11, fill: '#888' }}
            width={55}
          />
          {hasRightAxis && (
            <YAxis
              yAxisId="right"
              orientation="right"
              tickFormatter={v => `${v?.toFixed(0)}%`}
              tick={{ fontSize: 11, fill: '#888' }}
              width={50}
            />
          )}
          <Tooltip content={<CustomTooltip />} />
          {SERIES.filter(s => activeSeries.has(s.key)).map(s => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={s.color}
              fill="none"
              strokeWidth={s.dashed ? 2 : 1.5}
              strokeDasharray={s.dashed ? '5 4' : undefined}
              dot={false}
              activeDot={{ r: 4 }}
              yAxisId={s.yAxis}
              connectNulls={true}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
