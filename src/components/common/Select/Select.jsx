import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import './Select.css';

export function Select({
  label,
  id,
  value,
  onChange,
  options = [],
  placeholder = 'Select an option...',
  icon: Icon,
  disabled = false,
  required = false,
  error,
  size = 'md',
  className = '',
  style
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState(null);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

  // Normalize options to { value, label, sublabel }
  const normalizedOptions = options.map((opt) => {
    if (typeof opt === 'string' || typeof opt === 'number') {
      return { value: opt, label: String(opt) };
    }
    return {
      value: opt.value,
      label: opt.label ?? opt.name ?? String(opt.value),
      sublabel: opt.sublabel || opt.role || opt.category || null
    };
  });

  const selectedOption = normalizedOptions.find((opt) => String(opt.value) === String(value));

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < 230 && spaceAbove > spaceBelow;

    setPopoverCoords({
      left: rect.left,
      width: Math.max(rect.width, 160),
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? window.innerHeight - rect.top + 6 : undefined,
      openUpward
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleOutsideClick = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target) &&
        (!popoverRef.current || !popoverRef.current.contains(event.target))
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleScrollOrResize = (event) => {
      if (popoverRef.current && event?.target && popoverRef.current.contains(event.target)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, updatePosition]);

  const handleSelect = (optionValue) => {
    if (disabled) return;
    setIsOpen(false);
    if (onChange) {
      onChange({ target: { value: optionValue, name: id } });
    }
  };

  const hasAsterisk = typeof label === 'string' && /\*\s*$/.test(label);
  const displayLabel = hasAsterisk ? label.replace(/\s*\*+\s*$/, '') : label;
  const showRequired = required || hasAsterisk;

  return (
    <div
      className={`custom-select-field ${size === 'sm' ? 'is-compact' : ''} ${className} ${disabled ? 'is-disabled' : ''} ${error ? 'has-error' : ''}`}
      ref={containerRef}
      style={style}
    >
      {label && (
        <label className="custom-select-label" htmlFor={id} onClick={() => !disabled && setIsOpen((prev) => !prev)}>
          {displayLabel}
          {showRequired && <span className="required-indicator"> *</span>}
        </label>
      )}

      <div className="custom-select-wrapper">
        <button
          ref={triggerRef}
          type="button"
          id={id}
          className={`custom-select-trigger ${isOpen ? 'is-open' : ''} ${Icon ? 'with-icon' : ''}`}
          onClick={() => !disabled && setIsOpen((prev) => !prev)}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
        >
          {Icon && (
            <span className="custom-select-left-icon">
              <Icon size={size === 'sm' ? 14 : 15} />
            </span>
          )}

          <span className={`custom-select-value ${!selectedOption ? 'is-placeholder' : ''}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>

          <span className={`custom-select-arrow ${isOpen ? 'is-rotated' : ''}`}>
            <ChevronDown size={size === 'sm' ? 14 : 16} />
          </span>
        </button>

        {isOpen && popoverCoords && createPortal(
          <div
            ref={popoverRef}
            className={`custom-select-popover ${popoverCoords.openUpward ? 'opens-up' : ''}`}
            role="listbox"
            style={{
              position: 'fixed',
              left: `${popoverCoords.left}px`,
              width: `${popoverCoords.width}px`,
              top: popoverCoords.top !== undefined ? `${popoverCoords.top}px` : undefined,
              bottom: popoverCoords.bottom !== undefined ? `${popoverCoords.bottom}px` : undefined,
              zIndex: 100050
            }}
          >
            <div className="custom-select-options-list">
              {normalizedOptions.length === 0 ? (
                <div className="custom-select-empty">No options available</div>
              ) : (
                normalizedOptions.map((opt) => {
                  const isSelected = String(opt.value) === String(value);
                  return (
                    <div
                      key={String(opt.value)}
                      className={`custom-select-option ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => handleSelect(opt.value)}
                      role="option"
                      aria-selected={isSelected}
                    >
                      <div className="option-text-group">
                        <span className="option-main-label">{opt.label}</span>
                        {opt.sublabel && (
                          <span className="option-sublabel">{opt.sublabel}</span>
                        )}
                      </div>

                      {isSelected && (
                        <span className="option-check-icon">
                          <Check size={15} />
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
      </div>

      {error && <span className="custom-select-error">{error}</span>}
    </div>
  );
}

export default Select;
