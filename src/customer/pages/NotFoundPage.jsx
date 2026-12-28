import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiAlertCircle, FiArrowLeft, FiHome } from 'react-icons/fi';

/**
 * Fallback 404 Not Found page rendered for any unknown, mistyped, or stale URL.
 */
export default function NotFoundPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <div
      className="page-container"
      style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'clamp(2rem, 5vw, 4rem) 1rem',
      }}
    >
      <section
        aria-labelledby="not-found-heading"
        style={{
          width: '100%',
          maxWidth: '540px',
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--grey-200)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-sm)',
          padding: 'clamp(1.75rem, 4vw, 2.75rem)',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.9rem',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            backgroundColor: 'var(--blue-50)',
            color: 'var(--blue-600)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1px solid var(--blue-200)',
          }}
        >
          <FiAlertCircle size={28} />
        </div>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '0.25rem 0.75rem',
            borderRadius: '9999px',
            backgroundColor: 'var(--blue-100)',
            color: 'var(--blue-700)',
            fontSize: '0.8rem',
            fontWeight: 700,
            letterSpacing: '0.06em',
          }}
        >
          404
        </span>

        <h1
          id="not-found-heading"
          style={{
            margin: 0,
            fontSize: 'clamp(1.5rem, 3vw, 1.9rem)',
            fontWeight: 700,
            color: 'var(--grey-900)',
            lineHeight: 1.2,
          }}
        >
          {t('notFound.title', '404 — Page Not Found')}
        </h1>

        <p
          style={{
            margin: 0,
            fontSize: '0.95rem',
            color: 'var(--grey-600)',
            lineHeight: 1.6,
            maxWidth: '42ch',
          }}
        >
          {t(
            'notFound.description',
            'The page you requested could not be found. It may have been moved, renamed, or does not exist.'
          )}
        </p>

        {location?.pathname && (
          <code
            style={{
              fontSize: '0.8rem',
              color: 'var(--grey-700)',
              backgroundColor: 'var(--grey-100)',
              padding: '0.3rem 0.75rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--grey-200)',
              maxWidth: '100%',
              overflowWrap: 'anywhere',
            }}
          >
            {location.pathname}
          </code>
        )}

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '0.75rem',
            marginTop: '0.75rem',
            width: '100%',
          }}
        >
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              minWidth: '150px',
            }}
          >
            <FiHome size={16} aria-hidden="true" />
            <span>{t('notFound.goHome', 'Go to Home')}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate(-1)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              minWidth: '130px',
            }}
          >
            <FiArrowLeft size={16} aria-hidden="true" />
            <span>{t('notFound.goBack', 'Go Back')}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
