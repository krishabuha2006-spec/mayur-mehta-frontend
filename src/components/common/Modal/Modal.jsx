import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { IconButton } from '../IconButton/IconButton';
import './Modal.css';

const MODAL_SIZE_MAP = {
  sm: '440px',
  md: '580px',
  lg: '780px',
  xl: '960px'
};

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  size,
  maxWidth,
  showClose = true
}) {
  const resolvedMaxWidth = maxWidth || (size && MODAL_SIZE_MAP[size]) || '500px';
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose?.();
      }
    };

    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalNode = (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose?.();
        }
      }}
    >
      <div
        className="modal-container"
        style={{ maxWidth: resolvedMaxWidth }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div className="modal-header">
          {title && <h2 id="modal-title" className="modal-title">{title}</h2>}
          {showClose && (
            <IconButton
              icon={X}
              onClick={(e) => {
                e?.stopPropagation?.();
                onClose?.();
              }}
              title="Close modal"
              ariaLabel="Close modal"
              size="sm"
            />
          )}
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
}
