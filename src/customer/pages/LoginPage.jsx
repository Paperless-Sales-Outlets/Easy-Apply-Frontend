import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  FiSmartphone,
  FiMail,
  FiShield,
  FiZap,
  FiHeadphones,
  FiRefreshCw,
  FiCheck,
  FiArrowRight,
  FiAlertCircle,
  FiLock,
  FiGlobe,
} from 'react-icons/fi';
import './SignUpPage.css';
import signupBgImage from '../../assets/team_laptop.jpg';
import sltlogoOnly from '../../assets/sltlogoOnly.png';
import api from '../../shared/utils/api';
import { saveSession, SESSION_EXPIRED_KEY } from '../../shared/utils/authSession';
import { storeDraftToken } from '../services/draftService';
import {
  OTP_EXPIRED_MESSAGE_TTL_MS,
  formatTimer,
  saveOtpTimers,
  getOtpTimers,
  clearOtpTimers,
  clearExpiredOtpTimers,
  cleanupExpiredOtpStorage,
  remainingSecondsUntil,
} from '../../shared/utils/otpSecurity';

const OTP_EXPIRY_SECONDS = 300;
const OTP_LENGTH = 6;

/**
 * Format phone string (up to 9 digits) into "7X XXX XXXX" for clean visual display
 */
