import { useEffect } from 'react';
import ReactDOM from 'react-dom';
import './Modal.css';

// Reusable Modal Component
export function Modal({ isOpen, onClose, content }) {
  // Hooks must come before any conditional return
  useEffect(() => {
    if (!isOpen) return;

    const handleEscapeKey = (event) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleEscapeKey);
    return () => document.removeEventListener('keydown', handleEscapeKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;

    // Push a dummy history entry so the back button closes the overlay
    history.pushState({ overlayOpen: true }, '');
    let closedByBackButton = false;

    const handlePopState = () => {
      closedByBackButton = true;
      onClose();
    };
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      // If closed via X/backdrop (not back button), pop the history entry we pushed
      if (!closedByBackButton) {
        history.back();
      }
    };
  }, [isOpen, onClose]);

  // Prevent background scrolling when full-screen modal is active
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);


  if (!isOpen) return null;

  return ReactDOM.createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <button className="modal-back" onClick={onClose}>&larr; Back</button>
        <button className="modal-close" onClick={onClose}>&times;</button>
        {content}
        {/* {children} */}
      </div>
    </div>,
    document.body // Appends the component directly to the <body> element
  );
}
