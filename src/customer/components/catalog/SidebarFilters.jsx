import React from 'react';
import { useTranslation } from 'react-i18next';
import { FiX } from 'react-icons/fi';

const PRODUCT_TYPES = [
  { id: 'Fibre Broadband', key: 'catalog.categories.fibreBroadband', defaultLabel: 'Fibre Broadband' },
  { id: 'PEO TV', key: 'catalog.categories.peoTv', defaultLabel: 'PEO TV' },
  { id: 'LTE Home', key: 'catalog.filters.lteHome', defaultLabel: 'LTE Home (Wireless)' },
  { id: 'Voice', key: 'catalog.filters.voiceMegaline', defaultLabel: 'Voice Megaline' },
];

const SPEEDS = [
  { id: 'up_to_100', key: 'catalog.filters.upTo100', defaultLabel: 'Up to 100 Mbps' },
  { id: '100_300', key: 'catalog.filters.100to300', defaultLabel: '100 – 300 Mbps' },
  { id: '300_500', key: 'catalog.filters.300to500', defaultLabel: '300 – 500 Mbps' },
  { id: 'above_500', key: 'catalog.filters.above500', defaultLabel: 'Above 500 Mbps' },
];

/** One native checkbox row; a count sits on the right and an empty option is disabled. */
function Option({ label, count, checked, onChange }) {
  const empty = count === 0 && !checked;
  return (
    <label className={`filter-option${empty ? ' is-empty' : ''}`}>
      <input type="checkbox" checked={checked} disabled={empty} onChange={onChange} />
      <span className="filter-option-label">{label}</span>
      {count !== null && count !== undefined && <span className="filter-option-count">{count}</span>}
    </label>
  );
}

/** Sidebar filters (type, speed) for the product catalogue. */
export default function SidebarFilters({
  typeCounts,
  speedCounts,
  selectedTypes = [],
  onTypeToggle,
  selectedSpeeds = [],
  onSpeedToggle,
  onClearAll,
  onApply,
  onCloseMobile,
}) {
  const { t } = useTranslation();
  const activeCount = selectedTypes.length + selectedSpeeds.length;

  return (
    <aside className="filters" aria-label={t('catalog.filters.ariaLabel', 'Filter packages')}>
      <div className="filters-head">
        <h2 className="filters-title">
          {t('catalog.controls.filters', 'Filters')}
          {activeCount > 0 && <span className="filters-active">{t('catalog.filters.selectedCount', { count: activeCount, defaultValue: `${activeCount} selected` })}</span>}
        </h2>
        <div className="filters-head-actions">
          {activeCount > 0 && (
            <button type="button" className="btn btn-tertiary filters-reset" onClick={onClearAll}>
              {t('catalog.filters.clearAll', 'Clear all')}
            </button>
          )}
          {onCloseMobile && (
            <button
              type="button"
              className="btn btn-tertiary catalog-filter-close-btn"
              onClick={onCloseMobile}
              aria-label={t('catalog.filters.close', 'Close filters')}
            >
              <FiX size={20} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <fieldset className="filters-group">
        <legend>{t('catalog.filters.productType', 'Product type')}</legend>
        {PRODUCT_TYPES.map((pt) => (
          <Option
            key={pt.id}
            label={t(pt.key, pt.defaultLabel)}
            count={typeCounts ? typeCounts[pt.id] || 0 : null}
            checked={selectedTypes.includes(pt.id)}
            onChange={() => onTypeToggle(pt.id)}
          />
        ))}
      </fieldset>

      <fieldset className="filters-group">
        <legend>{t('catalog.filters.connectionSpeed', 'Connection speed')}</legend>
        {SPEEDS.map((sp) => (
          <Option
            key={sp.id}
            label={t(sp.key, sp.defaultLabel)}
            count={speedCounts ? speedCounts[sp.id] || 0 : null}
            checked={selectedSpeeds.includes(sp.id)}
            onChange={() => onSpeedToggle(sp.id)}
          />
        ))}
      </fieldset>

      {onApply && (
        <button type="button" className="btn btn-primary filters-apply" onClick={onApply}>
          {t('catalog.filters.showResults', 'Show results')}
        </button>
      )}
    </aside>
  );
}