function formatPhoneDisplay(raw) {
  const digits = (raw || '').replace(/\D/g, '').slice(0, 9);
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)} ${digits.slice(2)}`;
  return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
}

const SLTBrandLogo = () => (
  <div className="login-brand-logo" role="img" aria-label="SLTMobitel — The Connection">
    <img src={sltlogoOnly} alt="SLTMobitel Emblem" className="login-brand-emblem" />
    <div className="login-brand-text">
      <div className="login-brand-title">
        <span className="brand-slt">SLT</span>
        <span className="brand-mobitel">MOBITEL</span>
      </div>
      <span className="login-brand-tagline">The Connection</span>
    </div>
  </div>
);

/**
 * Look up the SLT connections behind a phone number so the rest of the app
 * knows whether this customer may use the existing-customer services.
 */
async function fetchSltAccounts(phone) {
  try {
    const res = await api.post('/customers/lookup', { phoneNumber: phone });
    const { customerExists, customers } = res.data || {};
    return customerExists && Array.isArray(customers) ? customers : [];
  } catch {
    return [];
  }
}

/**
 * Streamlined Progressive Sign-in & Verification Gateway
 * 1. Mobile verification with inline OTP and segmented +94 country code.
 * 2. Progressive reveal for email verification.
 * 3. Deliberate "Continue to Application ->" primary CTA once verified.
 */
export default function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/';

  // Inactivity Session Expired Banner Message
  const [sessionExpiredMsg] = useState(() => {
    const fromState = location.state?.message || (location.state?.sessionExpired ? 'Your session has expired due to inactivity. Please log in again.' : '');
    const fromStorage = sessionStorage.getItem(SESSION_EXPIRED_KEY);
    const msg = fromState || fromStorage || '';
    if (fromStorage) {
      try { sessionStorage.removeItem(SESSION_EXPIRED_KEY); } catch { /* storage unavailable */ }
    }
    return msg;
  });

  // Input states (raw values)
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  // Verification states
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);

  // Mobile OTP state
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneOtp, setPhoneOtp] = useState(Array(OTP_LENGTH).fill(''));
  const [phoneExpiresIn, setPhoneExpiresIn] = useState(OTP_EXPIRY_SECONDS);
  const [phoneLockoutIn, setPhoneLockoutIn] = useState(0);
  const [phoneOtpExpired, setPhoneOtpExpired] = useState(false);
  const [phoneLockedOut, setPhoneLockedOut] = useState(false);
  const [phoneSending, setPhoneSending] = useState(false);
  const [phoneVerifying, setPhoneVerifying] = useState(false);
  const [phoneError, setPhoneError] = useState('');

  // Email OTP state
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtp, setEmailOtp] = useState(Array(OTP_LENGTH).fill(''));
  const [emailExpiresIn, setEmailExpiresIn] = useState(OTP_EXPIRY_SECONDS);
  const [emailLockoutIn, setEmailLockoutIn] = useState(0);
  const [emailOtpExpired, setEmailOtpExpired] = useState(false);
  const [emailLockedOut, setEmailLockedOut] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailVerifying, setEmailVerifying] = useState(false);
  const [emailError, setEmailError] = useState('');

  // Submission state
  const [submittingFinal, setSubmittingFinal] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [generalError, setGeneralError] = useState('');

  // Input & OTP refs
  const phoneOtpRefs = useRef([]);
  const emailOtpRefs = useRef([]);
  const emailInputRef = useRef(null);
  // Token from the mobile OTP check that lets this customer save and resume a
  // New Connection application. Kept with the number it was issued for.
  const draftTokenRef = useRef(null);

  // Authoritative deadlines & sequence counters so timers recover cleanly across
  // tab throttling/sleep and stale async responses cannot interfere with new OTPs.
  const phoneRef = useRef(phone);
  phoneRef.current = phone;
  const emailRef = useRef(email);
  emailRef.current = email;
  const prevPhoneTargetRef = useRef('');
  const prevEmailTargetRef = useRef('');
  const phoneDeadlineRef = useRef(0);
  const phoneExpiredMessageDeadlineRef = useRef(0);
  const phoneExpiredMsgRef = useRef('');
  const phoneLockoutDeadlineRef = useRef(0);
  const phoneOtpSeqRef = useRef(0);
  const emailDeadlineRef = useRef(0);
  const emailExpiredMessageDeadlineRef = useRef(0);
  const emailExpiredMsgRef = useRef('');
  const emailLockoutDeadlineRef = useRef(0);
  const emailOtpSeqRef = useRef(0);

  // Sweep >1 hour expired OTP entries on mount so stale browser restarts never resurrect them
  useEffect(() => {
    cleanupExpiredOtpStorage();
  }, []);

  const resolveExpiredMessageDeadline = (prevExpiryMs, target) => {
    const now = Date.now();
    if (prevExpiryMs && prevExpiryMs <= now) {
      return prevExpiryMs + OTP_EXPIRED_MESSAGE_TTL_MS;
    }
    if (prevExpiryMs && prevExpiryMs > now) {
      if (target) {
        const nowIso = new Date(now).toISOString();
        saveOtpTimers(target, { expiresAt: nowIso, resendAvailableAt: nowIso });
      }
      return now + OTP_EXPIRED_MESSAGE_TTL_MS;
    }
    const stored = target ? getOtpTimers(target) : null;
    if (stored?.expiredMessageClearAt) return stored.expiredMessageClearAt;
    if (target) {
      const nowIso = new Date(now).toISOString();
      saveOtpTimers(target, { expiresAt: nowIso, resendAvailableAt: nowIso });
    }
    return now + OTP_EXPIRED_MESSAGE_TTL_MS;
  };

  const clearExpiredPhoneMessage = () => {
    phoneDeadlineRef.current = 0;
    phoneExpiredMessageDeadlineRef.current = 0;
    const digits = phoneRef.current.replace(/\D/g, '');
    if (digits.length === 9) clearExpiredOtpTimers(digits);
    const msgToClear = phoneExpiredMsgRef.current;
    phoneExpiredMsgRef.current = '';
    setPhoneOtpSent(false);
    setPhoneOtpExpired(false);
    setPhoneOtp(Array(OTP_LENGTH).fill(''));
    setPhoneExpiresIn(OTP_EXPIRY_SECONDS);
    if (msgToClear) {
      setPhoneError((prev) => (prev === msgToClear ? '' : prev));
    }
  };

  const clearExpiredEmailMessage = () => {
    emailDeadlineRef.current = 0;
    emailExpiredMessageDeadlineRef.current = 0;
    const trimmed = emailRef.current.trim().toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) clearExpiredOtpTimers(trimmed);
    const msgToClear = emailExpiredMsgRef.current;
    emailExpiredMsgRef.current = '';
    setEmailOtpSent(false);
    setEmailOtpExpired(false);
    setEmailOtp(Array(OTP_LENGTH).fill(''));
    setEmailExpiresIn(OTP_EXPIRY_SECONDS);
    if (msgToClear) {
      setEmailError((prev) => (prev === msgToClear ? '' : prev));
    }
  };

  const expirePhoneOtp = (message = 'Your OTP has expired. Please request a new OTP.') => {
    const prevExpiryMs = phoneDeadlineRef.current;
    phoneDeadlineRef.current = 0;
    const digits = phoneRef.current.replace(/\D/g, '');
    const validTarget = digits.length === 9 ? digits : null;
    const clearAtMs = resolveExpiredMessageDeadline(prevExpiryMs, validTarget);

    if (Date.now() >= clearAtMs) {
      phoneExpiredMsgRef.current = message;
      clearExpiredPhoneMessage();
      return;
    }

    phoneExpiredMessageDeadlineRef.current = clearAtMs;
    phoneExpiredMsgRef.current = message;
    setPhoneExpiresIn(0);
    setPhoneOtpExpired(true);
    setPhoneOtp(Array(OTP_LENGTH).fill(''));
    setPhoneError(message);
  };

  const expireEmailOtp = (message = 'Your OTP has expired. Please request a new OTP.') => {
    const prevExpiryMs = emailDeadlineRef.current;
    emailDeadlineRef.current = 0;
    const trimmed = emailRef.current.trim().toLowerCase();
    const validTarget = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : null;
    const clearAtMs = resolveExpiredMessageDeadline(prevExpiryMs, validTarget);

    if (Date.now() >= clearAtMs) {
      emailExpiredMsgRef.current = message;
      clearExpiredEmailMessage();
      return;
    }

    emailExpiredMessageDeadlineRef.current = clearAtMs;
    emailExpiredMsgRef.current = message;
    setEmailExpiresIn(0);
    setEmailOtpExpired(true);
    setEmailOtp(Array(OTP_LENGTH).fill(''));
    setEmailError(message);
  };

  // Restore active OTP timers and lockout state from localStorage on phone change or refresh
  useEffect(() => {
    const digits = phone.replace(/\D/g, '');
    if (digits !== prevPhoneTargetRef.current) {
      prevPhoneTargetRef.current = digits;
      phoneOtpSeqRef.current += 1;
      phoneDeadlineRef.current = 0;
      phoneExpiredMessageDeadlineRef.current = 0;
      phoneExpiredMsgRef.current = '';
      phoneLockoutDeadlineRef.current = 0;
      setPhoneOtpSent(false);
      setPhoneOtpExpired(false);
      setPhoneOtp(Array(OTP_LENGTH).fill(''));
      setPhoneExpiresIn(OTP_EXPIRY_SECONDS);
      setPhoneLockedOut(false);
      setPhoneLockoutIn(0);
      setPhoneError('');
    }

    if (digits.length === 9) {
      const timers = getOtpTimers(digits);
      if (timers.lockoutIn > 0) {
        phoneLockoutDeadlineRef.current = Date.now() + timers.lockoutIn * 1000;
        setPhoneLockedOut(true);
        setPhoneLockoutIn(timers.lockoutIn);
        setPhoneError('Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.');
      }

      if (timers.expiresIn > 0) {
        const expMs = timers.expiresAt ? new Date(timers.expiresAt).getTime() : 0;
        phoneDeadlineRef.current = Number.isFinite(expMs) && expMs > Date.now()
          ? expMs
          : Date.now() + timers.expiresIn * 1000;
        phoneExpiredMessageDeadlineRef.current = 0;
        phoneExpiredMsgRef.current = '';
        setPhoneOtpSent(true);
        setPhoneExpiresIn(timers.expiresIn);
        setPhoneOtpExpired(false);
      } else if (timers.isExpired && timers.expiredMessageClearAt && timers.expiredMessageClearAt > Date.now()) {
        // Restore only within the 1-hour window anchored to the original OTP expiry time
        const msg = 'Your OTP has expired. Please request a new OTP.';
        phoneDeadlineRef.current = 0;
        phoneExpiredMessageDeadlineRef.current = timers.expiredMessageClearAt;
        phoneExpiredMsgRef.current = msg;
        setPhoneOtpSent(true);
        setPhoneExpiresIn(0);
        setPhoneOtpExpired(true);
        setPhoneOtp(Array(OTP_LENGTH).fill(''));
        setPhoneError(msg);
      }
    }
  }, [phone]);

  // Background cleanup: automatically clear expired mobile OTP message 1 hour after expiration
  useEffect(() => {
    if (!phoneOtpSent || !phoneOtpExpired || phoneLockedOut) return undefined;

    const syncExpiredMessage = () => {
      if (!phoneExpiredMessageDeadlineRef.current || Date.now() >= phoneExpiredMessageDeadlineRef.current) {
        clearExpiredPhoneMessage();
        return true;
      }
      return false;
    };

    if (syncExpiredMessage()) return undefined;

    const remainingMs = Math.max(0, phoneExpiredMessageDeadlineRef.current - Date.now());
    const timer = setTimeout(syncExpiredMessage, remainingMs);
    window.addEventListener('focus', syncExpiredMessage);
    document.addEventListener('visibilitychange', syncExpiredMessage);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', syncExpiredMessage);
      document.removeEventListener('visibilitychange', syncExpiredMessage);
    };
  }, [phoneOtpSent, phoneOtpExpired, phoneLockedOut]);

  // 15-Minute Lockout Countdown: computed from deadline timestamp to survive tab throttling
  useEffect(() => {
    if (!phoneLockedOut) return undefined;
    const syncLockout = () => {
      const rem = remainingSecondsUntil(phoneLockoutDeadlineRef.current);
      setPhoneLockoutIn(rem);
      if (rem <= 0) {
        phoneLockoutDeadlineRef.current = 0;
        const digits = phoneRef.current.replace(/\D/g, '');
        if (digits.length === 9) clearExpiredOtpTimers(digits);
        setPhoneLockedOut(false);
        setPhoneError('');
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
  }, [phoneLockedOut]);

  // 5-Minute OTP Expiry Countdown for Mobile: computed from deadline timestamp
  useEffect(() => {
    if (!phoneOtpSent || phoneVerified || phoneLockedOut || phoneOtpExpired) return undefined;
    const syncExpiry = () => {
      if (!phoneDeadlineRef.current) return;
      const rem = remainingSecondsUntil(phoneDeadlineRef.current);
      setPhoneExpiresIn(rem);
      if (rem <= 0) {
        expirePhoneOtp();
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
  }, [phoneOtpSent, phoneVerified, phoneLockedOut, phoneOtpExpired]);

  // Restore active OTP timers and lockout state from localStorage on email change or refresh
  useEffect(() => {
    const trimmed = email.trim().toLowerCase();
    if (trimmed !== prevEmailTargetRef.current) {
      prevEmailTargetRef.current = trimmed;
      emailOtpSeqRef.current += 1;
      emailDeadlineRef.current = 0;
      emailExpiredMessageDeadlineRef.current = 0;
      emailExpiredMsgRef.current = '';
      emailLockoutDeadlineRef.current = 0;
      setEmailOtpSent(false);
      setEmailOtpExpired(false);
      setEmailOtp(Array(OTP_LENGTH).fill(''));
      setEmailExpiresIn(OTP_EXPIRY_SECONDS);
      setEmailLockedOut(false);
      setEmailLockoutIn(0);
      setEmailError('');
    }

    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      const timers = getOtpTimers(trimmed);
      if (timers.lockoutIn > 0) {
        emailLockoutDeadlineRef.current = Date.now() + timers.lockoutIn * 1000;
        setEmailLockedOut(true);
        setEmailLockoutIn(timers.lockoutIn);
        setEmailError('Too many incorrect OTP attempts. Email verification is locked for 15 minutes.');
      }

      if (timers.expiresIn > 0) {
        const expMs = timers.expiresAt ? new Date(timers.expiresAt).getTime() : 0;
        emailDeadlineRef.current = Number.isFinite(expMs) && expMs > Date.now()
          ? expMs
          : Date.now() + timers.expiresIn * 1000;
        emailExpiredMessageDeadlineRef.current = 0;
        emailExpiredMsgRef.current = '';
        setEmailOtpSent(true);
        setEmailExpiresIn(timers.expiresIn);
        setEmailOtpExpired(false);
      } else if (timers.isExpired && timers.expiredMessageClearAt && timers.expiredMessageClearAt > Date.now()) {
        const msg = 'Your OTP has expired. Please request a new OTP.';
        emailDeadlineRef.current = 0;
        emailExpiredMessageDeadlineRef.current = timers.expiredMessageClearAt;
        emailExpiredMsgRef.current = msg;
        setEmailOtpSent(true);
        setEmailExpiresIn(0);
        setEmailOtpExpired(true);
        setEmailOtp(Array(OTP_LENGTH).fill(''));
        setEmailError(msg);
      }
    }
  }, [email]);

  // Background cleanup: automatically clear expired email OTP message 1 hour after expiration
  useEffect(() => {
    if (!emailOtpSent || !emailOtpExpired || emailLockedOut) return undefined;

    const syncExpiredMessage = () => {
      if (!emailExpiredMessageDeadlineRef.current || Date.now() >= emailExpiredMessageDeadlineRef.current) {
        clearExpiredEmailMessage();
        return true;
      }
      return false;
    };

    if (syncExpiredMessage()) return undefined;

    const remainingMs = Math.max(0, emailExpiredMessageDeadlineRef.current - Date.now());
    const timer = setTimeout(syncExpiredMessage, remainingMs);
    window.addEventListener('focus', syncExpiredMessage);
    document.addEventListener('visibilitychange', syncExpiredMessage);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', syncExpiredMessage);
      document.removeEventListener('visibilitychange', syncExpiredMessage);
    };
  }, [emailOtpSent, emailOtpExpired, emailLockedOut]);

  // 15-Minute Lockout Countdown for Email: computed from deadline timestamp
  useEffect(() => {
    if (!emailLockedOut) return undefined;
    const syncLockout = () => {
      const rem = remainingSecondsUntil(emailLockoutDeadlineRef.current);
      setEmailLockoutIn(rem);
      if (rem <= 0) {
        emailLockoutDeadlineRef.current = 0;
        const trimmed = emailRef.current.trim().toLowerCase();
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) clearExpiredOtpTimers(trimmed);
        setEmailLockedOut(false);
        setEmailError('');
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
  }, [emailLockedOut]);

  // 5-Minute OTP Expiry Countdown for Email: computed from deadline timestamp
  useEffect(() => {
    if (!emailOtpSent || emailVerified || emailLockedOut || emailOtpExpired) return undefined;
    const syncExpiry = () => {
      if (!emailDeadlineRef.current) return;
      const rem = remainingSecondsUntil(emailDeadlineRef.current);
      setEmailExpiresIn(rem);
      if (rem <= 0) {
        expireEmailOtp();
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
  }, [emailOtpSent, emailVerified, emailLockedOut, emailOtpExpired]);

  // When phone is verified, smoothly focus the email input
  useEffect(() => {
    if (phoneVerified && !emailVerified) {
      const t = setTimeout(() => emailInputRef.current?.focus(), 180);
      return () => clearTimeout(t);
    }
  }, [phoneVerified, emailVerified]);

  // Send Mobile OTP
  const handleSendPhoneOtp = async () => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length !== 9) {
      setPhoneError('Please enter a valid 9-digit mobile number');
      return;
    }

    if (phoneSending || phoneVerifying) return;

    const liveLockoutRem = remainingSecondsUntil(phoneLockoutDeadlineRef.current);
    if (phoneLockedOut || liveLockoutRem > 0) {
      const rem = liveLockoutRem || phoneLockoutIn;
      setPhoneError(`Too many incorrect OTP attempts. OTP verification is locked for 15 minutes. Try again in ${formatTimer(rem)}`);
      return;
    }

    const liveOtpRem = remainingSecondsUntil(phoneDeadlineRef.current);
    if (phoneOtpSent && !phoneOtpExpired && liveOtpRem > 0) {
      setPhoneError('A valid OTP has already been sent. Please wait for it to expire before requesting a new one.');
      return;
    }

    clearExpiredOtpTimers(digits);
    phoneDeadlineRef.current = 0;
    phoneExpiredMessageDeadlineRef.current = 0;
    phoneExpiredMsgRef.current = '';
    const reqSeq = ++phoneOtpSeqRef.current;

    setPhoneError('');
    setGeneralError('');
    setPhoneOtp(Array(OTP_LENGTH).fill(''));
    setPhoneSending(true);

    try {
      const res = await api.post('/otp/send', { phone: digits });
      if (reqSeq !== phoneOtpSeqRef.current) return;
      const data = res.data;
      const ttl = Math.max(1, Number(data.expiresIn) || OTP_EXPIRY_SECONDS);
      const expiresAt = data.expiresAt || new Date(Date.now() + ttl * 1000).toISOString();
      const parsedExpMs = new Date(expiresAt).getTime();

      saveOtpTimers(digits, {
        expiresAt,
        resendAvailableAt: data.resendAvailableAt || expiresAt,
        lockedUntil: null,
      });

      phoneDeadlineRef.current = Number.isFinite(parsedExpMs) && parsedExpMs > Date.now()
        ? parsedExpMs
        : Date.now() + ttl * 1000;
      phoneExpiredMessageDeadlineRef.current = 0;
      phoneExpiredMsgRef.current = '';
      phoneLockoutDeadlineRef.current = 0;
      setPhoneOtp(Array(OTP_LENGTH).fill(''));
      setPhoneOtpSent(true);
      setPhoneOtpExpired(false);
      setPhoneLockedOut(false);
      setPhoneLockoutIn(0);
      setPhoneExpiresIn(ttl);
      setTimeout(() => phoneOtpRefs.current[0]?.focus(), 80);
    } catch (err) {
      if (reqSeq !== phoneOtpSeqRef.current) return;
      const resData = err.response?.data || {};
      if (err.response?.status === 429) {
        if (resData.code === 'OTP_LOCKED' || resData.lockoutRemaining > 0) {
          const rem = resData.lockoutRemaining || 900;
          phoneDeadlineRef.current = 0;
          phoneExpiredMessageDeadlineRef.current = 0;
          phoneExpiredMsgRef.current = '';
          phoneLockoutDeadlineRef.current = Date.now() + rem * 1000;
          setPhoneLockedOut(true);
          setPhoneOtpExpired(false);
          setPhoneLockoutIn(rem);
          saveOtpTimers(digits, {
            expiresAt: null,
            resendAvailableAt: null,
            lockedUntil: resData.lockedUntil || new Date(Date.now() + rem * 1000).toISOString(),
          });
          setPhoneError(resData.message || 'Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.');
        } else if (resData.code === 'OTP_STILL_VALID') {
          const rem = Number(resData.otpRemaining) || 0;
          if (rem > 0) {
            const parsedExpMs = resData.expiresAt ? new Date(resData.expiresAt).getTime() : 0;
            phoneDeadlineRef.current = Number.isFinite(parsedExpMs) && parsedExpMs > Date.now()
              ? parsedExpMs
              : Date.now() + rem * 1000;
            phoneExpiredMessageDeadlineRef.current = 0;
            phoneExpiredMsgRef.current = '';
            setPhoneOtpSent(true);
            setPhoneExpiresIn(rem);
            setPhoneOtpExpired(false);
            if (resData.expiresAt) {
              saveOtpTimers(digits, {
                expiresAt: resData.expiresAt,
                resendAvailableAt: resData.resendAvailableAt || resData.expiresAt,
              });
            }
            setPhoneError('A verification code is already active. Please use the code already sent or wait for it to expire.');
            setTimeout(() => phoneOtpRefs.current[0]?.focus(), 80);
          } else {
            setPhoneOtpSent(true);
            expirePhoneOtp();
          }
        } else {
          setPhoneError(resData.message || 'Too many requests. Please wait.');
        }
      } else {
        setPhoneError(resData.message || 'Could not send verification code. Please check your mobile number.');
      }
    } finally {
      if (reqSeq === phoneOtpSeqRef.current) setPhoneSending(false);
    }
  };

  // Submit Mobile OTP
  const submitPhoneOtp = async (code) => {
    const liveLockoutRem = remainingSecondsUntil(phoneLockoutDeadlineRef.current);
    if (phoneLockedOut || liveLockoutRem > 0) {
      setPhoneError(`Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.`);
      return;
    }

    const liveOtpRem = remainingSecondsUntil(phoneDeadlineRef.current);
    if (phoneOtpExpired || liveOtpRem <= 0 || phoneExpiresIn <= 0) {
      expirePhoneOtp('Your OTP has expired. Please request a new OTP.');
      return;
    }

    const reqSeq = phoneOtpSeqRef.current;
    setPhoneVerifying(true);
    setPhoneError('');
    const digits = phone.replace(/\D/g, '');

    try {
      const res = await api.post('/otp/verify', { phone: digits, otp: code });
      if (reqSeq !== phoneOtpSeqRef.current) return;
      draftTokenRef.current = res.data?.draftToken
        ? { phone: digits, token: res.data.draftToken }
        : null;
      phoneDeadlineRef.current = 0;
      phoneExpiredMessageDeadlineRef.current = 0;
      phoneExpiredMsgRef.current = '';
      phoneLockoutDeadlineRef.current = 0;
      clearOtpTimers(digits);
      setPhoneVerified(true);
      setPhoneOtpSent(false);
      setPhoneOtpExpired(false);
      setPhoneLockedOut(false);
      setPhoneLockoutIn(0);
    } catch (err) {
      if (reqSeq !== phoneOtpSeqRef.current) return;
      const resData = err.response?.data || {};
      const status = err.response?.status;

      if (status === 429 && (resData.code === 'OTP_LOCKED' || resData.lockoutRemaining > 0)) {
        const rem = resData.lockoutRemaining || 900;
        phoneDeadlineRef.current = 0;
        phoneExpiredMessageDeadlineRef.current = 0;
        phoneExpiredMsgRef.current = '';
        phoneLockoutDeadlineRef.current = Date.now() + rem * 1000;
        setPhoneLockedOut(true);
        setPhoneOtpExpired(false);
        setPhoneLockoutIn(rem);
        saveOtpTimers(digits, {
          expiresAt: null,
          resendAvailableAt: null,
          lockedUntil: resData.lockedUntil || new Date(Date.now() + rem * 1000).toISOString(),
        });
        setPhoneError(resData.message || 'Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.');
        setPhoneOtp(Array(OTP_LENGTH).fill(''));
      } else if (resData.code === 'OTP_EXPIRED') {
        expirePhoneOtp(resData.message || 'Your OTP has expired. Please request a new OTP.');
      } else {
        setPhoneError(resData.message || 'Invalid or expired verification code.');
        setPhoneOtp(Array(OTP_LENGTH).fill(''));
        setTimeout(() => phoneOtpRefs.current[0]?.focus(), 50);
      }
    } finally {
      if (reqSeq === phoneOtpSeqRef.current) setPhoneVerifying(false);
    }
  };

  const handlePhoneOtpChange = (index, raw) => {
    if (phoneVerifying || phoneOtpExpired || phoneLockedOut) return;
    const val = raw.replace(/\D/g, '').slice(-1) || '';
    const next = [...phoneOtp];
    next[index] = val;
    setPhoneOtp(next);
    if (val && index < OTP_LENGTH - 1) phoneOtpRefs.current[index + 1]?.focus();

    const joined = next.join('');
    if (joined.length === OTP_LENGTH) submitPhoneOtp(joined);
    else if (phoneError) setPhoneError('');
  };

  const handlePhoneOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !phoneOtp[index] && index > 0) phoneOtpRefs.current[index - 1]?.focus();
    else if (e.key === 'ArrowLeft' && index > 0) { e.preventDefault(); phoneOtpRefs.current[index - 1]?.focus(); }
    else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) { e.preventDefault(); phoneOtpRefs.current[index + 1]?.focus(); }
  };

  const handlePhoneOtpPaste = (e) => {
    if (phoneVerifying || phoneOtpExpired || phoneLockedOut) return;
    const text = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!text) return;
    e.preventDefault();
    const next = text.split('').concat(Array(OTP_LENGTH).fill('')).slice(0, OTP_LENGTH);
    setPhoneOtp(next);
    if (next.join('').length === OTP_LENGTH) submitPhoneOtp(next.join(''));
  };

  // Send Email OTP
  const handleSendEmailOtp = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError('Please enter a valid email address');
      return;
    }

    if (emailSending || emailVerifying) return;

    const liveLockoutRem = remainingSecondsUntil(emailLockoutDeadlineRef.current);
    if (emailLockedOut || liveLockoutRem > 0) {
      const rem = liveLockoutRem || emailLockoutIn;
      setEmailError(`Too many incorrect OTP attempts. Email verification is locked for 15 minutes. Try again in ${formatTimer(rem)}`);
      return;
    }

    const liveOtpRem = remainingSecondsUntil(emailDeadlineRef.current);
    if (emailOtpSent && !emailOtpExpired && liveOtpRem > 0) {
      setEmailError('A valid OTP has already been sent. Please wait for it to expire before requesting a new one.');
      return;
    }

    clearExpiredOtpTimers(trimmed);
    emailDeadlineRef.current = 0;
    emailExpiredMessageDeadlineRef.current = 0;
    emailExpiredMsgRef.current = '';
    const reqSeq = ++emailOtpSeqRef.current;

    setEmailError('');
    setGeneralError('');
    setEmailOtp(Array(OTP_LENGTH).fill(''));
    setEmailSending(true);

    try {
      const res = await api.post('/otp/send-email', { email: trimmed });
      if (reqSeq !== emailOtpSeqRef.current) return;
      const data = res.data;
      const ttl = Math.max(1, Number(data.expiresIn) || OTP_EXPIRY_SECONDS);
      const expiresAt = data.expiresAt || new Date(Date.now() + ttl * 1000).toISOString();
      const parsedExpMs = new Date(expiresAt).getTime();

      saveOtpTimers(trimmed, {
        expiresAt,
        resendAvailableAt: data.resendAvailableAt || expiresAt,
        lockedUntil: null,
      });

      emailDeadlineRef.current = Number.isFinite(parsedExpMs) && parsedExpMs > Date.now()
        ? parsedExpMs
        : Date.now() + ttl * 1000;
      emailExpiredMessageDeadlineRef.current = 0;
      emailExpiredMsgRef.current = '';
      emailLockoutDeadlineRef.current = 0;
      setEmailOtp(Array(OTP_LENGTH).fill(''));
      setEmailOtpSent(true);
      setEmailOtpExpired(false);
      setEmailLockedOut(false);
      setEmailLockoutIn(0);
      setEmailExpiresIn(ttl);
      setTimeout(() => emailOtpRefs.current[0]?.focus(), 80);
    } catch (err) {
      if (reqSeq !== emailOtpSeqRef.current) return;
      const resData = err.response?.data || {};
      if (err.response?.status === 429) {
        if (resData.code === 'OTP_LOCKED' || resData.lockoutRemaining > 0) {
          const rem = resData.lockoutRemaining || 900;
          emailDeadlineRef.current = 0;
          emailExpiredMessageDeadlineRef.current = 0;
          emailExpiredMsgRef.current = '';
          emailLockoutDeadlineRef.current = Date.now() + rem * 1000;
          setEmailLockedOut(true);
          setEmailOtpExpired(false);
          setEmailLockoutIn(rem);
          saveOtpTimers(trimmed, {
            expiresAt: null,
            resendAvailableAt: null,
            lockedUntil: resData.lockedUntil || new Date(Date.now() + rem * 1000).toISOString(),
          });
          setEmailError(resData.message || 'Too many incorrect OTP attempts. Email verification is locked for 15 minutes.');
        } else if (resData.code === 'OTP_STILL_VALID') {
          const rem = Number(resData.otpRemaining) || 0;
          if (rem > 0) {
            const parsedExpMs = resData.expiresAt ? new Date(resData.expiresAt).getTime() : 0;
            emailDeadlineRef.current = Number.isFinite(parsedExpMs) && parsedExpMs > Date.now()
              ? parsedExpMs
              : Date.now() + rem * 1000;
            emailExpiredMessageDeadlineRef.current = 0;
            emailExpiredMsgRef.current = '';
            setEmailOtpSent(true);
            setEmailExpiresIn(rem);
            setEmailOtpExpired(false);
            if (resData.expiresAt) {
              saveOtpTimers(trimmed, {
                expiresAt: resData.expiresAt,
                resendAvailableAt: resData.resendAvailableAt || resData.expiresAt,
              });
            }
            setEmailError('A verification code is already active. Please use the code already sent or wait for it to expire.');
            setTimeout(() => emailOtpRefs.current[0]?.focus(), 80);
          } else {
            setEmailOtpSent(true);
            expireEmailOtp();
          }
        } else {
          setEmailError(resData.message || 'Too many requests. Please wait.');
        }
      } else {
        setEmailError(resData.message || 'Could not send verification code. Please check your email address.');
      }
    } finally {
      if (reqSeq === emailOtpSeqRef.current) setEmailSending(false);
    }
  };

  // Submit Email OTP
  const submitEmailOtp = async (code) => {
    const liveLockoutRem = remainingSecondsUntil(emailLockoutDeadlineRef.current);
    if (emailLockedOut || liveLockoutRem > 0) {
      setEmailError(`Too many incorrect OTP attempts. Email verification is locked for 15 minutes.`);
      return;
    }

    const liveOtpRem = remainingSecondsUntil(emailDeadlineRef.current);
    if (emailOtpExpired || liveOtpRem <= 0 || emailExpiresIn <= 0) {
      expireEmailOtp('Your OTP has expired. Please request a new OTP.');
      return;
    }

    const reqSeq = emailOtpSeqRef.current;
    setEmailVerifying(true);
    setEmailError('');
    const cleanEmail = email.trim().toLowerCase();

    try {
      await api.post('/otp/verify-email', { email: cleanEmail, otp: code });
      if (reqSeq !== emailOtpSeqRef.current) return;
      emailDeadlineRef.current = 0;
      emailExpiredMessageDeadlineRef.current = 0;
      emailExpiredMsgRef.current = '';
      emailLockoutDeadlineRef.current = 0;
      clearOtpTimers(cleanEmail);
      setEmailVerified(true);
      setEmailOtpSent(false);
      setEmailOtpExpired(false);
      setEmailLockedOut(false);
      setEmailLockoutIn(0);
    } catch (err) {
      if (reqSeq !== emailOtpSeqRef.current) return;
      const resData = err.response?.data || {};
      const status = err.response?.status;

      if (status === 429 && (resData.code === 'OTP_LOCKED' || resData.lockoutRemaining > 0)) {
        const rem = resData.lockoutRemaining || 900;
        emailDeadlineRef.current = 0;
        emailExpiredMessageDeadlineRef.current = 0;
        emailExpiredMsgRef.current = '';
        emailLockoutDeadlineRef.current = Date.now() + rem * 1000;
        setEmailLockedOut(true);
        setEmailOtpExpired(false);
        setEmailLockoutIn(rem);
        saveOtpTimers(cleanEmail, {
          expiresAt: null,
          resendAvailableAt: null,
          lockedUntil: resData.lockedUntil || new Date(Date.now() + rem * 1000).toISOString(),
        });
        setEmailError(resData.message || 'Too many incorrect OTP attempts. Email verification is locked for 15 minutes.');
        setEmailOtp(Array(OTP_LENGTH).fill(''));
      } else if (resData.code === 'OTP_EXPIRED') {
        expireEmailOtp(resData.message || 'Your OTP has expired. Please request a new OTP.');
      } else {
        setEmailError(resData.message || 'Invalid or expired verification code.');
        setEmailOtp(Array(OTP_LENGTH).fill(''));
        setTimeout(() => emailOtpRefs.current[0]?.focus(), 50);
      }
    } finally {
      if (reqSeq === emailOtpSeqRef.current) setEmailVerifying(false);
    }
  };

  const handleEmailOtpChange = (index, raw) => {
    if (emailVerifying || emailOtpExpired || emailLockedOut) return;
    const val = raw.replace(/\D/g, '').slice(-1) || '';
    const next = [...emailOtp];
    next[index] = val;
    setEmailOtp(next);
    if (val && index < OTP_LENGTH - 1) emailOtpRefs.current[index + 1]?.focus();

    const joined = next.join('');
    if (joined.length === OTP_LENGTH) submitEmailOtp(joined);
    else if (emailError) setEmailError('');
  };

  const handleEmailOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !emailOtp[index] && index > 0) emailOtpRefs.current[index - 1]?.focus();
    else if (e.key === 'ArrowLeft' && index > 0) { e.preventDefault(); emailOtpRefs.current[index - 1]?.focus(); }
    else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) { e.preventDefault(); emailOtpRefs.current[index + 1]?.focus(); }
  };

  const handleEmailOtpPaste = (e) => {
    if (emailVerifying || emailOtpExpired || emailLockedOut) return;
    const text = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!text) return;
    e.preventDefault();
    const next = text.split('').concat(Array(OTP_LENGTH).fill('')).slice(0, OTP_LENGTH);
    setEmailOtp(next);
    if (next.join('').length === OTP_LENGTH) submitEmailOtp(next.join(''));
  };

  // Synchronize with database and establish session when user clicks "Continue to Application"
  const finishSignIn = async (digits, cleanEmail) => {
    setSubmittingFinal(true);
    setGeneralError('');

    try {
      try {
        await api.post('/customers/sync-ocr', {
          phone: digits,
          email: cleanEmail.toLowerCase(),
        });
      } catch (syncErr) {
        console.warn('Profile sync notice:', syncErr?.message);
      }

      const accounts = await fetchSltAccounts(digits);
      const known = accounts[0] || {};
      const rawKnownNic = known.nic || '';
      const safeNic = rawKnownNic.startsWith('NIC-') ? '' : rawKnownNic;

      const customerProfile = {
        name: known.fullName || known.customerName || known.name || '',
        NIC: safeNic,
        phone: digits,
        email: cleanEmail.toLowerCase(),
      };

      saveSession({
        phone: digits,
        customer: customerProfile,
        user: customerProfile,
        accountsList: accounts,
      });

      // Only keep the token if it was issued for the number being signed in.
      const issued = draftTokenRef.current;
      storeDraftToken(issued && issued.phone === digits ? issued.token : null);

      localStorage.setItem('verifiedEmail', cleanEmail.toLowerCase());
      // The sign-in form is usually scrolled down to the Continue button; start
      // the next page at the top so its first content (e.g. the unfinished
      // application banner on Home) isn't hidden behind the fixed navbar.
      window.scrollTo(0, 0);
      setSubmitSuccess(true);
      await new Promise((resolve) => setTimeout(resolve, 450));
      navigate(redirectTo, { replace: true });
    } catch (err) {
      console.error('Sign-in finalization error:', err);
      setGeneralError('Failed to initialize session. Please try again.');
      setSubmitSuccess(false);
      setSubmittingFinal(false);
    }
  };

  const canContinue = phoneVerified && emailVerified;

  const handleContinue = () => {
    if (!canContinue || submittingFinal) return;
    const digits = phone.replace(/\D/g, '');
    finishSignIn(digits, email.trim());
  };

  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  return (
    <div className="signup-root">
      <div className="signup-card login-card">
        {/* LEFT PROMOTIONAL PANEL */}
        <div
          className="signup-sidebar"
          style={{
            backgroundImage: `linear-gradient(160deg, rgba(6, 40, 110, 0.95) 0%, rgba(6, 40, 110, 0.88) 40%, rgba(3, 70, 50, 0.95) 100%), url(${signupBgImage})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center bottom',
            backgroundRepeat: 'no-repeat',
          }}
        >
          <div className="signup-sidebar-inner">
            <div className="login-sidebar-top">
              <SLTBrandLogo />
              <h1 className="signup-sidebar-title" style={{ marginTop: '1.5rem' }}>
                {t('login.sidebarTitle', 'Join the Family')}
              </h1>
              <p className="signup-sidebar-desc">
                {t('login.sidebarDesc', 'The national ICT provider.')}
              </p>
            </div>

            <div className="login-sidebar-bottom">
              <ul className="signup-features login-sidebar-features" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                <li className="signup-feature-item">
                  <div className="signup-feature-icon" aria-hidden="true">
                    <FiShield size={20} />
                  </div>
                  <div>
                    <p className="signup-feature-title">{t('login.feature1Title', 'Data Protection & Privacy')}</p>
                    <p>{t('login.feature1Desc', 'Your information is encrypted under National Data Protection standards')}</p>
                  </div>
                </li>
                <li className="signup-feature-item">
                  <div className="signup-feature-icon" aria-hidden="true">
                    <FiZap size={20} />
                  </div>
                  <div>
                    <p className="signup-feature-title">{t('login.feature2Title', 'Instant Digital Verification')}</p>
                    <p>{t('login.feature2Desc', 'Fast, paperless onboarding with real-time verification')}</p>
                  </div>
                </li>
                <li className="signup-feature-item">
                  <div className="signup-feature-icon" aria-hidden="true">
                    <FiHeadphones size={20} />
                  </div>
                  <div>
                    <p className="signup-feature-title">{t('login.feature3Title', '24/7 Priority Support')}</p>
                    <p>{t('login.feature3Desc', 'Our service team is ready to assist you at every step')}</p>
                  </div>
                </li>
              </ul>

              <div className="login-sidebar-footer">
                <span>{t('login.officialPortal', 'SLTMobitel Official Portal')}</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT ACTION FORM CARD */}
        <main className="signup-form-section login-form-section" style={{ position: 'relative' }}>
          <div
            style={{
              position: 'absolute',
              top: '1rem',
              right: '1.25rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              backgroundColor: '#f8fafc',
              padding: '0.3rem 0.6rem',
              borderRadius: '9999px',
              border: '1px solid #cbd5e1',
            }}
          >
            <FiGlobe style={{ color: '#0056a2' }} size={13} />
            <select
              value={i18n.language}
              onChange={(e) => i18n.changeLanguage(e.target.value)}
              aria-label={t('nav.language', 'Language')}
              style={{
                border: 'none',
                backgroundColor: 'transparent',
                outline: 'none',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#0f172a',
                cursor: 'pointer',
              }}
            >
              <option value="en">English</option>
              <option value="si">සිංහල</option>
              <option value="ta">தமிழ்</option>
            </select>
          </div>
          <div className="login-form-container">
            {/* Header Badge & Title */}
            <div className="login-form-badge">
              <FiZap size={13} aria-hidden="true" />
              <span>{t('login.badge', 'Fast Onboarding')}</span>
            </div>

            <div className="login-form-header">
              <h2>{t('login.title', 'Quick Identity Verification')}</h2>
              <p>{t('login.subtitle', 'Verify your contact details to begin your application.')}</p>
            </div>

            {/* Inactivity Session Expiry Notification */}
            {sessionExpiredMsg && (
              <div
                role="alert"
                style={{
                  backgroundColor: '#fef2f2',
                  color: '#991b1b',
                  border: '1.5px solid #fecaca',
                  borderRadius: '12px',
                  padding: '0.85rem 1rem',
                  marginBottom: '1.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.65rem',
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  boxShadow: '0 2px 8px rgba(220, 38, 38, 0.08)',
                }}
              >
                <FiAlertCircle size={20} color="#dc2626" style={{ flexShrink: 0 }} />
                <span>{sessionExpiredMsg}</span>
              </div>
            )}

            <div role="alert" aria-live="assertive">
              {generalError && <div className="signup-error">{generalError}</div>}
            </div>

            <div className="signup-form">
              {/* STAGE 1: Mobile Number Field */}
              <div className="login-step-section">
                <label className="signup-label" htmlFor="login-phone">
                  {t('login.mobileLabel', 'Mobile Number')} <span className="signup-required" aria-hidden="true">*</span>
                </label>
                <div className="login-phone-group">
                  <div className="login-prefix-box" aria-hidden="true">
                    <FiSmartphone size={15} style={{ color: '#0b4a91', flexShrink: 0 }} />
                    <span>+94</span>
                  </div>
                  <div className={`signup-input-wrap login-phone-input-wrap ${phoneError ? 'has-error' : ''}`}>
                    <input
                      id="login-phone"
                      name="phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      className="signup-input"
                      placeholder="7X XXX XXXX"
                      maxLength={11}
                      readOnly={phoneVerified}
                      value={formatPhoneDisplay(phone)}
                      onChange={(e) => {
                        if (phoneVerified) return;
                        let val = e.target.value.replace(/\D/g, '');
                        if (val.startsWith('0')) val = val.slice(1);
                        setPhone(val.slice(0, 9));
                        if (phoneError) setPhoneError('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !phoneOtpSent && phone.length === 9) {
                          e.preventDefault();
                          handleSendPhoneOtp();
                        }
                      }}
                    />
                    {phoneVerified ? (
                      <span className="login-infield-badge verified" id="phone-verified-badge">
                        <FiCheck size={14} aria-hidden="true" /> {t('login.verified', 'Verified')}
                      </span>
                    ) : phoneOtpSent ? null : (
                      <button
                        type="button"
                        className="login-inline-action-btn"
                        onClick={handleSendPhoneOtp}
                        disabled={phone.length !== 9 || phoneSending || phoneLockedOut}
                        id="btn-get-code-phone"
                      >
                        {phoneSending ? t('login.sending', 'Sending…') : t('login.getCode', 'Get Code')}
                      </button>
                    )}
                  </div>
                </div>
                {phoneError && <p className="signup-field-error">{phoneError}</p>}

                {/* Inline Expandable OTP Panel for Mobile */}
                {phoneOtpSent && !phoneVerified && (
                  <div className="login-inline-otp-panel">
                    {/* 15-Minute Lockout Display */}
                    {phoneLockedOut && (
                      <div
                        role="alert"
                        style={{
                          backgroundColor: '#fff1f2',
                          border: '1.5px solid #fecdd3',
                          color: '#be123c',
                          padding: '0.85rem 1rem',
                          borderRadius: '10px',
                          marginBottom: '1rem',
                          textAlign: 'center',
                          fontWeight: 600,
                          fontSize: '0.88rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem', marginBottom: '0.35rem' }}>
                          <FiLock size={16} />
                          <span>{t('login.phoneLockedMsg', 'Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.')}</span>
                        </div>
                        <div style={{ color: '#9f1239', fontWeight: 800, fontSize: '0.95rem' }}>
                          {t('login.tryAgainIn', { time: formatTimer(phoneLockoutIn), defaultValue: `OTP verification locked. Try again in ${formatTimer(phoneLockoutIn)}` })}
                        </div>
                      </div>
                    )}

                    <div className="login-inline-otp-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.75rem' }}>
                      <span className="login-inline-otp-title" style={{ fontWeight: 700 }}>{t('login.enterSmsOtp', 'Enter 6-digit SMS verification code')}</span>
                      {!phoneLockedOut && (
                        <div style={{ fontSize: '0.82rem' }}>
                          {phoneOtpExpired ? (
                            <span style={{ color: '#b42318', fontWeight: 700 }}>
                              {t('login.otpExpiredTag', 'OTP expired')}
                            </span>
                          ) : (
                            <span style={{ color: '#0369a1', fontWeight: 700 }}>
                              {t('login.otpExpiresIn', { time: formatTimer(phoneExpiresIn), defaultValue: `OTP expires in ${formatTimer(phoneExpiresIn)}` })}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="login-otp-grid" onPaste={handlePhoneOtpPaste}>
                      {phoneOtp.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => { phoneOtpRefs.current[idx] = el; }}
                          type="text"
                          inputMode="numeric"
                          maxLength={1}
                          value={digit}
                          disabled={phoneVerifying || phoneLockedOut || phoneOtpExpired}
                          aria-label={`Digit ${idx + 1}`}
                          className={`login-otp-box ${digit ? 'is-filled' : ''} ${phoneError ? 'is-error' : ''}`}
                          onChange={(e) => handlePhoneOtpChange(idx, e.target.value)}
                          onKeyDown={(e) => handlePhoneOtpKeyDown(idx, e)}
                        />
                      ))}
                    </div>

                    {/* Resend OTP Bar — strictly hidden while OTP is valid, shown immediately AFTER expiration */}
                    {phoneOtpExpired && !phoneLockedOut && (
                      <div style={{ marginTop: '0.85rem' }}>
                        <button
                          type="button"
                          className="login-resend-btn"
                          onClick={handleSendPhoneOtp}
                          disabled={phoneSending || phoneVerifying}
                          id="btn-resend-phone-otp"
                        >
                          <FiRefreshCw size={12} aria-hidden="true" />
                          <span>{phoneSending ? t('login.sending', 'Sending…') : t('login.resendOtp', 'Resend OTP')}</span>
                        </button>
                      </div>
                    )}

                  </div>
                )}
              </div>

              {/* STAGE 2: Email Address Field (Progressive Reveal) */}
              <div className={`login-step-section ${!phoneVerified ? 'is-locked' : ''}`} style={{ marginTop: '0.85rem' }}>
                <label className="signup-label" htmlFor="login-email">
                  {t('login.emailLabel', 'Email Address')} <span className="signup-required" aria-hidden="true">*</span>
                </label>
                <div className={`signup-input-wrap login-email-wrap ${emailError ? 'has-error' : ''}`}>
                  <span className="signup-input-icon" aria-hidden="true">
                    <FiMail size={16} />
                  </span>
                  <input
                    ref={emailInputRef}
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    className="signup-input"
                    placeholder="name@example.com"
                    readOnly={!phoneVerified || emailVerified}
                    value={email}
                    onChange={(e) => {
                      if (emailVerified) return;
                      setEmail(e.target.value);
                      if (emailError) setEmailError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !emailOtpSent && isValidEmail) {
                        e.preventDefault();
                        handleSendEmailOtp();
                      }
                    }}
                  />
                  {emailVerified ? (
                    <span className="login-infield-badge verified" id="email-verified-badge">
                      <FiCheck size={14} aria-hidden="true" /> {t('login.verified', 'Verified')}
                    </span>
                  ) : emailOtpSent ? null : (
                    <button
                      type="button"
                      className="login-inline-action-btn"
                      onClick={handleSendEmailOtp}
                      disabled={!phoneVerified || !isValidEmail || emailSending || emailLockedOut}
                      id="btn-get-code-email"
                    >
                      {emailSending ? t('login.sending', 'Sending…') : t('login.getCode', 'Get Code')}
                    </button>
                  )}
                </div>
                {emailError && <p className="signup-field-error">{emailError}</p>}

                {/* Inline Expandable OTP Panel for Email */}
                {emailOtpSent && !emailVerified && (
                  <div className="login-inline-otp-panel">
                    {/* 15-Minute Lockout Display */}
                    {emailLockedOut && (
                      <div
                        role="alert"
                        style={{
                          backgroundColor: '#fff1f2',
                          border: '1.5px solid #fecdd3',
                          color: '#be123c',
                          padding: '0.85rem 1rem',
                          borderRadius: '10px',
                          marginBottom: '1rem',
                          textAlign: 'center',
                          fontWeight: 600,
                          fontSize: '0.88rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem', marginBottom: '0.35rem' }}>
                          <FiLock size={16} />
                          <span>{t('login.emailLockedMsg', 'Too many incorrect OTP attempts. Email verification is locked for 15 minutes.')}</span>
                        </div>
                        <div style={{ color: '#9f1239', fontWeight: 800, fontSize: '0.95rem' }}>
                          {t('login.emailTryAgainIn', { time: formatTimer(emailLockoutIn), defaultValue: `Email verification locked. Try again in ${formatTimer(emailLockoutIn)}` })}
                        </div>
                      </div>
                    )}

                    <div className="login-inline-otp-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.75rem' }}>
                      <span className="login-inline-otp-title" style={{ fontWeight: 700 }}>{t('login.enterEmailOtp', 'Enter 6-digit email verification code')}</span>
                      {!emailLockedOut && (
                        <div style={{ fontSize: '0.82rem' }}>
                          {emailOtpExpired ? (
                            <span style={{ color: '#b42318', fontWeight: 700 }}>
                              {t('login.otpExpiredTag', 'OTP expired')}
                            </span>
                          ) : (
                            <span style={{ color: '#0369a1', fontWeight: 700 }}>
                              {t('login.otpExpiresIn', { time: formatTimer(emailExpiresIn), defaultValue: `OTP expires in ${formatTimer(emailExpiresIn)}` })}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="login-otp-grid" onPaste={handleEmailOtpPaste}>
                      {emailOtp.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => { emailOtpRefs.current[idx] = el; }}
                          type="text"
                          inputMode="numeric"
                          maxLength={1}
                          value={digit}
                          disabled={emailVerifying || emailLockedOut || emailOtpExpired}
                          aria-label={`Digit ${idx + 1}`}
                          className={`login-otp-box ${digit ? 'is-filled' : ''} ${emailError ? 'is-error' : ''}`}
                          onChange={(e) => handleEmailOtpChange(idx, e.target.value)}
                          onKeyDown={(e) => handleEmailOtpKeyDown(idx, e)}
                        />
                      ))}
                    </div>

                    {/* Resend OTP Bar — strictly hidden while OTP is valid, shown immediately AFTER expiration */}
                    {emailOtpExpired && !emailLockedOut && (
                      <div style={{ marginTop: '0.85rem' }}>
                        <button
                          type="button"
                          className="login-resend-btn"
                          onClick={handleSendEmailOtp}
                          disabled={emailSending || emailVerifying}
                          id="btn-resend-email-otp"
                        >
                          <FiRefreshCw size={12} aria-hidden="true" />
                          <span>{emailSending ? t('login.sending', 'Sending…') : t('login.resendOtp', 'Resend OTP')}</span>
                        </button>
                      </div>
                    )}

                  </div>
                )}
              </div>

              {/* PRIMARY ACTION CTA: Continue to Application */}
              <button
                type="button"
                className={`login-submit-btn ${canContinue ? 'is-ready' : 'is-disabled'} ${submittingFinal ? 'is-submitting' : ''} ${submitSuccess ? 'is-success' : ''}`}
                disabled={!canContinue || submittingFinal}
                onClick={handleContinue}
                id="btn-continue-application"
              >
                {/* Green Progress Fill Bar (Left to Right) */}
                {submittingFinal && <span className="login-btn-progress-fill" aria-hidden="true" />}

                {/* Button Content */}
                <span className="login-btn-content">
                  {submitSuccess ? (
                    <>
                      <FiCheck size={18} className="login-btn-check-icon" aria-hidden="true" />
                      <span>{t('login.readyRedirecting', 'Ready! Redirecting…')}</span>
                    </>
                  ) : submittingFinal ? (
                    <>
                      <span className="login-btn-slt-badge" aria-hidden="true">
                        <img src={sltlogoOnly} alt="" className="login-btn-slt-img" />
                      </span>
                      <span>{t('login.initializingSession', 'Initializing session…')}</span>
                    </>
                  ) : (
                    <>
                      <span>{t('login.continueBtn', 'Continue to Application')}</span>
                      <FiArrowRight size={18} aria-hidden="true" />
                    </>
                  )}
                </span>
              </button>

              <p className="login-submit-hint">
                {!phoneVerified
                  ? t('login.hintStep1', 'Step 1: Enter mobile number and click Get Code')
                  : (!emailVerified
                    ? t('login.hintStep2', 'Step 2: Enter email address and click Get Code')
                    : t('login.hintReady', 'All details verified. Click to continue.'))}
              </p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
