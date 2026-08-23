import { useState, useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { formatCurrency } from '../utils/utils.js';

const RANGES = [
  { label: '1Y',  months: 12 },
  { label: '2Y',  months: 24 },
  { label: '5Y',  months: 60 },
  { label: 'All', months: null },
];

function formatYAxis(value) {
  if (value >= 1_00_00_000) return `${(value / 1_00_00_000).toFixed(1)}Cr`;
  if (value >= 1_00_000)    return `${(value / 1_00_000).toFixed(1)}L`;
  if (value >= 1_000)       return `${(value / 1_000).toFixed(0)}K`;
  return value;
}

function trimData(data) {
  const hasAny = d => d.sip > 0 || d.purchase > 0 || d.redemption > 0;
  const first = data.findIndex(hasAny);
  if (first === -1) return [];
  const last = data.findLastIndex(hasAny);
  return data.slice(first, last + 1);
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const sip           = payload.find(p => p.dataKey === 'sip')?.value           ?? 0;
  const purchase      = payload.find(p => p.dataKey === 'purchase')?.value      ?? 0;
  const redemption    = payload.find(p => p.dataKey === 'redemption')?.value    ?? 0;
  const netLumpsum    = payload.find(p => p.dataKey === 'netLumpsum')?.value    ?? 0;
  const netInvestment = payload.find(p => p.dataKey === 'netInvestment')?.value ?? 0;
  const total         = sip + purchase;
  return (
    <div style={{ background: '#1e1e2e', border: '1px solid #444', borderRadius: 6, padding: '10px 14px', fontSize: 13 }}>
      <div style={{ color: '#aaa', marginBottom: 6 }}>{label}</div>
      {sip           > 0 && <div style={{ color: '#3b82f6', marginBottom: 3 }}>SIP: <strong>{formatCurrency(sip)}</strong></div>}
      {purchase      > 0 && <div style={{ color: '#34d399', marginBottom: 3 }}>Purchase: <strong>{formatCurrency(purchase)}</strong></div>}
      {total         > 0 && <div style={{ color: '#ccc',    marginTop: 4,  borderTop: '1px solid #444', paddingTop: 4 }}>Total: <strong>{formatCurrency(total)}</strong></div>}
      {redemption    > 0    && <div style={{ color: '#f87171', marginTop: 4,  borderTop: '1px solid #444', paddingTop: 4 }}>Redemption: <strong>{formatCurrency(redemption)}</strong></div>}
      {netLumpsum    !== 0  && <div style={{ color: '#3cdbfb', marginTop: 4,  borderTop: '1px solid #444', paddingTop: 4 }}>Net Lumpsum: <strong>{formatCurrency(netLumpsum)}</strong></div>}
      {netInvestment !== 0  && <div style={{ color: '#a78bfa', marginTop: 4, borderTop: '1px solid #444', paddingTop: 4 }}>Net Investment: <strong>{formatCurrency(netInvestment)}</strong></div>}
    </div>
  );
};

export function InvestmentsChart({ monthlyStats }) {
  const [view,  setView]  = useState('monthly');   // 'monthly' | 'yearly'
  const [range, setRange] = useState('All');
  const [visibleSeries, setVisibleSeries] = useState(new Set(['sip', 'purchase', 'redemption']));

  function toggleSeries(key) {
    setVisibleSeries(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  // Build monthly series from monthlyStats
  const monthlyData = useMemo(() => {
    const raw = Object.entries(monthlyStats)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, data]) => ({
        period:   month,
        sip:      data.sip      ?? 0,
        purchase: data.purchase ?? 0,
        redemption: data.redemption ?? 0,
        netLumpsum: (data.purchase ?? 0) - (data.redemption ?? 0),
        netInvestment: (data.sip ?? 0) + (data.purchase ?? 0) - (data.redemption ?? 0),
      }));
    return trimData(raw);
  }, [monthlyStats]);

  // Aggregate into yearly
  const yearlyData = useMemo(() => {
    const byYear = {};
    monthlyData.forEach(({ period, sip, purchase, redemption, netLumpsum, netInvestment }) => {
      const year = period.substring(0, 4);
      if (!byYear[year]) byYear[year] = { period: year, sip: 0, purchase: 0, redemption: 0, netLumpsum: 0, netInvestment: 0 };
      byYear[year].sip        += sip;
      byYear[year].purchase   += purchase;
      byYear[year].redemption += redemption;
      byYear[year].netLumpsum += netLumpsum;
      byYear[year].netInvestment += netInvestment;
    });
    return trimData(Object.values(byYear).sort((a, b) => a.period.localeCompare(b.period)));
  }, [monthlyData]);

  const baseData = view === 'yearly' ? yearlyData : monthlyData;

  // Apply range filter (always from the tail / most recent)
  const selectedRange = RANGES.find(r => r.label === range);
  const chartData = useMemo(() => {
    if (!selectedRange?.months) return baseData;
    if (view === 'yearly') {
      const cutoffYear = new Date().getFullYear() - Math.floor(selectedRange.months / 12);
      return baseData.filter(d => parseInt(d.period) >= cutoffYear);
    }
    return baseData.slice(-selectedRange.months);
  }, [baseData, selectedRange, view]);

  if (!chartData.length) return <div style={{ color: '#aaa', padding: 20 }}>No investment data</div>;

  const barSize = Math.max(6, Math.min(28, Math.floor(600 / chartData.length)));

  const hasSip           = chartData.some(d => d.sip           > 0);
  const hasPurchase      = chartData.some(d => d.purchase      > 0);
  const hasRedemption    = chartData.some(d => d.redemption    > 0);
  const hasNetLumpsum    = chartData.some(d => d.netLumpsum    !== 0);
  const hasNetInvestment = chartData.some(d => d.netInvestment !== 0);

  const btnStyle = (active) => ({
    // padding: '5px 14px',
    // border: active ? '2px solid #6366f1' : '1px solid #555',
    background: active ? '#6366f1' : 'transparent',
    color: active ? '#fff' : '#aaa',
    fontWeight: active ? 'bold' : 'normal',
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Controls */}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {['monthly', 'yearly'].map(v => (
            <button key={v} onClick={() => setView(v)} style={btnStyle(view === v)}>
              {v.charAt(0).toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {RANGES.map(r => (
            <button key={r.label} onClick={() => setRange(r.label)} style={btnStyle(range === r.label)}>
              {r.label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {[
            { key: 'sip',           label: 'SIP',            color: '#3b82f6' },
            { key: 'purchase',      label: 'Purchase',       color: '#34d399' },
            { key: 'redemption',    label: 'Redemption',     color: '#f87171' },
            { key: 'netLumpsum',    label: 'Net Lumpsum',    color: '#3cdbfb' },
            { key: 'netInvestment', label: 'Net Investment', color: '#a78bfa' },
          ].map(({ key, label, color }) => {
            const on = visibleSeries.has(key);
            return (
              <button key={key} onClick={() => toggleSeries(key)}
                style={{ background: on ? color : 'transparent', color: on ? '#fff' : '#aaa',
                  fontWeight: on ? 'bold' : 'normal', opacity: on ? 1 : 0.5 }}>
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <ResponsiveContainer width="100%" height={340}>
        <BarChart data={chartData} barSize={barSize} margin={{ top: 4, right: 16, left: 8, bottom: 40 }}>
          <CartesianGrid strokeDasharray="0" stroke="#dddddd" vertical={false} />
          <XAxis
            dataKey="period"
            tick={{ fill: '#888', fontSize: 11 }}
            angle={-45}
            textAnchor="end"
            interval={view === 'monthly' ? Math.floor(chartData.length / 20) : 0}
          />
          <YAxis
            tickFormatter={formatYAxis}
            tick={{ fill: '#888', fontSize: 11 }}
            width={52}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.05)' }} />
          <Legend
            wrapperStyle={{ fontSize: 13, paddingTop: 8 }}
            formatter={(value) => ({ sip: 'SIP', purchase: 'Purchase', redemption: 'Redemption', netLumpsum: 'Net Lumpsum', netInvestment: 'Net Investment' }[value] ?? value)}
          />
          {hasSip && visibleSeries.has('sip') && (
            <Bar dataKey="sip" stackId="a" fill="#3b82f6" radius={[0, 0, 0, 0]} name="sip" />
          )}
          {hasPurchase && visibleSeries.has('purchase') && (
            <Bar dataKey="purchase" stackId="a" fill="#34d399" radius={[3, 3, 0, 0]} name="purchase" />
          )}
          {hasRedemption && visibleSeries.has('redemption') && (
            <Bar dataKey="redemption" stackId="b" fill="#f87171" radius={[3, 3, 0, 0]} name="redemption" />
          )}
          {hasNetLumpsum && visibleSeries.has('netLumpsum') && (
            <Bar dataKey="netLumpsum" stackId="d" fill="#3cdbfb" radius={[3, 3, 0, 0]} name="netLumpsum" />
          )}
          {hasNetInvestment && visibleSeries.has('netInvestment') && (
            <Bar dataKey="netInvestment" stackId="c" fill="#a78bfa" radius={[3, 3, 0, 0]} name="netInvestment" />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
