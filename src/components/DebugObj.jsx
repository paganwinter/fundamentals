function DebugObj({ obj, open, style = {} }) {
  return (
    <details open={open} style={style}>
      <summary onClick={() => { console.log(obj); }}>Debug</summary>
      <pre style={{ fontSize: 12, lineHeight: 1.5, backgroundColor: '#242424', margin: 0, padding: '16px', color: '#a9b7c6', overflowX: 'auto' }}>
        <code>{JSON.stringify(obj, null, 2)}</code>
      </pre>
    </details>
  );
}

export { DebugObj };
