import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  // Updates the state so the next render shows the fallback UI
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  // Used for side-effects like logging the error to a service
  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '20px', backgroundColor: '#fff0f0', border: '1px solid #ff0000', borderRadius: '5px', fontFamily: 'monospace' }}>
          <h2>Error</h2>

          {/* 1. Standard JS Stack Trace */}
          <details style={{ whiteSpace: 'pre-wrap', marginBottom: '15px' }} open>
            <summary style={{ cursor: 'pointer', fontWeight: 'bold', color: '#cc0000' }}>
              JavaScript Error Stack
            </summary>
            <p style={{ marginTop: '10px' }}>{this.state.error?.toString()}</p>
            <pre style={{ fontSize: '12px', color: '#555' }}>
              {this.state.error?.stack}
            </pre>
          </details>

          {/* 2. React Component Tree Trace */}
          <details style={{ whiteSpace: 'pre-wrap' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 'bold', color: '#0000cc' }}>
              React Component Stack Trace
            </summary>
            <pre style={{ fontSize: '12px', color: '#555', marginTop: '10px' }}>
              {this.state.errorInfo?.componentStack}
            </pre>
          </details>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
