import { useState } from 'react';
import './Expandable.css';

export function Expandable({ summary, children, open = false }) {
  const [isExpanded, setIsExpanded] = useState(open);

  return (
    <div className="expandable-container">
      <button  className="expandable-trigger" onClick={() => setIsExpanded(!isExpanded)} aria-expanded={isExpanded}>
        <span>{summary}</span>
        <span className={`expandable-icon ${isExpanded ? 'rotated' : ''}`}> ▼ </span>
      </button>

      {isExpanded && <div className="expandable-content-wrapper open">
        <div className="expandable-content">
          {children}
        </div>
      </div>}
      {/* <div className={`expandable-content-wrapper ${isExpanded ? 'open' : ''}`}>
        <div className="expandable-content">
          {children}
        </div>
      </div> */}
    </div>
  );
}
