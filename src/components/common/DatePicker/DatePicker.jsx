import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Calendar, ChevronLeft, ChevronRight, ChevronDown, X } from 'lucide-react';
import './DatePicker.css';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseYmd(str) {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatDisplay(str) {
  const dt = parseYmd(str);
  if (!dt) return '';
  return `${String(dt.getDate()).padStart(2, '0')} ${MONTHS_SHORT[dt.getMonth()]} ${dt.getFullYear()}`;
}

export function DatePicker({
  value = '',
  onChange,
  placeholder = 'Select date',
  ariaLabel = 'Select date',
  minDate,
  maxDate,
  rangeStart,
  rangeEnd,
  align = 'left',
  openUp = false,
  fullWidth = false,
  disabled = false
}) {
  const containerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [pickMonth, setPickMonth] = useState(false);

  const todayYmd = useMemo(() => toYmd(new Date()), []);
  const selectedDate = useMemo(() => parseYmd(value), [value]);

  const [viewCursor, setViewCursor] = useState(() => {
    const base = parseYmd(value) || new Date();
    return { year: base.getFullYear(), month: base.getMonth() };
  });

  useEffect(() => {
    if (open) {
      const base = selectedDate || new Date();
      setViewCursor({ year: base.getFullYear(), month: base.getMonth() });
      setPickMonth(false);
    }
  }, [open, selectedDate]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const cells = useMemo(() => {
    const first = new Date(viewCursor.year, viewCursor.month, 1);
    const startOffset = first.getDay();
    const list = [];
    for (let i = 0; i < 42; i++) {
      const dt = new Date(viewCursor.year, viewCursor.month, 1 - startOffset + i);
      const ymd = toYmd(dt);
      list.push({
        ymd,
        day: dt.getDate(),
        outside: dt.getMonth() !== viewCursor.month
      });
    }
    return list;
  }, [viewCursor]);

  const stepMonth = (delta) => {
    setViewCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const handleSelectDay = (ymd) => {
    onChange?.(ymd);
    setOpen(false);
  };

  const isDisabledDay = (ymd) => {
    if (minDate && ymd < minDate) return true;
    if (maxDate && ymd > maxDate) return true;
    return false;
  };

  const isInRange = (ymd) => {
    if (!rangeStart || !rangeEnd) return false;
    return ymd > rangeStart && ymd < rangeEnd;
  };

  return (
    <div className={`mm-dp ${fullWidth ? 'is-full' : ''}`} ref={containerRef}>
      <button
        type="button"
        className={`mm-dp-trigger ${open ? 'is-open' : ''}`}
        aria-label={ariaLabel}
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="mm-dp-trigger-left">
          <Calendar size={14} className="mm-dp-trigger-icon" />
          <span className={`mm-dp-trigger-text ${value ? '' : 'is-placeholder'}`}>
            {value ? formatDisplay(value) : placeholder}
          </span>
        </span>
        {value && !disabled && (
          <span
            role="button"
            tabIndex={-1}
            className="mm-dp-trigger-clear"
            title="Clear date"
            onClick={(e) => {
              e.stopPropagation();
              onChange?.('');
            }}
          >
            <X size={12} />
          </span>
        )}
      </button>

      {open && (
        <div
          className={`mm-dp-popover ${align === 'right' ? 'align-right' : ''} ${openUp ? 'open-up' : ''}`}
          role="dialog"
          aria-label="Calendar"
        >
          <div className="mm-dp-header">
            <button
              type="button"
              className="mm-dp-month-btn"
              onClick={() => setPickMonth((v) => !v)}
              title="Choose month"
            >
              <span>{MONTHS_FULL[viewCursor.month]} {viewCursor.year}</span>
              <ChevronDown size={14} style={{ color: '#7B6F62', transform: pickMonth ? 'rotate(180deg)' : 'none', transition: 'transform 0.14s ease' }} />
            </button>
            <div className="mm-dp-nav-group">
              <button
                type="button"
                className="mm-dp-nav-btn"
                onClick={() => (pickMonth ? setViewCursor((p) => ({ ...p, year: p.year - 1 })) : stepMonth(-1))}
                aria-label={pickMonth ? 'Previous year' : 'Previous month'}
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                className="mm-dp-nav-btn"
                onClick={() => (pickMonth ? setViewCursor((p) => ({ ...p, year: p.year + 1 })) : stepMonth(1))}
                aria-label={pickMonth ? 'Next year' : 'Next month'}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          {pickMonth ? (
            <div className="mm-dp-months-grid">
              {MONTHS_SHORT.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  className={`mm-dp-month-cell ${viewCursor.month === idx ? 'is-active' : ''}`}
                  onClick={() => {
                    setViewCursor((p) => ({ ...p, month: idx }));
                    setPickMonth(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="mm-dp-weekdays">
                {WEEKDAYS.map((wd) => (
                  <span key={wd} className="mm-dp-weekday">{wd}</span>
                ))}
              </div>
              <div className="mm-dp-days">
                {cells.map((cell) => {
                  const selected = value === cell.ymd;
                  const today = todayYmd === cell.ymd;
                  const inRange = isInRange(cell.ymd);
                  const dayDisabled = isDisabledDay(cell.ymd);
                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      disabled={dayDisabled}
                      className={[
                        'mm-dp-day',
                        cell.outside ? 'is-outside' : '',
                        today ? 'is-today' : '',
                        inRange ? 'is-in-range' : '',
                        selected ? 'is-selected' : ''
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() => handleSelectDay(cell.ymd)}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <div className="mm-dp-footer">
            <button
              type="button"
              className="mm-dp-footer-btn"
              onClick={() => {
                onChange?.('');
                setOpen(false);
              }}
            >
              Clear
            </button>
            <button
              type="button"
              className="mm-dp-footer-btn is-today"
              disabled={isDisabledDay(todayYmd)}
              onClick={() => handleSelectDay(todayYmd)}
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
