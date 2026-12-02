import React, { useState, useEffect } from 'react';
import { ChevronDown, Plus, Check, Search, RotateCcw } from 'lucide-react';
import { Dropdown } from '../../common/Dropdown/Dropdown';
import { dashboardService } from '../../../services/dashboardService';
import './WidgetPicker.css';

export function WidgetPicker({
  onAddWidget,
  onResetLayout,
  activeKeys = [],
  availableCount = 0
}) {
  const [widgets, setWidgets] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchAvailable = async () => {
      setLoading(true);
      try {
        const res = await dashboardService.getAvailableWidgets();
        setWidgets(res.widgets || []);
      } catch {
        // Handled silently
      } finally {
        setLoading(false);
      }
    };

    fetchAvailable();
  }, []);

  const activeSet = new Set(activeKeys);
  const filteredWidgets = widgets.filter((w) =>
    w.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (w.category || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <Dropdown
      align="right"
      trigger={({ isOpen }) => (
        <button
          type="button"
          className={`widget-picker-trigger ${isOpen ? 'active' : ''}`}
          title="Manage dashboard widgets"
          aria-label="Manage widgets"
        >
          <span className="picker-count">
            {availableCount > 0 ? `+${availableCount}` : 'Widgets'}
          </span>
          <ChevronDown size={16} className={`picker-caret ${isOpen ? 'open' : ''}`} />
        </button>
      )}
    >
      <div className="widget-picker-dropdown">
        <div className="picker-search-box">
          <Search size={14} className="picker-search-icon" />
          <input
            type="text"
            placeholder="Search widgets..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="picker-search-input"
            onClick={(e) => e.stopPropagation()}
          />
        </div>

        <div className="picker-list">
          {loading ? (
            <p className="picker-empty">Loading widgets...</p>
          ) : filteredWidgets.length === 0 ? (
            <p className="picker-empty">No matching widgets</p>
          ) : (
            filteredWidgets.map((item) => {
              const isAdded = activeSet.has(item.key);
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`picker-item ${isAdded ? 'is-added' : ''}`}
                  onClick={() => !isAdded && onAddWidget(item)}
                  disabled={isAdded}
                >
                  <div className="picker-item-info">
                    <span className="picker-item-title">{item.title}</span>
                    {item.category && (
                      <span className="picker-item-desc">{item.category}</span>
                    )}
                  </div>
                  {isAdded ? (
                    <Check size={15} className="picker-item-added" />
                  ) : (
                    <Plus size={16} className="picker-item-add" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {onResetLayout && (
          <div className="picker-footer">
            <button
              type="button"
              className="picker-reset-btn"
              onClick={onResetLayout}
            >
              <RotateCcw size={13} />
              <span>Restore Default Layout</span>
            </button>
          </div>
        )}
      </div>
    </Dropdown>
  );
}
