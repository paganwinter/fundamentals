function Amt({ val, dec = 2, color = false, curr = false, style }) {
  if (val === undefined || val === null) return <span style={{ ...style }}>-</span>;
  let value = val ?? 0;
  const col = value > 0 ? '#11ba30' : value < 0 ? '#f43838' : '#aaa';
  value = value.toLocaleString('en-IN', { maximumFractionDigits: dec });
  return <span style={{ color: (color && col), ...style }}>{curr && '₹'}{value}</span>;
}

function Pct({ val = 0, dec = 2, color = false, perc = true, style }) {
  if (val === undefined || val === null) return <span style={{ ...style }}>-</span>;
  let value = val ?? 0;
  // value = value.toLocaleString('en-IN', { maximumFractionDigits: dec });
  const col = value > 0 ? '#11ba30' : value < 0 ? '#f43838' : '#aaa';
  return <span style={{ color: (color && col), ...style }}>{value.toFixed(dec)}{perc && '%'}</span>;
}

// function X({ children, style = {}}) {
//   return (<span style={{fontWeight: 400, fontSize: 11, color: '#888', ...style}}>
//     {children}
//   </span>);
// }

export { Amt, Pct };
