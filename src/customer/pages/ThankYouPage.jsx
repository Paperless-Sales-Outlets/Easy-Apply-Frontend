import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { FiCheckCircle, FiCopy, FiHome, FiShield, FiFileText } from 'react-icons/fi';

/** Order summary shown after payment, read from route state or query params. */
export default function ThankYouPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();

  // Read query parameters or location state
  const query = new URLSearchParams(location.search);
  // Never invent order details: show a dash when a value wasn't passed in.
  const orderId = location.state?.orderId || query.get('orderId') || '—';
  const amount = location.state?.amount || query.get('amount') || '—';
  const paymentId = location.state?.paymentId || query.get('paymentId') || '—';

  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (orderId === '—') return;
    try {
      await navigator.clipboard.writeText(orderId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.warn('Could not copy the order number:', err?.message);
    }
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '70vh', padding: '2rem 1rem' }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="card"
        style={{
          padding: '3rem 2.5rem',
          maxWidth: '560px',
          width: '100%',
          textAlign: 'center',
          boxShadow: 'var(--shadow-lg, 0 10px 25px rgba(0,0,0,0.08))',
          borderRadius: 'var(--radius-lg)',
          background: 'var(--paper)',
          border: '1px solid var(--grey-200)'
        }}
      >
        {/* Success Icon Badge */}
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 220, delay: 0.15 }}
          style={{
            width: '88px',
            height: '88px',
            borderRadius: '50%',
            background: 'var(--green-100)',
            color: 'var(--green-700)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 1.5rem auto',
            boxShadow: 'var(--shadow-md)'
          }}
        >
          <FiCheckCircle size={48} />
        </motion.div>

        {/* Title */}
        <h2 style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--slt-blue, #0056a2)', marginBottom: '0.5rem' }}>
          {t('thankYou.title', 'Thank You!')}
        </h2>
        <p style={{ color: '#3b4a61', fontSize: '1.05rem', lineHeight: '1.6', marginBottom: '2rem' }}>
          {t('thankYou.processedVia', 'Your payment has been successfully processed via')} <strong style={{ color: '#131f33' }}>{t('thankYou.payHereGateway', 'PayHere Sandbox Gateway')}</strong>.
        </p>

        {/* Payment Summary Box */}
        <div style={{
          background: 'var(--grey-50)',
          border: '1px dashed var(--grey-300)',
          borderRadius: 'var(--radius-lg)',
          padding: '1.5rem',
          marginBottom: '2rem',
          textAlign: 'left'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <span style={{ fontSize: '0.88rem', color: '#52627a' }}>{t('wizard.review.paymentStatus', 'Payment Status')}:</span>
            <span style={{
              background: 'var(--green-100)',
              color: 'var(--green-700)',
              padding: '0.25rem 0.75rem',
              borderRadius: 'var(--radius-lg)',
              fontSize: '0.82rem',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}>
              <FiShield size={14} /> {t('wizard.review.paidConfirmed', 'Paid & Confirmed')}
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <span style={{ fontSize: '0.88rem', color: '#52627a' }}>{t('thankYou.orderRef', 'Order Reference')}:</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontWeight: '700', color: '#0056a2', fontSize: '1.05rem', fontFamily: 'monospace' }}>
                {orderId}
              </span>
              <button
                onClick={handleCopy}
                style={{ background: 'none', border: 'none', color: '#0056a2', cursor: 'pointer', padding: '0.2rem' }}
                title={t('thankYou.copyOrderId', 'Copy Order ID')}
              >
                <FiCopy size={16} color={copied ? "#0f7a4d" : "currentColor"} />
              </button>
            </div>
          </div>

          {copied && (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ color: '#0f7a4d', fontSize: '0.75rem', textAlign: 'right', marginTop: '-0.3rem', marginBottom: '0.5rem' }}>
              {t('thankYou.copied', 'Copied to clipboard!')}
            </motion.p>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <span style={{ fontSize: '0.88rem', color: '#52627a' }}>{t('thankYou.transactionId', 'PayHere Transaction ID')}:</span>
            <span style={{ fontSize: '0.9rem', color: '#26344b', fontFamily: 'monospace' }}>
              {paymentId}
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.75rem', borderTop: '1px solid #dfe5ee' }}>
            <span style={{ fontSize: '0.92rem', fontWeight: 600, color: '#26344b' }}>{t('thankYou.totalPaid', 'Total Amount Paid')}:</span>
            <span style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0056a2' }}>
              LKR {typeof amount === 'number' ? amount.toLocaleString('en-LK', { minimumFractionDigits: 2 }) : amount}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <button
            className="btn btn-primary"
            onClick={() => navigate('/')}
            style={{
              width: '100%',
              padding: '0.85rem',
              fontSize: '1rem',
              fontWeight: 600,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '0.5rem',
              borderRadius: 'var(--radius)',
              cursor: 'pointer'
            }}
          >
            <FiHome size={18} /> {t('thankYou.backHome', 'Back to Home Dashboard')}
          </button>

          <button
            onClick={() => navigate('/check-status')}
            style={{
              width: '100%',
              padding: '0.75rem',
              fontSize: '0.95rem',
              fontWeight: 500,
              color: 'var(--blue-600)',
              background: 'transparent',
              border: '1px solid var(--blue-200)',
              borderRadius: 'var(--radius)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '0.5rem',
              cursor: 'pointer'
            }}
          >
            <FiFileText size={18} /> {t('thankYou.checkStatus', 'Check Application Status')}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
