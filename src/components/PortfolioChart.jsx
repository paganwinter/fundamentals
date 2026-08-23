import { useState } from 'react';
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

const SERIES = [
  { key: 'invested',      name: 'Invested',      color: '#f59e0b', gradId: 'gradInvested', yAxis: 'left' },
  { key: 'marketValue',   name: 'Market Value',  color: '#60a5fa', gradId: 'gradValue',    yAxis: 'left' },
  { key: 'pnl',           name: 'Returns (P&L)', color: '#34d399', gradId: 'gradPnl',      yAxis: 'left' },
  { key: 'pnlPercentage', name: 'Returns %',     color: '#c084fc', gradId: 'gradPnlPerc',  yAxis: 'right' },
  { key: 'xirr',          name: 'XIRR %',        color: '#24644d', gradId: 'gradXirr',     yAxis: 'right' },
  // { key: 'xirr',          name: 'XIRR %',        color: '#fb7185', gradId: 'gradXirr',     yAxis: 'right' },
];

function formatYAxis(value) {
  if (value >= 1_00_00_000) return `${(value / 1_00_00_000).toFixed(1)}Cr`;
  if (value >= 1_00_000) return `${(value / 1_00_000).toFixed(1)}L`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return value;
}

function formatTooltipValue(value) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: '#1e1e2e', border: '1px solid #444', borderRadius: 6, padding: '10px 14px', fontSize: 13 }}>
      <div style={{ marginBottom: 6, color: '#aaa' }}>{label}</div>
      {payload.map((entry) => {
        const series = SERIES.find(s => s.key === entry.dataKey);
        const formatted = series?.yAxis === 'right'
          ? `${entry.value?.toFixed(1)}%`
          : formatTooltipValue(entry.value);
        return (
          <div key={entry.dataKey} style={{ color: entry.color, marginBottom: 3 }}>
            {entry.name}: <strong>{formatted}</strong>
          </div>
        );
      })}
    </div>
  );
};

export function PortfolioChart({ data }) {
  const [range, setRange] = useState('All');
  // const [activeSeries, setActiveSeries] = useState(() => new Set(SERIES.map(s => s.key)));
  const [activeSeries, setActiveSeries] = useState(() => new Set(['pnl', 'xirr', 'marketValue']));

  function toggleSeries(key) {
    setActiveSeries(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  if (!data?.length) return null;

  const selectedRange = RANGES.find(r => r.label === range);
  const filtered = selectedRange.months
    ? (() => {
      const cutoff = new Date();
      cutoff.setMonth(cutoff.getMonth() - selectedRange.months);
      return data.filter(d => new Date(d.date) >= cutoff);
    })()
    : data;

  // Sample down to max ~500 points to keep rendering fast
  const step = Math.max(1, Math.floor(filtered.length / 500));
  const sampled = filtered.filter((_, i) => i % step === 0 || i === filtered.length - 1);

  // Only show right axis if at least one right-axis series is active
  const hasRightAxis = SERIES.some(s => s.yAxis === 'right' && activeSeries.has(s.key));

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          {RANGES.map(r => (
            <button
              key={r.label}
              onClick={() => setRange(r.label)}
              style={{
                padding: '4px 12px',
                borderRadius: 4,
                border: '1px solid #555',
                background: range === r.label ? '#4f9cf9' : 'transparent',
                color: range === r.label ? '#fff' : '#aaa',
                cursor: 'pointer',
                fontSize: 13,
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {SERIES.map(s => {
            const active = activeSeries.has(s.key);
            return (
              <label key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', fontSize: 13, color: active ? s.color : '#666' }}>
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => toggleSeries(s.key)}
                  style={{ accentColor: s.color }}
                />
                {s.name}
                {s.yAxis === 'right' && <span style={{ fontSize: 10, opacity: 0.6 }}>(→)</span>}
              </label>
            );
          })}
        </div>
      </div>

      <ResponsiveContainer width="100%" height={340}>
        <AreaChart data={sampled} margin={{ top: 10, right: hasRightAxis ? 55 : 20, left: 10, bottom: 0 }}>
          <defs>
            {SERIES.map(s => (
              <linearGradient key={s.gradId} id={s.gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={s.color} stopOpacity={0.3} />
                <stop offset="95%" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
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
              fill={`url(#${s.gradId})`}
              strokeWidth={1.5}
              dot={false}
              activeDot={{ r: 4 }}
              yAxisId={s.yAxis}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
