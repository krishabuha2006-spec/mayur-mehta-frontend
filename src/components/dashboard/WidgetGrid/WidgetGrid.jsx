import React, { useState } from 'react';
import { ListWidget } from '../ListWidget/ListWidget';
import { CountWidget } from '../CountWidget/CountWidget';
import { ChartWidget } from '../ChartWidget/ChartWidget';
import { WIDGET_TYPES } from '../../../constants/enums';
import './WidgetGrid.css';

const COMPACT_COUNT_KEYS = new Set(['project-task', 'office-task', 'overdue-task', 'personal-task']);
const MAIN_KNOWN_KEYS = new Set(['project-ongoing', 'approval-pending', 'revision-pending', 'today-task', 'followup-task']);

export function WidgetGrid({
  widgets = [],
  scope = 'user',
  refreshTick = 0,
  isLocked = true,
  onHideWidget,
  onRemoveWidget,
  onReorderWidgets
}) {
  const [dragKey, setDragKey] = useState(null);
  const [dragOverKey, setDragOverKey] = useState(null);

  const visibleWidgets = [...widgets]
    .filter((w) => w && w.visible !== false)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));

  // Partition into reference slots while preserving user's custom order
  const mainWidgets = visibleWidgets.filter(
    (w) => w.type !== WIDGET_TYPES.CHART && !w.compact && !COMPACT_COUNT_KEYS.has(w.key)
  );
  const compactWidgets = visibleWidgets.filter(
    (w) => w.type !== WIDGET_TYPES.CHART && (w.compact || COMPACT_COUNT_KEYS.has(w.key))
  );
  const chartWidgets = visibleWidgets.filter((w) => w.type === WIDGET_TYPES.CHART);

  const primaryMain = mainWidgets.filter((w) => MAIN_KNOWN_KEYS.has(w.key)).slice(0, 5);
  const extraCustomMain = mainWidgets.filter((w) => !primaryMain.some((p) => p.key === w.key));

  const slot0Widget = primaryMain[0] || null; // Tall Col 1
  const slot1Widget = primaryMain[1] || null; // Col 2 Top
  const slot2Widget = primaryMain[2] || null; // Col 2 Bottom
  const slot3Widget = primaryMain[3] || null; // Col 3 Top
  const slot4Widget = primaryMain[4] || null; // Col 3 Bottom

  const handleDragStart = (e, key) => {
    if (isLocked) return;
    setDragKey(key);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', key);
    }
  };

  const handleDragOver = (e, key) => {
    if (isLocked || !dragKey || dragKey === key) return;
    e.preventDefault();
    if (dragOverKey !== key) setDragOverKey(key);
  };

  const handleDrop = (e, targetKey) => {
    if (isLocked) return;
    e.preventDefault();
    const sourceKey = dragKey || e.dataTransfer?.getData('text/plain');
    setDragKey(null);
    setDragOverKey(null);
    if (sourceKey && targetKey && sourceKey !== targetKey && onReorderWidgets) {
      onReorderWidgets(sourceKey, targetKey);
    }
  };

  const handleDragEnd = () => {
    setDragKey(null);
    setDragOverKey(null);
  };

  const dragPropsFor = (widgetKey) =>
    isLocked
      ? {}
      : {
          draggable: true,
          onDragStart: (e) => handleDragStart(e, widgetKey),
          onDragOver: (e) => handleDragOver(e, widgetKey),
          onDragLeave: () => dragOverKey === widgetKey && setDragOverKey(null),
          onDrop: (e) => handleDrop(e, widgetKey),
          onDragEnd: handleDragEnd
        };

  const renderWidgetContent = (widget) => {
    if (!widget) return null;
    const widgetKey = widget.id || widget.key;
    const commonProps = {
      widgetKey: widget.key,
      title: widget.title,
      scope,
      refreshTick,
      compact: widget.compact || COMPACT_COUNT_KEYS.has(widget.key) || false,
      onHide: () => onHideWidget(widget.key),
      onRemove: () => onRemoveWidget(widget.key)
    };

    switch (widget.type) {
      case WIDGET_TYPES.LIST:
        return <ListWidget key={widgetKey} {...commonProps} />;
      case WIDGET_TYPES.COUNT:
        return <CountWidget key={widgetKey} {...commonProps} />;
      case WIDGET_TYPES.CHART:
        return <ChartWidget key={widgetKey} {...commonProps} />;
      default:
        return <ListWidget key={widgetKey} {...commonProps} />;
    }
  };

  return (
    <div className={`mm-dashboard-grid ${!isLocked ? 'layout-edit-mode' : ''}`}>
      {/* Column 1: Primary Tall Slot */}
      {slot0Widget && (
        <div
          className={`grid-cell col-1-tall ${dragOverKey === slot0Widget.key ? 'is-drag-over' : ''}`}
          {...dragPropsFor(slot0Widget.key)}
        >
          {renderWidgetContent(slot0Widget)}
        </div>
      )}

      {/* Column 2: Dual or Tall Slot */}
      {slot1Widget && (
        <div
          className={`grid-cell ${slot2Widget ? 'col-2-top' : 'col-2-tall'} ${dragOverKey === slot1Widget.key ? 'is-drag-over' : ''}`}
          {...dragPropsFor(slot1Widget.key)}
        >
          {renderWidgetContent(slot1Widget)}
        </div>
      )}
      {slot2Widget && (
        <div
          className={`grid-cell ${slot1Widget ? 'col-2-bottom' : 'col-2-tall'} ${dragOverKey === slot2Widget.key ? 'is-drag-over' : ''}`}
          {...dragPropsFor(slot2Widget.key)}
        >
          {renderWidgetContent(slot2Widget)}
        </div>
      )}

      {/* Column 3: Dual or Tall Slot */}
      {slot3Widget && (
        <div
          className={`grid-cell ${slot4Widget ? 'col-3-top' : 'col-3-tall'} ${dragOverKey === slot3Widget.key ? 'is-drag-over' : ''}`}
          {...dragPropsFor(slot3Widget.key)}
        >
          {renderWidgetContent(slot3Widget)}
        </div>
      )}
      {slot4Widget && (
        <div
          className={`grid-cell ${slot3Widget ? 'col-3-bottom' : 'col-3-tall'} ${dragOverKey === slot4Widget.key ? 'is-drag-over' : ''}`}
          {...dragPropsFor(slot4Widget.key)}
        >
          {renderWidgetContent(slot4Widget)}
        </div>
      )}

      {/* Column 4: Stacked Compact Number Cards */}
      {compactWidgets.length > 0 && (
        <div className="grid-cell col-4-stacked">
          {compactWidgets.map((w) => (
            <div
              key={w.key}
              className={`col-4-card-slot ${dragOverKey === w.key ? 'is-drag-over' : ''}`}
              {...dragPropsFor(w.key)}
            >
              {renderWidgetContent(w)}
            </div>
          ))}
        </div>
      )}

      {/* Row 3: Wide Charts */}
      {chartWidgets[0] && (
        <div
          className={`grid-cell ${chartWidgets[1] ? 'row-3-chart-left' : 'row-3-chart-full'} ${dragOverKey === chartWidgets[0].key ? 'is-drag-over' : ''}`}
          {...dragPropsFor(chartWidgets[0].key)}
        >
          {renderWidgetContent(chartWidgets[0])}
        </div>
      )}
      {chartWidgets[1] && (
        <div
          className={`grid-cell ${chartWidgets[0] ? 'row-3-chart-right' : 'row-3-chart-full'} ${dragOverKey === chartWidgets[1].key ? 'is-drag-over' : ''}`}
          {...dragPropsFor(chartWidgets[1].key)}
        >
          {renderWidgetContent(chartWidgets[1])}
        </div>
      )}

      {/* Extra Custom Widgets */}
      {extraCustomMain.map((w) => (
        <div
          key={w.key}
          className={`grid-cell custom-grid-slot ${dragOverKey === w.key ? 'is-drag-over' : ''}`}
          {...dragPropsFor(w.key)}
        >
          {renderWidgetContent(w)}
        </div>
      ))}
    </div>
  );
}
