import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { FiCloudOff, FiPackage, FiPhone, FiRefreshCw, FiWifiOff } from 'react-icons/fi';
import './catalog.css';

const ICONS = { offline: FiWifiOff, unavailable: FiCloudOff, empty: FiPackage };

/**
 * Friendly "could not load" card with an in-place retry.
 * reason: 'offline' | 'unavailable' | 'empty'. title/message override the default copy.
 */
export default function LoadErrorCard({ reason = 'unavailable', title, message, onRetry, retrying = false, lastTriedAt = null }) {
  const { t, i18n } = useTranslation();
  const Icon = ICONS[reason] || FiCloudOff;

  // Reload by itself as soon as the customer's connection returns
  useEffect(() => {
    if (reason !== 'offline') return undefined;
    window.addEventListener('online', onRetry);
    return () => window.removeEventListener('online', onRetry);
  }, [reason, onRetry]);

  return (
    <section className="load-error" role="alert" aria-busy={retrying}>
      <span className="load-error-icon" aria-hidden="true">
        <Icon size={30} />
      </span>
      <h2 className="load-error-title">{title || t(`catalog.error.${reason}Title`)}</h2>
      <p className="load-error-message">{message || t(`catalog.error.${reason}Message`)}</p>

      <div className="load-error-actions">
        {/* aria-disabled (not disabled) keeps keyboard focus on the button while retrying */}
        <button
          type="button"
          className="btn btn-primary"
          onClick={retrying ? undefined : onRetry}
          aria-disabled={retrying}
        >
          <FiRefreshCw size={16} aria-hidden="true" className={retrying ? 'load-error-spin' : undefined} />
          {retrying ? t('catalog.error.retrying') : t('catalog.error.retry')}
        </button>
        {reason !== 'offline' && (
          <a className="btn btn-secondary" href="tel:1212">
            <FiPhone size={16} aria-hidden="true" />
            {t('catalog.error.callSupport')}
          </a>
        )}
      </div>

      {lastTriedAt && (
        <p className="load-error-note">
          {t('catalog.error.lastTried', {
            time: lastTriedAt.toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit', second: '2-digit' }),
          })}
        </p>
      )}
    </section>
  );
}
