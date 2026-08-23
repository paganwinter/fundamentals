import { useState } from 'react';
import { PieChart, Pie, Cell, Tooltip, Treemap, ResponsiveContainer } from 'recharts';
import { formatCurrency, getCategoryColor } from '../utils/utils.js';


const METRICS = [
  { key: 'sipAmount', label: 'SIP Amount' },
  { key: 'currentInvested', label: 'Current Invested' },
  { key: 'currentValue',   label: 'Current Value' },
  { key: 'currentReturns', label: 'Current Returns' },
  { key: 'totalReturns',   label: 'Total Returns' },
];

function lightenHex(hex, amount) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgb(${Math.round(r + (255 - r) * amount)},${Math.round(g + (255 - g) * amount)},${Math.round(b + (255 - b) * amount)})`;
}

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div style={{ background: '#1e1e2e', border: '1px solid #444', borderRadius: 6, padding: '10px 14px', fontSize: 13, maxWidth: 300 }}>
      {d.category && <div style={{ color: '#888', marginBottom: 3, fontSize: 11 }}>{d.category}</div>}
      <div style={{ color: '#fff', marginBottom: 4, wordBreak: 'break-word' }}>{d.name}</div>
      <div style={{ color: payload[0].fill }}>{formatCurrency(d.actualValue)} <span style={{ color: '#888', fontSize: 11 }}>({d.sharePercent?.toFixed(1)}%)</span></div>
    </div>
  );
};

const CategoryLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, name, percent }) => {
  if (percent < 0.04) return null;
  const RADIAN = Math.PI / 180;
  const r = innerRadius + (outerRadius - innerRadius) / 2;
  const x = cx + r * Math.cos(-midAngle * RADIAN);
  const y = cy + r * Math.sin(-midAngle * RADIAN);
  const short = name.length > 13 ? name.slice(0, 11) + '…' : name;
  return (
    <text x={x} y={y} fill="#fff" textAnchor="middle" dominantBaseline="central" fontSize={10} fontWeight="bold" style={{ pointerEvents: 'none' }}>
      {short}
    </text>
  );
};

// Treemap cell renderer
const TreemapCell = ({ x, y, width, height, depth, name, color, actualValue }) => {
  if (!width || !height || depth === 0) return null;

  if (depth === 1) {
    return (
      <rect x={x} y={y} width={width} height={height}
        fill={color} fillOpacity={0.12} />
    );
  }

  const pad = 2;
  const w = Math.max(0, width - pad * 2);
  const h = Math.max(0, height - pad * 2);
  const showLabel = w > 44 && h > 20;
  const showValue = w > 72 && h > 40;
  const label = name.length > 20 ? name.slice(0, 18) + '\u2026' : name;
  const fontSize = Math.min(11, Math.floor(w / 8));

  return (
    <g>
      <rect x={x + pad} y={y + pad} width={w} height={h} fill={color || '#6366f1'} rx={3} />
      {showLabel && (
        <text x={x + width / 2} y={y + height / 2 - (showValue ? 8 : 0)}
          textAnchor="middle" dominantBaseline="central"
          fill="#fff" fontSize={fontSize} fontWeight="bold"
          style={{ pointerEvents: 'none' }}>
          {label}
        </text>
      )}
      {showValue && (
        <text x={x + width / 2} y={y + height / 2 + 10}
          textAnchor="middle" dominantBaseline="central"
          fill="rgba(255,255,255,0.7)" fontSize={Math.min(10, Math.floor(w / 10))}
          style={{ pointerEvents: 'none' }}>
          {formatCurrency(actualValue)}
        </text>
      )}
    </g>
  );
};

// Treemap tooltip
const TreemapTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const node = payload[0]?.payload;
  if (!node?.name) return null;
  return (
    <div style={{ background: '#1e1e2e', border: '1px solid #444', borderRadius: 6, padding: '10px 14px', fontSize: 13, maxWidth: 300 }}>
      {node.category && <div style={{ color: '#888', marginBottom: 3, fontSize: 11 }}>{node.category}</div>}
      <div style={{ color: '#fff', marginBottom: 4, wordBreak: 'break-word' }}>{node.name}</div>
      <div style={{ color: node.color }}>{formatCurrency(node.actualValue)} <span style={{ color: '#888', fontSize: 11 }}>({node.sharePercent?.toFixed(1)}%)</span></div>
    </div>
  );
};

export function AllocationChart({ categoryStats, fundStats }) {
  const [metric, setMetric] = useState('currentValue');
  const [chartType, setChartType] = useState('sunburst');

  const catColors = {};
  categoryStats.forEach((cat, i) => {
    // catColors[cat.category] = CATEGORY_COLORS[i % CATEGORY_COLORS.length];
    catColors[cat.category] = getCategoryColor(cat.category, i);
  });

  const total = categoryStats.reduce((s, cat) => s + Math.max(0, cat.stats[metric] || 0), 0);

  // Inner ring — categories
  const innerData = categoryStats.map((cat) => ({
    name: cat.category,
    value: Math.max(0, cat.stats[metric] || 0),
    actualValue: cat.stats[metric] ?? 0,
    sharePercent: total > 0 ? (Math.max(0, cat.stats[metric] || 0) / total * 100) : 0,
    fill: catColors[cat.category],
  }));
  // console.log('>>>', innerData);

  // Outer ring — funds, ordered to match category segments
  const outerData = [];
  categoryStats.forEach((cat) => {
    const catFunds = fundStats.filter(f => f.category === cat.category);
    const base = catColors[cat.category];
    catFunds.forEach((fund, j) => {
      const lightAmount = catFunds.length === 1 ? 0 : 0.15 + (j / (catFunds.length - 1)) * 0.45;
      outerData.push({
        name: fund.schemeName,
        value: Math.max(0, fund.stats[metric] || 0),
        actualValue: fund.stats[metric] ?? 0,
        sharePercent: total > 0 ? (Math.max(0, fund.stats[metric] || 0) / total * 100) : 0,
        category: cat.category,
        fill: j === 0 ? base : lightenHex(base, lightAmount),
      });
    });
  });

  // Treemap data — hierarchical: categories → funds
  const treemapData = categoryStats.map((cat) => {
    const catFunds = fundStats.filter(f => f.category === cat.category);
    return {
      name: cat.category,
      color: catColors[cat.category],
      actualValue: cat.stats[metric] ?? 0,
      children: catFunds.map((fund, j) => {
        const lightAmount = catFunds.length === 1 ? 0 : 0.15 + (j / (catFunds.length - 1)) * 0.45;
        return {
          name: fund.schemeName,
          size: Math.max(0, fund.stats[metric] || 0),
          actualValue: fund.stats[metric] ?? 0,
          sharePercent: total > 0 ? (Math.max(0, fund.stats[metric] || 0) / total * 100) : 0,
          category: cat.category,
          color: j === 0 ? catColors[cat.category] : lightenHex(catColors[cat.category], lightAmount),
        };
      }),
    };
  });

  if (total <= 0) return <div style={{ color: '#aaa', padding: 20 }}>No data to display</div>;

  const metricLabel = METRICS.find(m => m.key === metric)?.label ?? '';

  const btnStyle = (active) => ({
    // border: active ? '2px solid #6366f1' : '1px solid #555',
    fontWeight: active ? 'bold' : 'normal',
    background: active ? '#6366f1' : 'transparent',
    color: active ? '#fff' : '#aaa',
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
      {/* Controls row */}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {METRICS.map(m => (
            <button key={m.key} onClick={() => setMetric(m.key)} style={btnStyle(metric === m.key)}>
              {m.label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {['sunburst', 'treemap'].map(t => (
            <button key={t} onClick={() => setChartType(t)} style={btnStyle(chartType === t)}>
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', width: '100%', gap: 24, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 0', minWidth: 0 }}>
          {chartType === 'sunburst' ? (
            <>
              <ResponsiveContainer width="100%" height={460}>
                <PieChart>
                  <Pie
                    data={innerData}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={150}
                    dataKey="value"
                    nameKey="name"
                    // paddingAngle={1}
                    labelLine={false}
                    label={CategoryLabel}
                  >
                    {innerData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} stroke="none" />
                    ))}
                  </Pie>
                  <Pie
                    data={outerData}
                    cx="50%"
                    cy="50%"
                    innerRadius={156}
                    outerRadius={210}
                    dataKey="value"
                    nameKey="name"
                    // paddingAngle={0.5}
                  >
                    {outerData.map((entry, i) => (
                      <Cell key={i} fill={entry.fill} stroke="none" />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              {/* Centre label */}
              <div style={{
                position: 'absolute', top: '50%', left: '50%',
                transform: 'translate(-50%, -50%)',
                textAlign: 'center', pointerEvents: 'none',
              }}>
                <div style={{ fontSize: 11, color: '#888' }}>{metricLabel}</div>
                <div style={{ fontSize: 14, color: '#fff', fontWeight: 'bold' }}>{formatCurrency(total)}</div>
              </div>
            </>
          ) : (
            <ResponsiveContainer width="100%" height={460}>
              <Treemap
                data={treemapData}
                dataKey="size"
                content={<TreemapCell />}
                isAnimationActive={false}
              >
                <Tooltip content={<TreemapTooltip />} />
              </Treemap>
            </ResponsiveContainer>
          )}
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: 280, maxHeight: 460, overflowY: 'auto', flexShrink: 0 }}>
          {categoryStats.map((cat) => (
            <div key={cat.category} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <div style={{ width: 11, height: 11, borderRadius: 3, background: catColors[cat.category], flexShrink: 0 }} />
              <span style={{ color: '#ccc', flex: '1 1 auto' }}>{cat.category}</span>
              <span style={{ color: '#666', textAlign: 'right' }}>{formatCurrency(cat.stats[metric])}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
