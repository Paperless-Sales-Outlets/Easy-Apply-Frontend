import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { FiCreditCard, FiLock, FiShield, FiCheckCircle, FiSmartphone } from 'react-icons/fi';
import SLTLoader from '../../../shared/components/SLTLoader';
import api from '../../../shared/utils/api';
import { loadPayHereSdk } from '../../../shared/utils/loadPayHereSdk';
import {
  OTP_EXPIRED_MESSAGE_TTL_MS,
  formatTimer,
  saveOtpTimers,
  getOtpTimers,
  clearOtpTimers,
  clearExpiredOtpTimers,
  cleanupExpiredOtpStorage,
  remainingSecondsUntil,
} from '../../../shared/utils/otpSecurity';

const OTP_EXPIRY_SECONDS = 300;

/** Wizard step that confirms the order and starts PayHere payment. */
export default function PaymentStep({
  amount = 1000,
  amountLabel = 'Pending Dues Balance',
  verifiedPhone,
  onSuccess,
  feeAmount = 0,
  feeLabel = '',
}) {
  const { t } = useTranslation();

  // OTP State
  const [phase, setPhase] = useState(verifiedPhone ? 'verified' : 'mobile'); // 'mobile' | 'otp' | 'verified'
  const [mobileNumber, setMobileNumber] = useState(verifiedPhone || '');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState('');
  const [expiresIn, setExpiresIn] = useState(OTP_EXPIRY_SECONDS);
  const [lockoutIn, setLockoutIn] = useState(0);
  const [isOtpExpired, setIsOtpExpired] = useState(false);
  const [isLockedOut, setIsLockedOut] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const inputRefs = useRef([]);
  const mobileRef = useRef(mobileNumber);
  mobileRef.current = mobileNumber;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const prevPhoneTargetRef = useRef('');
  const otpDeadlineRef = useRef(0);
  const expiredMessageDeadlineRef = useRef(0);
  const expiredMsgRef = useRef('');
  const lockoutDeadlineRef = useRef(0);
  const otpSeqRef = useRef(0);

  useEffect(() => {
    cleanupExpiredOtpStorage();
  }, []);

  const normalisePhone = (raw) => {
    let num = (raw || '').replace(/\D/g, '');
    if (num.startsWith('0')) num = num.substring(1);
    return num.slice(-9);
  };

  const clearExpiredOtpMessage = () => {
    otpDeadlineRef.current = 0;
    expiredMessageDeadlineRef.current = 0;
    const num = normalisePhone(mobileRef.current);
    if (num.length === 9) clearExpiredOtpTimers(num);
    const msgToClear = expiredMsgRef.current;
    expiredMsgRef.current = '';
    setOtp(['', '', '', '', '', '']);
    setExpiresIn(OTP_EXPIRY_SECONDS);
    setIsOtpExpired(false);
    if (phaseRef.current === 'otp') setPhase('mobile');
    if (msgToClear) {
      setError((prev) => (prev === msgToClear ? '' : prev));
    }
  };

  const expireOtp = (message = 'Your OTP has expired. Please request a new OTP.') => {
    const prevExpiryMs = otpDeadlineRef.current;
    otpDeadlineRef.current = 0;
    const now = Date.now();
    const num = normalisePhone(mobileRef.current);
    const clearAtMs = prevExpiryMs
      ? (prevExpiryMs <= now ? prevExpiryMs : now) + OTP_EXPIRED_MESSAGE_TTL_MS
      : now + OTP_EXPIRED_MESSAGE_TTL_MS;

    if (num.length === 9 && (!prevExpiryMs || prevExpiryMs > now)) {
      const nowIso = new Date(now).toISOString();
      saveOtpTimers(num, { expiresAt: nowIso, resendAvailableAt: nowIso });
    }

    if (now >= clearAtMs) {
      expiredMsgRef.current = message;
      clearExpiredOtpMessage();
      return;
    }

    expiredMessageDeadlineRef.current = clearAtMs;
    expiredMsgRef.current = message;
    setExpiresIn(0);
    setIsOtpExpired(true);
    setOtp(['', '', '', '', '', '']);
    setError(message);
  };

  const parsedAmount = parseFloat(amount) || 0;
  const parsedFee = parseFloat(feeAmount) || 0;
  const totalAmount = parsedAmount + parsedFee;
  const formattedAmount = Number(totalAmount).toLocaleString('en-US', { minimumFractionDigits: 2 });
  const formattedPending = Number(parsedAmount).toLocaleString('en-US', { minimumFractionDigits: 2 });
  const formattedFee = Number(parsedFee).toLocaleString('en-US', { minimumFractionDigits: 2 });

  // Payment Status State
  const [statusState, setStatusState] = useState({
    type: null,
    message: '',
  });

  // Restore active OTP timers and lockout state from localStorage on phone change or refresh
  useEffect(() => {
    if (phaseRef.current === 'verified') return;

    const num = normalisePhone(mobileNumber);
    if (num !== prevPhoneTargetRef.current) {
      prevPhoneTargetRef.current = num;
      otpSeqRef.current += 1;
      otpDeadlineRef.current = 0;
      expiredMessageDeadlineRef.current = 0;
      expiredMsgRef.current = '';
      lockoutDeadlineRef.current = 0;
      setOtp(['', '', '', '', '', '']);
      setExpiresIn(OTP_EXPIRY_SECONDS);
      setIsOtpExpired(false);
      setIsLockedOut(false);
      setLockoutIn(0);
      setError('');
    }

    if (num.length === 9) {
      const timers = getOtpTimers(num);
      if (timers.lockoutIn > 0) {
        lockoutDeadlineRef.current = Date.now() + timers.lockoutIn * 1000;
        setIsLockedOut(true);
        setLockoutIn(timers.lockoutIn);
        setError('Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.');
      }

      if (timers.expiresIn > 0) {
        const expMs = timers.expiresAt ? new Date(timers.expiresAt).getTime() : 0;
        otpDeadlineRef.current = Number.isFinite(expMs) && expMs > Date.now()
          ? expMs
          : Date.now() + timers.expiresIn * 1000;
        expiredMessageDeadlineRef.current = 0;
        expiredMsgRef.current = '';
        setExpiresIn(timers.expiresIn);
        setIsOtpExpired(false);
        if (phaseRef.current === 'mobile') setPhase('otp');
      } else if (timers.isExpired) {
        // Purge stale expired OTP entries without auto-opening the expired OTP phase
        clearExpiredOtpTimers(num);
      }
    }
  }, [mobileNumber]);

  // Background cleanup: automatically clear expired OTP message 1 hour after expiration
  useEffect(() => {
    if (phase !== 'otp' || !isOtpExpired || isLockedOut) return undefined;

    const syncExpiredMessage = () => {
      if (!expiredMessageDeadlineRef.current || Date.now() >= expiredMessageDeadlineRef.current) {
        clearExpiredOtpMessage();
        return true;
      }
      return false;
    };

    if (syncExpiredMessage()) return undefined;

    const remainingMs = Math.max(0, expiredMessageDeadlineRef.current - Date.now());
    const timer = setTimeout(syncExpiredMessage, remainingMs);
    window.addEventListener('focus', syncExpiredMessage);
    document.addEventListener('visibilitychange', syncExpiredMessage);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', syncExpiredMessage);
      document.removeEventListener('visibilitychange', syncExpiredMessage);
    };
  }, [phase, isOtpExpired, isLockedOut]);

  // 15-Minute Lockout Countdown: computed from deadline timestamp to survive tab throttling
  useEffect(() => {
    if (!isLockedOut) return undefined;
    const syncLockout = () => {
      const rem = remainingSecondsUntil(lockoutDeadlineRef.current);
      setLockoutIn(rem);
      if (rem <= 0) {
        lockoutDeadlineRef.current = 0;
        const num = normalisePhone(mobileRef.current);
        if (num.length === 9) clearExpiredOtpTimers(num);
        setIsLockedOut(false);
        setError('');
      }
    };
    const timer = setInterval(syncLockout, 1000);
    window.addEventListener('focus', syncLockout);
    document.addEventListener('visibilitychange', syncLockout);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', syncLockout);
      document.removeEventListener('visibilitychange', syncLockout);
    };
  }, [isLockedOut]);

  // 5-Minute OTP Expiry Countdown: computed from deadline timestamp
  useEffect(() => {
    if (phase !== 'otp' || isLockedOut || isOtpExpired) return undefined;
    const syncExpiry = () => {
      if (!otpDeadlineRef.current) return;
      const rem = remainingSecondsUntil(otpDeadlineRef.current);
      setExpiresIn(rem);
      if (rem <= 0) {
        expireOtp();
      }
    };
    syncExpiry();
    const timer = setInterval(syncExpiry, 1000);
    window.addEventListener('focus', syncExpiry);
    document.addEventListener('visibilitychange', syncExpiry);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', syncExpiry);
      document.removeEventListener('visibilitychange', syncExpiry);
    };
  }, [phase, isLockedOut, isOtpExpired]);

  // Focus first input on phase switch
  useEffect(() => {
    if (phase !== 'otp') return;
    const id = setTimeout(() => inputRefs.current[0]?.focus(), 40);
    return () => clearTimeout(id);
  }, [phase]);

  const handleMobileSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (isLoading) return;

    const num = normalisePhone(mobileNumber);

    if (num.length !== 9) {
      setError(t('otp.invalidMobile', 'Enter a valid 9-digit mobile number.'));
      return;
    }

    const liveLockoutRem = remainingSecondsUntil(lockoutDeadlineRef.current);
    if (isLockedOut || liveLockoutRem > 0) {
      const rem = liveLockoutRem || lockoutIn;
      setError(`Too many incorrect OTP attempts. OTP verification is locked for 15 minutes. Try again in ${formatTimer(rem)}`);
      return;
    }

    const liveOtpRem = remainingSecondsUntil(otpDeadlineRef.current);
    if (phase === 'otp' && !isOtpExpired && liveOtpRem > 0) {
      setError('A valid OTP has already been sent. Please wait for it to expire before requesting a new one.');
      return;
    }

    clearExpiredOtpTimers(num);
    otpDeadlineRef.current = 0;
    expiredMessageDeadlineRef.current = 0;
    expiredMsgRef.current = '';
    const reqSeq = ++otpSeqRef.current;

    setError('');
    setOtp(['', '', '', '', '', '']);
    setIsLoading(true);
    try {
      const response = await api.post('/otp/send', { phone: num });
      if (reqSeq !== otpSeqRef.current) return;
      const data = response.data;
      const ttl = Math.max(1, Number(data.expiresIn) || OTP_EXPIRY_SECONDS);
      const expiresAt = data.expiresAt || new Date(Date.now() + ttl * 1000).toISOString();
      const parsedExpMs = new Date(expiresAt).getTime();

      saveOtpTimers(num, {
        expiresAt,
        resendAvailableAt: data.resendAvailableAt || expiresAt,
        lockedUntil: null,
      });

      otpDeadlineRef.current = Number.isFinite(parsedExpMs) && parsedExpMs > Date.now()
        ? parsedExpMs
        : Date.now() + ttl * 1000;
      expiredMessageDeadlineRef.current = 0;
      expiredMsgRef.current = '';
      lockoutDeadlineRef.current = 0;
      setMobileNumber(num);
      setExpiresIn(ttl);
      setIsOtpExpired(false);
      setIsLockedOut(false);
      setLockoutIn(0);
      setOtp(['', '', '', '', '', '']);
      setPhase('otp');
    } catch (err) {
      if (reqSeq !== otpSeqRef.current) return;
      const resData = err.response?.data || {};
      if (err.response?.status === 429) {
        if (resData.code === 'OTP_LOCKED' || resData.lockoutRemaining > 0) {
          const rem = resData.lockoutRemaining || 900;
          otpDeadlineRef.current = 0;
          expiredMessageDeadlineRef.current = 0;
          expiredMsgRef.current = '';
          lockoutDeadlineRef.current = Date.now() + rem * 1000;
          setIsLockedOut(true);
          setIsOtpExpired(false);
          setLockoutIn(rem);
          saveOtpTimers(num, {
            expiresAt: null,
            resendAvailableAt: null,
            lockedUntil: resData.lockedUntil || new Date(Date.now() + rem * 1000).toISOString(),
          });
          setError(resData.message || 'Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.');
        } else if (resData.code === 'OTP_STILL_VALID') {
          const rem = Number(resData.otpRemaining) || 0;
          if (rem > 0) {
            const parsedExpMs = resData.expiresAt ? new Date(resData.expiresAt).getTime() : 0;
            otpDeadlineRef.current = Number.isFinite(parsedExpMs) && parsedExpMs > Date.now()
              ? parsedExpMs
              : Date.now() + rem * 1000;
            expiredMessageDeadlineRef.current = 0;
            expiredMsgRef.current = '';
            setExpiresIn(rem);
            setIsOtpExpired(false);
            if (resData.expiresAt) {
              saveOtpTimers(num, {
                expiresAt: resData.expiresAt,
                resendAvailableAt: resData.resendAvailableAt || resData.expiresAt,
              });
            }
            setError('A verification code is already active. Please use the code already sent or wait for it to expire.');
            setPhase('otp');
          } else {
            expireOtp();
            setPhase('otp');
          }
        } else {
          setError(resData.message || 'Rate limit exceeded.');
        }
      } else {
        setError(resData.message || t('otp.invalidMobile', 'Enter a valid mobile number.'));
      }
    } finally {
      if (reqSeq === otpSeqRef.current) setIsLoading(false);
    }
  };

  const submitOtp = async (code) => {
    const liveLockoutRem = remainingSecondsUntil(lockoutDeadlineRef.current);
    if (isLockedOut || liveLockoutRem > 0) {
      setError('Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.');
      return;
    }

    const liveOtpRem = remainingSecondsUntil(otpDeadlineRef.current);
    if (isOtpExpired || liveOtpRem <= 0 || expiresIn <= 0) {
      expireOtp('Your OTP has expired. Please request a new OTP.');
      return;
    }

    const reqSeq = otpSeqRef.current;
    const num = normalisePhone(mobileNumber);
    setError('');
    setIsLoading(true);

    try {
      const response = await api.post('/otp/verify', { phone: num, otp: code });
      if (reqSeq !== otpSeqRef.current) return;
      if (response.data.success) {
        otpDeadlineRef.current = 0;
        expiredMessageDeadlineRef.current = 0;
        expiredMsgRef.current = '';
        lockoutDeadlineRef.current = 0;
        clearOtpTimers(num);
        setIsOtpExpired(false);
        setIsLockedOut(false);
        setLockoutIn(0);
        setPhase('verified');
      }
    } catch (err) {
      if (reqSeq !== otpSeqRef.current) return;
      const resData = err.response?.data || {};
      const status = err.response?.status;

      if (status === 429 && (resData.code === 'OTP_LOCKED' || resData.lockoutRemaining > 0)) {
        const rem = resData.lockoutRemaining || 900;
        otpDeadlineRef.current = 0;
        expiredMessageDeadlineRef.current = 0;
        expiredMsgRef.current = '';
        lockoutDeadlineRef.current = Date.now() + rem * 1000;
        setIsLockedOut(true);
        setIsOtpExpired(false);
        setLockoutIn(rem);
        saveOtpTimers(num, {
          expiresAt: null,
          resendAvailableAt: null,
          lockedUntil: resData.lockedUntil || new Date(Date.now() + rem * 1000).toISOString(),
        });
        setError(resData.message || 'Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.');
        setOtp(['', '', '', '', '', '']);
      } else if (resData.code === 'OTP_EXPIRED') {
        expireOtp(resData.message || 'Your OTP has expired. Please request a new OTP.');
      } else {
        setError(resData.message || t('otp.invalidOtp', 'Invalid verification code. Please try again.'));
        setOtp(['', '', '', '', '', '']);
        setTimeout(() => inputRefs.current[0]?.focus(), 50);
      }
    } finally {
      if (reqSeq === otpSeqRef.current) setIsLoading(false);
    }
  };

  const handleOtpChange = (index, raw) => {
    if (isLoading || isLockedOut || isOtpExpired) return;
    const value = raw.replace(/\D/g, '');
    const next = [...otp];
    next[index] = value.slice(-1) || '';
    setOtp(next);

    if (value && index < 5) inputRefs.current[index + 1]?.focus();

    const joined = next.join('');
    if (joined.length === 6) submitOtp(joined);
    else if (error) setError('');
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) inputRefs.current[index - 1]?.focus();
  };

  // Direct Pay / Instant Demo Confirmation
  const handleInstantConfirm = async () => {
    setStatusState({ type: 'success', message: 'Submitting application & processing payment...' });
    const orderId = `PAY-${Date.now()}`;
    try {
      if (onSuccess) {
        await onSuccess(orderId, mobileNumber);
      }
    } catch (err) {
      setStatusState({
        type: 'error',
        message: err.response?.data?.message || err.message || 'Payment failed. Please try again.',
      });
    }
  };

  // PayHere Sandbox Modal Flow
  const handlePayHerePayment = async () => {
    setStatusState({ type: 'success', message: 'Opening PayHere Sandbox Gateway...' });
    const orderId = `PAY-${Date.now()}`;

    try {
      // 1. Load PayHere SDK and request parameters (stay on Step 4)
      await loadPayHereSdk();
      const res = await api.post('/payment/create', {
        orderId,
        amount: totalAmount,
        currency: 'LKR',
        itemTitle: 'SLTMobitel Service Payment',
        customerDetails: { phone: mobileNumber },
      });

      const paymentParams = res.data;
      if (window.payhere && paymentParams.hash) {
        // 2. Only submit application & navigate when payment is actually completed
        window.payhere.onCompleted = async function (completedOrderId) {
          setStatusState({ type: 'success', message: 'Payment verified! Submitting your application...' });
          try {
            if (onSuccess) {
              await onSuccess(completedOrderId || orderId, mobileNumber);
            }
          } catch (submitErr) {
            setStatusState({
              type: 'error',
              message: submitErr.response?.data?.message || submitErr.message || 'Payment confirmed, but application submission encountered an issue. Please contact support.',
            });
          }
        };

        // 3. If customer dismisses modal without paying, stay on Step 4
        window.payhere.onDismissed = function () {
          setStatusState({
            type: 'error',
            message: 'Payment was dismissed. You can retry or choose Instant Confirm.',
          });
        };

        // 4. If payment fails/cancels, stay on Step 4
        window.payhere.onError = function (error) {
          setStatusState({
            type: 'error',
            message: 'Payment error: ' + (error || 'Transaction could not be completed. Please retry.'),
          });
        };

        // 5. Open PayHere popup on Step 4
        window.payhere.startPayment({
          sandbox: true,
          merchant_id: paymentParams.merchant_id,
          return_url: paymentParams.return_url,
          cancel_url: paymentParams.cancel_url,
          notify_url: paymentParams.notify_url,
          order_id: paymentParams.order_id,
          items: 'SLTMobitel Service Payment',
          amount: paymentParams.amount || totalAmount,
          currency: 'LKR',
          hash: paymentParams.hash,
          first_name: 'Customer',
          last_name: '',
          email: 'customer@slt.lk',
          phone: `0${mobileNumber}`,
          address: 'Colombo',
          city: 'Colombo',
          country: 'Sri Lanka',
        });
        return;
      }
    } catch (err) {
      setStatusState({
        type: 'error',
        message: err.response?.data?.message || err.message || 'Payment failed. Please try again.',
      });
    }
  };

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', textAlign: 'center' }}>
      {/* Hidden input so parent form can read the authenticated number */}
      {phase === 'verified' && <input type="hidden" name="verifiedMobile" value={mobileNumber} />}

      <AnimatePresence mode="wait">
        {phase === 'mobile' && (
          <motion.div key="mobile" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: 'rgba(15, 87, 168, 0.1)', color: 'var(--slt-blue)', display: 'grid', placeItems: 'center', margin: '0 auto 1.5rem' }}>
              <FiSmartphone size={32} />
            </div>
            <h3 style={{ color: 'var(--slt-blue)', marginBottom: '0.5rem' }}>{t('payment.authTitle', 'Authorization')}</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>{t('payment.authSubtitle', 'Please enter your mobile number to authorize this request.')}</p>

            <div className="form-group" style={{ textAlign: 'left', maxWidth: '400px', margin: '0 auto' }}>
              <label className="form-label">{t('login.mobileLabel', 'Mobile Number')}</label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }}>+94</span>
                <input type="tel" className="form-control" style={{ paddingLeft: '3.5rem', fontSize: '1.1rem', letterSpacing: '0.06em' }} placeholder="7X XXX XXXX" value={mobileNumber} onChange={(e) => setMobileNumber(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleMobileSubmit(e)} maxLength="10" />
              </div>
              {error && <p style={{ color: 'var(--danger)', fontSize: '0.85rem', marginTop: '0.5rem' }}>{error}</p>}

              <button type="button" className="btn btn-primary" style={{ width: '100%', marginTop: '1.5rem', height: '48px', display: 'flex', justifyContent: 'center', alignItems: 'center' }} onClick={handleMobileSubmit} disabled={isLoading}>
                {isLoading ? <SLTLoader size={24} /> : t('payment.sendOtp', 'Send OTP')}
              </button>
            </div>
          </motion.div>
        )}

        {phase === 'otp' && (
          <motion.div key="otp" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: 'rgba(15, 87, 168, 0.1)', color: 'var(--slt-blue)', display: 'grid', placeItems: 'center', margin: '0 auto 1.5rem' }}>
              <FiShield size={32} />
            </div>
            <h3 style={{ color: 'var(--slt-blue)', marginBottom: '0.5rem' }}>{t('payment.enterCodeTitle', 'Enter Verification Code')}</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>{t('payment.sentCodeTo', 'We sent a 6-digit code to')} <strong>+94 {mobileNumber}</strong></p>

            {/* 15-Minute Lockout Banner */}
            {isLockedOut && (
              <div
                role="alert"
                style={{
                  backgroundColor: '#fff1f2',
                  border: '1.5px solid #fecdd3',
                  color: '#be123c',
                  padding: '0.85rem 1rem',
                  borderRadius: 'var(--radius-lg)',
                  marginBottom: '1.25rem',
                  textAlign: 'center',
                  fontWeight: 600,
                  fontSize: '0.88rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem', marginBottom: '0.35rem' }}>
                  <FiLock size={16} />
                  <span>{t('login.phoneLockedMsg', 'Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.')}</span>
                </div>
                <div style={{ color: '#9f1239', fontWeight: 700, fontSize: '0.95rem' }}>
                  {t('login.tryAgainIn', { time: formatTimer(lockoutIn), defaultValue: `OTP verification locked. Try again in ${formatTimer(lockoutIn)}` })}
                </div>
              </div>
            )}

            {/* 5-Minute Expiry Countdown */}
            {!isLockedOut && (
              <div style={{ marginBottom: '1.25rem', fontSize: '0.88rem' }}>
                {isOtpExpired ? (
                  <span style={{ color: '#b42318', fontWeight: 700 }}>
                    {t('login.otpExpiredTag', 'OTP expired')}
                  </span>
                ) : (
                  <span style={{ color: '#0a4b8c', fontWeight: 700 }}>
                    {t('login.otpExpiresIn', { time: formatTimer(expiresIn), defaultValue: `OTP expires in ${formatTimer(expiresIn)}` })}
                  </span>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', marginBottom: '1.5rem' }}>
              {otp.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => (inputRefs.current[i] = el)}
                  type="tel"
                  inputMode="numeric"
                  maxLength={1}
                  value={d}
                  onChange={(e) => handleOtpChange(i, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(i, e)}
                  style={{
                    width: '48px', height: '56px', fontSize: '1.5rem', textAlign: 'center', borderRadius: 'var(--radius)',
                    border: '1.5px solid var(--grey-300)',
                    background: 'var(--paper)',
                    boxShadow: 'var(--shadow-md)'
                  }}
                  disabled={isLoading || isLockedOut || isOtpExpired}
                />
              ))}
            </div>

            {error && <p style={{ color: 'var(--danger)', fontSize: '0.85rem', marginBottom: '1rem', fontWeight: 700 }}>{error}</p>}

            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '1.25rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ border: 'none', background: 'transparent' }}
                onClick={() => {
                  otpSeqRef.current += 1;
                  otpDeadlineRef.current = 0;
                  expiredMessageDeadlineRef.current = 0;
                  expiredMsgRef.current = '';
                  setPhase('mobile');
                  setOtp(['', '', '', '', '', '']);
                  setIsOtpExpired(false);
                  setError('');
                }}
                disabled={isLoading}
              >
                {t('payment.changeNumber', 'Change Number')}
              </button>

              {/* Resend section: visible immediately AFTER OTP has expired */}
              {isOtpExpired && !isLockedOut && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--blue-600)',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                    onClick={handleMobileSubmit}
                    disabled={isLoading}
                    id="btn-resend-payment-otp"
                  >
                    {isLoading ? t('login.sending', 'Sending…') : t('login.resendOtp', 'Resend OTP')}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {phase === 'verified' && (
          <motion.div key="verified" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: 'rgba(0,166,80,0.1)', color: 'var(--green-text)', display: 'grid', placeItems: 'center', margin: '0 auto 1.25rem' }}>
              <FiCheckCircle size={30} />
            </div>
            <h3 style={{ color: 'var(--green-text)', marginBottom: '0.35rem', fontSize: '1.35rem' }}>{t('payment.verificationComplete', 'Verification Complete')}</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1.75rem', fontSize: '0.92rem' }}>{t('payment.chooseMethod', 'Choose your preferred payment method to complete the connection request.')}</p>

            <p style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: 'var(--text-sm)', color: 'var(--grey-600)', textAlign: 'left', marginBottom: '1.5rem' }}>
              <FiLock size={16} aria-hidden="true" style={{ flex: 'none', color: 'var(--blue-600)' }} />
              <span>{t('payment.securedByPayHere', 'Secured by PayHere. Cards (Visa, MasterCard, AMEX) and eZ Cash, mCash, FriMi and Genie are accepted.')}</span>
            </p>

            {/* Digital Receipt Breakdown */}
            <div
              style={{
                padding: '1.75rem 1.5rem', borderRadius: 'var(--radius-lg)', textAlign: 'left', marginBottom: '1.75rem',
                backgroundColor: 'var(--paper)',
                boxShadow: 'var(--shadow-md)',
                border: '1px solid var(--grey-200)',
                position: 'relative'
              }}
            >
              <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
                <h4 style={{ margin: 0, color: '#131f33', fontSize: 'var(--text-lg)' }}>{t('cart.orderSummary', 'Order summary')}</h4>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.75rem', borderBottom: parsedFee > 0 ? 'none' : '1px solid var(--grey-200)', marginBottom: parsedFee > 0 ? '0.4rem' : '0.75rem' }}>
                <span style={{ color: '#52627a', fontWeight: 500, fontSize: '0.92rem' }}>{amountLabel}</span>
                <span style={{ fontWeight: 700, fontSize: '1.05rem', color: '#131f33' }}>
                  {parsedAmount === 0 ? t('payment.freeZero', 'Rs. 0.00 (Free)') : `Rs. ${formattedPending}`}
                </span>
              </div>

              {parsedFee > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.75rem', borderBottom: '1px solid var(--grey-200)', marginBottom: '0.75rem' }}>
                  <span style={{ color: '#52627a', fontWeight: 500, fontSize: '0.92rem' }}>{feeLabel || t('payment.feeFallback', 'Fee')}</span>
                  <span style={{ fontWeight: 700, fontSize: '1.05rem', color: '#131f33' }}>Rs. {formattedFee}</span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.85rem', borderBottom: '1px solid #eef2f7', marginBottom: '0.85rem' }}>
                <span style={{ color: '#131f33', fontWeight: 700, fontSize: '1.05rem' }}>{t('payment.totalAmountDue', 'Total Amount Due')}</span>
                <span style={{ fontWeight: 700, fontSize: '1.25rem', color: totalAmount <= 0 ? 'var(--green-600, #16a34a)' : '#0056a2' }}>
                  {totalAmount <= 0 ? t('payment.waivedZero', 'Rs. 0.00 (Waived)') : `Rs. ${formattedAmount}`}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#52627a', fontWeight: 500, fontSize: '0.88rem' }}>{t('payment.gatewayMode', 'Gateway Mode')}</span>
                <span style={{ fontWeight: 700, color: '#0f7a4d', fontSize: '0.88rem' }}>
                  {totalAmount <= 0 ? t('payment.directConfirmation', 'Direct Confirmation (Zero Due)') : t('payment.payHereVerified', 'PayHere Sandbox Verified')}
                </span>
              </div>
            </div>

            {statusState.message && (
              <div style={{ padding: '0.85rem 1rem', borderRadius: 'var(--radius)', marginBottom: '1.25rem', backgroundColor: statusState.type === 'error' ? '#fef3f2' : '#f1faf1', color: statusState.type === 'error' ? '#b42318' : '#0f7a4d', border: `1px solid ${statusState.type === 'error' ? '#f5c2bd' : '#c9ebc8'}`, fontSize: '0.92rem', fontWeight: 600 }}>
                {statusState.message}
              </div>
            )}

            {/* Action Buttons: Free Instant Confirmation OR PayHere Sandbox Gateway */}
            {totalAmount <= 0 ? (
              <button
                type="button"
                className="btn btn-primary"
                style={{
                  height: '52px',
                  width: '100%',
                  fontSize: '1.05rem',
                  fontWeight: 700,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '0.65rem',
                  backgroundColor: 'var(--green-600, #16a34a)',
                  borderRadius: 'var(--radius)',
                  boxShadow: 'var(--shadow-md)',
                  border: 'none',
                  color: '#ffffff',
                  cursor: 'pointer',
                }}
                onClick={handleInstantConfirm}
              >
                <FiCheckCircle size={20} />
                {t('payment.confirmFreeBtn', 'Confirm Application (Free Installation — Rs. 0.00 Due)')}
              </button>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{
                    height: '52px',
                    fontSize: '1.05rem',
                    fontWeight: 700,
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    gap: '0.65rem',
                    backgroundColor: 'var(--blue-600)',
                    borderRadius: 'var(--radius)',
                    boxShadow: 'var(--shadow-md)',
                  }}
                  onClick={handlePayHerePayment}
                >
                  <FiCreditCard size={20} />
                  {t('payment.payViaPayHere', { amount: formattedAmount, defaultValue: `Pay Rs. ${formattedAmount} via PayHere Gateway` })}
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{
                    height: '46px',
                    fontSize: '0.92rem',
                    fontWeight: 700,
                    backgroundColor: 'var(--grey-50)',
                    color: 'var(--grey-800)',
                    border: '1.5px solid var(--grey-300)',
                    borderRadius: 'var(--radius)',
                  }}
                  onClick={handleInstantConfirm}
                >
                  {t('payment.instantConfirmBtn', 'Instant Confirm (Demo / Teleshop Pay)')}
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

