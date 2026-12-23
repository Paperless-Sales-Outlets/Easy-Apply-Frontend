import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FiShield, FiX, FiRefreshCw, FiCheck, FiAlertCircle, FiLock } from 'react-icons/fi';
import './SignUpPage.css';
import signupBgImage from '../../assets/team_laptop.jpg';
import api from '../../shared/utils/api';
import { saveSession } from '../../shared/utils/authSession';
import IdentityCaptureField from '../components/form/IdentityCaptureField';
import { parseSriLankanAddress, validateNIC, cleanNIC } from '../../shared/utils/nicParser';
import { getPostalCodeByCity } from '../../shared/utils/sriLankaPostalCodes';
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

// ============================================================================
// NIC OCR ENGINE — Tesseract.js, in the browser, and nothing else.
// The card image never leaves the device and no third party ever sees it, which
// is what lets this run on SLT infrastructure without a data-residency review.
// ============================================================================
import { scanNIC } from '../services/nicScanService';

const OTP_EXPIRY_SECONDS = 300;
const TOTAL_STEPS = 4;

/* ── SVG icons (inline, zero dependencies) ─────────────────────── */
const IconUser = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="16" height="16">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
  </svg>
);

const IconMail = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="16" height="16">
    <rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
  </svg>
);

const IconPhone = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="16" height="16">
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.41 12 19.79 19.79 0 0 1 1.21 3.18 2 2 0 0 1 3.22 1h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.09 8.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 21 16v.92z"/>
  </svg>
);

const IconLock = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="16" height="16">
    <rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
  </svg>
);

const IconShield = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="24" height="24">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>
  </svg>
);

const IconZap = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="24" height="24">
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
  </svg>
);

const IconHeadphones = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="24" height="24">
    <path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>
  </svg>
);

const IconCard = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="16" height="16">
    <rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>
  </svg>
);

const IconCalendar = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="16" height="16">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
  </svg>
);

const IconGlobe = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="16" height="16">
    <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
  </svg>
);

const IconMapPin = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="16" height="16">
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
  </svg>
);

const IconBuilding = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="16" height="16">
    <rect x="4" y="2" width="16" height="20" rx="2" ry="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>
  </svg>
);

const IconArrowLeft = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="18" height="18">
    <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
  </svg>
);

const IconArrowRight = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="18" height="18">
    <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
  </svg>
);

/* ── Helpers ─────────────────────────────────────────────────────── */

/* ── Main Component ──────────────────────────────────────────────── */
export default function SignUpPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const [initInfo] = useState(() => {
    const state = location.state || {};
    const storedPhone = state.phone || localStorage.getItem('signupPhone') || '';
    const storedNic = state.nic || localStorage.getItem('signupNic') || '';
    const isVerified = Boolean(state.phoneVerified || localStorage.getItem('signupPhoneVerified') === 'true');

    if (localStorage.getItem('signupPhone')) localStorage.removeItem('signupPhone');
    if (localStorage.getItem('signupNic')) localStorage.removeItem('signupNic');
    if (localStorage.getItem('signupPhoneVerified')) localStorage.removeItem('signupPhoneVerified');

    return {
      phone: storedPhone,
      nic: storedNic,
      isVerified,
      step: isVerified && storedPhone && storedNic ? 2 : 1,
    };
  });

  const [step, setStep] = useState(initInfo.step);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const [form, setForm] = useState({
    // Step 1
    phone: initInfo.phone,
    email: '',
    // Step 2 — identity documents
    nicFront: '',
    nicBack: '',
    facePhoto: '',
    // Step 3
    title: 'Mr.',
    fullName: '',
    dob: '',
    gender: 'Male',
    nic: initInfo.nic,
    nationality: 'Sri Lankan',
    contactNumber: '',
    // Step 4
    addressLine1: '',
    addressLine2: '',
    city: '',
    district: 'Colombo',
    postalCode: '',
    preferredContact: 'SMS',
  });

  // OCR state for AI NIC scanning & Auto-population
  const [ocrStatus, setOcrStatus] = useState(null); // { type: 'loading' | 'success' | 'error', message: string }
  const [autoFilledFields, setAutoFilledFields] = useState(new Set());
  const scanSeqRef = useRef(0);
  const nicFrontRef = useRef(form.nicFront);
  const nicBackRef = useRef(form.nicBack);

  useEffect(() => {
    nicFrontRef.current = form.nicFront;
  }, [form.nicFront]);

  useEffect(() => {
    nicBackRef.current = form.nicBack;
  }, [form.nicBack]);

  const triggerNicScan = async (frontImg, backImg) => {
    const activeFront = frontImg || nicFrontRef.current;
    const activeBack = backImg || nicBackRef.current;
    if (!activeFront) return;

    const currentSeq = ++scanSeqRef.current;
    setOcrStatus({ type: 'loading', message: 'Fetching your details...' });

    try {
      const result = await scanNIC({
        nicFront: activeFront,
        nicBack: activeBack,
        onStatusChange: (st) => {
          if (scanSeqRef.current !== currentSeq) return;
          const statusType = st.status === 'ERROR' ? 'error' : st.status === 'SUCCESS' ? 'success' : 'loading';
          setOcrStatus({ type: statusType, message: st.message || 'Fetching your details...' });
        },
      });

      // Ignore if a newer scan was initiated while waiting
      if (scanSeqRef.current !== currentSeq) return;

      if (result && result.success) {
        // Parse address components
        const parsedAddress = parseSriLankanAddress(result.address, result.city, result.district);

        setAutoFilledFields((prevFilled) => {
          const filled = new Set(prevFilled);
          if (result.fullName) filled.add('fullName');
          if (result.nicNumber) filled.add('nic');
          if (result.dob) filled.add('dob');
          if (result.gender) filled.add('gender');
          if (result.suggestedTitle) filled.add('title');
          if (parsedAddress.addressLine1) filled.add('addressLine1');
          if (parsedAddress.addressLine2) filled.add('addressLine2');
          if (parsedAddress.city) filled.add('city');
          if (parsedAddress.district) filled.add('district');
          if (parsedAddress.postalCode) filled.add('postalCode');
          return filled;
        });

        setForm((prev) => {
          const updated = { ...prev };
          if (result.fullName) {
            updated.fullName = result.fullName;
          }
          if (result.nicNumber) {
            updated.nic = result.nicNumber;
          }
          if (result.dob) {
            updated.dob = result.dob;
          }
          if (result.gender) {
            updated.gender = result.gender;
          }
          if (result.suggestedTitle) {
            updated.title = result.suggestedTitle;
          }
          if (parsedAddress.addressLine1) {
            updated.addressLine1 = parsedAddress.addressLine1;
          }
          if (parsedAddress.addressLine2) {
            updated.addressLine2 = parsedAddress.addressLine2;
          }
          if (parsedAddress.city) {
            updated.city = parsedAddress.city;
          }
          if (parsedAddress.district) {
            updated.district = parsedAddress.district;
          }
          if (parsedAddress.postalCode) {
            updated.postalCode = parsedAddress.postalCode;
          }
          return updated;
        });

        setOcrStatus({
          type: 'success',
          message: result.warnings?.length
            ? `Details fetched. ${result.warnings[0]}`
            : 'Details fetched successfully. You can review and edit them in the next steps.',
        });
      } else {
        setOcrStatus({
          type: 'error',
          message: result?.message || 'Could not auto-extract details. You can enter them manually.',
        });
      }
    } catch (err) {
      if (scanSeqRef.current !== currentSeq) return;
      console.warn('OCR error:', err);
      setOcrStatus({
        type: 'error',
        message: 'Could not auto-extract details. You can enter them manually.',
      });
    }
  };


  /* ──────────────────────────────────────────────────────────────────
   * EMAIL VERIFICATION — TEMPORARILY DISABLED
   *
   * SLT asked for this to come out of registration for now, but the BRD still
   * requires email verification, so the implementation is kept here rather
   * than deleted. To re-enable: uncomment this block, the dialog further down,
   * the Verify button on the email field, and the emailVerified check in
   * validateStep1 — all four are marked with this same banner.
   * ────────────────────────────────────────────────────────────────── */
/*
  // ── Inline email verification ────────────────────────────────────
  // Mirrors the phone flow. Sending a real email is not wired up yet, so the
  // code is accepted locally — swap sendEmailOtp/submitEmailOtp for API calls
  // once the mail service exists.
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [sendingEmailOtp, setSendingEmailOtp] = useState(false);
  const [verifyingEmailOtp, setVerifyingEmailOtp] = useState(false);
  const [emailOtp, setEmailOtp] = useState(['', '', '', '', '', '']);
  const [emailOtpError, setEmailOtpError] = useState('');
  const [emailResendIn, setEmailResendIn] = useState(RESEND_SECONDS);
  const emailOtpRefs = useRef([]);
  const verifyEmailBtnRef = useRef(null);
  const emailModalRef = useRef(null);

  useEffect(() => {
    if (!emailModalOpen) return;
    setEmailResendIn(RESEND_SECONDS);
    const id = setTimeout(() => emailOtpRefs.current[0]?.focus(), 50);

    const onKeyDown = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); setEmailModalOpen(false); return; }
      if (e.key !== 'Tab' || !emailModalRef.current) return;
      const focusable = emailModalRef.current.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), [href], select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => { clearTimeout(id); document.removeEventListener('keydown', onKeyDown, true); };
  }, [emailModalOpen]);

  const wasEmailModalOpen = useRef(false);
  useEffect(() => {
    if (wasEmailModalOpen.current && !emailModalOpen) verifyEmailBtnRef.current?.focus();
    wasEmailModalOpen.current = emailModalOpen;
  }, [emailModalOpen]);

  useEffect(() => {
    if (!emailModalOpen || emailResendIn <= 0) return;
    const id = setTimeout(() => setEmailResendIn((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [emailModalOpen, emailResendIn]);

  const sendEmailOtp = async () => {
    const address = (form.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setFieldErrors((fe) => ({ ...fe, email: 'Enter a valid email address first' }));
      return;
    }
    setSendingEmailOtp(true);
    try {
      // No mail service yet — this is where the send request will go.
      await new Promise((r) => setTimeout(r, 400));
      setEmailOtp(['', '', '', '', '', '']);
      setEmailOtpError('');
      setEmailModalOpen(true);
    } finally {
      setSendingEmailOtp(false);
    }
  };

  const submitEmailOtp = (code) => {
    setVerifyingEmailOtp(true);
    setEmailOtpError('');
    // Until email delivery is wired up, the demo code stands in for a real one.
    setTimeout(() => {
      if (code === '000000') {
        setEmailVerified(true);
        setEmailModalOpen(false);
        setFieldErrors((fe) => ({ ...fe, email: undefined }));
      } else {
        setEmailOtpError('Invalid or expired verification code.');
        setEmailOtp(['', '', '', '', '', '']);
        setTimeout(() => emailOtpRefs.current[0]?.focus(), 50);
      }
      setVerifyingEmailOtp(false);
    }, 300);
  };

  const handleEmailOtpChange = (index, raw) => {
    if (verifyingEmailOtp) return;
    const value = raw.replace(/\D/g, '');
    const next = [...emailOtp];
    next[index] = value.slice(-1) || '';
    setEmailOtp(next);
    if (value && index < 5) emailOtpRefs.current[index + 1]?.focus();
    const joined = next.join('');
    if (joined.length === 6) submitEmailOtp(joined);
    else if (emailOtpError) setEmailOtpError('');
  };

  const handleEmailOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !emailOtp[index] && index > 0) emailOtpRefs.current[index - 1]?.focus();
    else if (e.key === 'ArrowLeft' && index > 0) { e.preventDefault(); emailOtpRefs.current[index - 1]?.focus(); }
    else if (e.key === 'ArrowRight' && index < 5) { e.preventDefault(); emailOtpRefs.current[index + 1]?.focus(); }
  };

  const handleResendEmailOtp = () => {
    if (emailResendIn > 0 || verifyingEmailOtp) return;
    setEmailOtp(['', '', '', '', '', '']);
    setEmailOtpError('');
    setEmailResendIn(RESEND_SECONDS);
    setTimeout(() => emailOtpRefs.current[0]?.focus(), 50);
  };
*/

  // ── Inline phone & NIC verification ──────────────────────────────
  const [phoneVerified, setPhoneVerified] = useState(initInfo.isVerified);
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [otpError, setOtpError] = useState('');
  const [otpExpiresIn, setOtpExpiresIn] = useState(OTP_EXPIRY_SECONDS);
  const [lockoutIn, setLockoutIn] = useState(0);
  const [isOtpExpired, setIsOtpExpired] = useState(false);
  const [isLockedOut, setIsLockedOut] = useState(false);
  const otpRefs = useRef([]);

  const verifyBtnRef = useRef(null);
  const modalRef = useRef(null);
  const phoneRef = useRef(form.phone);
  phoneRef.current = form.phone;
  const prevPhoneTargetRef = useRef('');
  const otpDeadlineRef = useRef(0);
  const expiredMessageDeadlineRef = useRef(0);
  const expiredMsgRef = useRef('');
  const lockoutDeadlineRef = useRef(0);
  const otpSeqRef = useRef(0);

  useEffect(() => {
    cleanupExpiredOtpStorage();
  }, []);

  const normalisePhoneDigits = (raw) => {
    let digits = (raw || '').replace(/\D/g, '');
    if (digits.startsWith('0')) digits = digits.slice(1);
    return digits;
  };

  const clearExpiredOtpMessage = () => {
    otpDeadlineRef.current = 0;
    expiredMessageDeadlineRef.current = 0;
    const digits = normalisePhoneDigits(phoneRef.current);
    if (digits.length === 9) clearExpiredOtpTimers(digits);
    const msgToClear = expiredMsgRef.current;
    expiredMsgRef.current = '';
    setOtp(['', '', '', '', '', '']);
    setOtpExpiresIn(OTP_EXPIRY_SECONDS);
    setIsOtpExpired(false);
    setOtpModalOpen(false);
    if (msgToClear) {
      setOtpError((prev) => (prev === msgToClear ? '' : prev));
    }
  };

  const expireOtp = (message = 'Your OTP has expired. Please request a new OTP.') => {
    const prevExpiryMs = otpDeadlineRef.current;
    otpDeadlineRef.current = 0;
    const now = Date.now();
    const digits = normalisePhoneDigits(phoneRef.current);
    const clearAtMs = prevExpiryMs
      ? (prevExpiryMs <= now ? prevExpiryMs : now) + OTP_EXPIRED_MESSAGE_TTL_MS
      : now + OTP_EXPIRED_MESSAGE_TTL_MS;

    if (digits.length === 9 && (!prevExpiryMs || prevExpiryMs > now)) {
      const nowIso = new Date(now).toISOString();
      saveOtpTimers(digits, { expiresAt: nowIso, resendAvailableAt: nowIso });
    }

    if (now >= clearAtMs) {
      expiredMsgRef.current = message;
      clearExpiredOtpMessage();
      return;
    }

    expiredMessageDeadlineRef.current = clearAtMs;
    expiredMsgRef.current = message;
    setOtpExpiresIn(0);
    setIsOtpExpired(true);
    setOtp(['', '', '', '', '', '']);
    setOtpError(message);
  };

  // Restore active OTP timers and lockout state from localStorage on phone change or refresh
  useEffect(() => {
    if (phoneVerified) return;

    const digits = normalisePhoneDigits(form.phone);
    if (digits !== prevPhoneTargetRef.current) {
      prevPhoneTargetRef.current = digits;
      otpSeqRef.current += 1;
      otpDeadlineRef.current = 0;
      expiredMessageDeadlineRef.current = 0;
      expiredMsgRef.current = '';
      lockoutDeadlineRef.current = 0;
      setOtp(['', '', '', '', '', '']);
      setOtpError('');
      setIsOtpExpired(false);
      setIsLockedOut(false);
      setLockoutIn(0);
      setOtpExpiresIn(OTP_EXPIRY_SECONDS);
    }

    if (digits.length === 9) {
      const timers = getOtpTimers(digits);
      if (timers.lockoutIn > 0) {
        lockoutDeadlineRef.current = Date.now() + timers.lockoutIn * 1000;
        setIsLockedOut(true);
        setLockoutIn(timers.lockoutIn);
        setOtpError('Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.');
      }

      if (timers.expiresIn > 0) {
        const expMs = timers.expiresAt ? new Date(timers.expiresAt).getTime() : 0;
        otpDeadlineRef.current = Number.isFinite(expMs) && expMs > Date.now()
          ? expMs
          : Date.now() + timers.expiresIn * 1000;
        expiredMessageDeadlineRef.current = 0;
        expiredMsgRef.current = '';
        setOtpExpiresIn(timers.expiresIn);
        setIsOtpExpired(false);
      } else if (timers.isExpired) {
        // Clear stale expired OTP state from previous sessions without flagging the modal as expired
        clearExpiredOtpTimers(digits);
      }
    }
  }, [form.phone, phoneVerified]);

  // Background cleanup: automatically clear expired OTP message 1 hour after expiration
  useEffect(() => {
    if (!otpModalOpen || phoneVerified || !isOtpExpired || isLockedOut) return undefined;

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
  }, [otpModalOpen, phoneVerified, isOtpExpired, isLockedOut]);

  useEffect(() => {
    if (!otpModalOpen) return;
    const id = setTimeout(() => otpRefs.current[0]?.focus(), 50);

    // Escape closes the dialog, and Tab is kept inside it while it's open.
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOtpModalOpen(false);
        return;
      }
      if (e.key !== 'Tab' || !modalRef.current) return;
      const focusable = modalRef.current.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), [href], select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      clearTimeout(id);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [otpModalOpen]);

  // Send focus back to the Verify button when the dialog closes
  const wasModalOpen = useRef(false);
  useEffect(() => {
    if (wasModalOpen.current && !otpModalOpen) verifyBtnRef.current?.focus();
    wasModalOpen.current = otpModalOpen;
  }, [otpModalOpen]);

  // 15-Minute Lockout Countdown: computed from deadline timestamp to survive tab throttling
  useEffect(() => {
    if (!isLockedOut) return undefined;
    const syncLockout = () => {
      const rem = remainingSecondsUntil(lockoutDeadlineRef.current);
      setLockoutIn(rem);
      if (rem <= 0) {
        lockoutDeadlineRef.current = 0;
        const digits = normalisePhoneDigits(phoneRef.current);
        if (digits.length === 9) clearExpiredOtpTimers(digits);
        setIsLockedOut(false);
        setOtpError('');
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
    if (!otpModalOpen || phoneVerified || isLockedOut || isOtpExpired) return undefined;
    const syncExpiry = () => {
      if (!otpDeadlineRef.current) return;
      const rem = remainingSecondsUntil(otpDeadlineRef.current);
      setOtpExpiresIn(rem);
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
  }, [otpModalOpen, phoneVerified, isLockedOut, isOtpExpired]);

  const normalisedPhone = () => normalisePhoneDigits(form.phone);

  const sendOtp = async () => {
    const fe = {};
    const cleanNicVal = cleanNIC(form.nic);
    const nicCheck = validateNIC(cleanNicVal);
    if (!nicCheck.valid) {
      fe.nic = nicCheck.message || 'Enter a valid NIC number first';
    }

    const digits = normalisedPhone();
    if (digits.length !== 9) {
      fe.phone = 'Enter a valid 9-digit mobile number first';
    }

    if (Object.keys(fe).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...fe }));
      return;
    }

    if (sendingOtp || verifyingOtp) return;

    const liveLockoutRem = remainingSecondsUntil(lockoutDeadlineRef.current);
    if (isLockedOut || liveLockoutRem > 0) {
      const rem = liveLockoutRem || lockoutIn;
      setOtpError(`Too many incorrect OTP attempts. OTP verification is locked for 15 minutes. Try again in ${formatTimer(rem)}`);
      setOtpModalOpen(true);
      return;
    }

    const liveOtpRem = remainingSecondsUntil(otpDeadlineRef.current);
    if (!isOtpExpired && liveOtpRem > 0) {
      setOtpExpiresIn(liveOtpRem);
      setOtpError(
        otpModalOpen
          ? 'A valid OTP has already been sent. Please wait for it to expire before requesting a new one.'
          : 'A verification code is already active. Please use the code already sent or wait for it to expire.'
      );
      setOtpModalOpen(true);
      return;
    }

    clearExpiredOtpTimers(digits);
    otpDeadlineRef.current = 0;
    expiredMessageDeadlineRef.current = 0;
    expiredMsgRef.current = '';
    const reqSeq = ++otpSeqRef.current;

    setOtpError('');
    setOtp(['', '', '', '', '', '']);
    setSendingOtp(true);
    try {
      const res = await api.post('/otp/send', { phone: digits });
      if (reqSeq !== otpSeqRef.current) return;
      const data = res.data;
      const ttl = Math.max(1, Number(data.expiresIn) || OTP_EXPIRY_SECONDS);
      const expiresAt = data.expiresAt || new Date(Date.now() + ttl * 1000).toISOString();
      const parsedExpMs = new Date(expiresAt).getTime();

      saveOtpTimers(digits, {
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
      setOtp(['', '', '', '', '', '']);
      setOtpError('');
      setIsOtpExpired(false);
      setIsLockedOut(false);
      setLockoutIn(0);
      setOtpExpiresIn(ttl);
      setOtpModalOpen(true);
      setTimeout(() => otpRefs.current[0]?.focus(), 80);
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
          saveOtpTimers(digits, {
            expiresAt: null,
            resendAvailableAt: null,
            lockedUntil: resData.lockedUntil || new Date(Date.now() + rem * 1000).toISOString(),
          });
          setOtpError(resData.message || 'Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.');
        } else if (resData.code === 'OTP_STILL_VALID') {
          const rem = Number(resData.otpRemaining) || 0;
          if (rem > 0) {
            const parsedExpMs = resData.expiresAt ? new Date(resData.expiresAt).getTime() : 0;
            otpDeadlineRef.current = Number.isFinite(parsedExpMs) && parsedExpMs > Date.now()
              ? parsedExpMs
              : Date.now() + rem * 1000;
            expiredMessageDeadlineRef.current = 0;
            expiredMsgRef.current = '';
            setOtpExpiresIn(rem);
            setIsOtpExpired(false);
            if (resData.expiresAt) {
              saveOtpTimers(digits, {
                expiresAt: resData.expiresAt,
                resendAvailableAt: resData.resendAvailableAt || resData.expiresAt,
              });
            }
            setOtpError('A verification code is already active. Please use the code already sent or wait for it to expire.');
          } else {
            expireOtp();
          }
        } else {
          setOtpError(resData.message || 'Too many requests. Please wait.');
        }
      } else {
        setOtpError(resData.message || 'Could not send verification code. Please check your mobile number.');
      }
      setOtpModalOpen(true);
    } finally {
      if (reqSeq === otpSeqRef.current) setSendingOtp(false);
    }
  };

  const submitOtp = async (code) => {
    const digits = normalisedPhone();
    const cleanNicVal = cleanNIC(form.nic);

    const liveLockoutRem = remainingSecondsUntil(lockoutDeadlineRef.current);
    if (isLockedOut || liveLockoutRem > 0) {
      setOtpError('Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.');
      return;
    }

    const liveOtpRem = remainingSecondsUntil(otpDeadlineRef.current);
    if (isOtpExpired || liveOtpRem <= 0 || otpExpiresIn <= 0) {
      expireOtp('Your OTP has expired. Please request a new OTP.');
      return;
    }

    const reqSeq = otpSeqRef.current;
    setVerifyingOtp(true);
    setOtpError('');
    try {
      const res = await api.post('/auth/verify-entry', {
        phone: digits,
        nic: cleanNicVal,
        otp: code,
      });
      if (reqSeq !== otpSeqRef.current) return;

      otpDeadlineRef.current = 0;
      expiredMessageDeadlineRef.current = 0;
      expiredMsgRef.current = '';
      lockoutDeadlineRef.current = 0;
      clearOtpTimers(digits);

      if (res.data?.existing) {
        // Existing registered customer -> Direct login
        const customerProfile = res.data.customer || res.data.user;
        const { accessToken, refreshToken } = res.data;
        let accounts = [];
        try {
          const lookup = await api.post(
            '/customers/lookup',
            { phoneNumber: digits },
            accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined
          );
          if (lookup.data?.customerExists && Array.isArray(lookup.data.customers)) {
            accounts = lookup.data.customers;
          }
        } catch {}

        saveSession({
          phone: digits,
          customer: customerProfile || null,
          user: customerProfile || null,
          accountsList: accounts,
          tokens: { accessToken, refreshToken },
        });
        navigate('/', { replace: true });
        return;
      }

      // New customer -> Verified!
      setIsOtpExpired(false);
      setIsLockedOut(false);
      setLockoutIn(0);
      setPhoneVerified(true);
      setOtpModalOpen(false);
      setStep(2);
      window.scrollTo(0, 0);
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
        saveOtpTimers(digits, {
          expiresAt: null,
          resendAvailableAt: null,
          lockedUntil: resData.lockedUntil || new Date(Date.now() + rem * 1000).toISOString(),
        });
        setOtpError(resData.message || 'Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.');
        setOtp(['', '', '', '', '', '']);
      } else if (resData.code === 'OTP_EXPIRED') {
        expireOtp(resData.message || 'Your OTP has expired. Please request a new OTP.');
      } else {
        setOtpError(resData.message || 'Invalid or expired verification code.');
        setOtp(['', '', '', '', '', '']);
        setTimeout(() => otpRefs.current[0]?.focus(), 50);
      }
    } finally {
      if (reqSeq === otpSeqRef.current) setVerifyingOtp(false);
    }
  };

  const handleOtpChange = (index, raw) => {
    if (verifyingOtp || isLockedOut || isOtpExpired) return;
    const value = raw.replace(/\D/g, '');
    const next = [...otp];
    next[index] = value.slice(-1) || '';
    setOtp(next);
    if (value && index < 5) otpRefs.current[index + 1]?.focus();

    const joined = next.join('');
    if (joined.length === 6) submitOtp(joined);
    else if (otpError) setOtpError('');
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleResendOtp = async () => {
    if (verifyingOtp || sendingOtp || isLockedOut) return;
    setOtp(['', '', '', '', '', '']);
    setOtpError('');
    await sendOtp();
  };

  const set = (field) => (e) => {
    let value = e.target.value;
    if (field === 'phone') {
      value = value.replace(/\D/g, '');
      if (value.startsWith('0')) value = value.slice(1);
      value = value.slice(0, 9);
      setPhoneVerified(false);
    }
    if (field === 'contactNumber') {
      value = value.replace(/\D/g, '').slice(0, 10);
    }
    if (field === 'nic') {
      value = value.toUpperCase().slice(0, 12);
      if (step === 1) setPhoneVerified(false);
    }
    if (field === 'postalCode') {
      value = value.replace(/\D/g, '').slice(0, 5);
    }
    setForm(f => {
      const updated = { ...f, [field]: value };
      if (field === 'city' && value.trim()) {
        const detectedPostal = getPostalCodeByCity(value, f.district);
        if (detectedPostal) {
          updated.postalCode = detectedPostal;
        }
      }
      return updated;
    });
    setFieldErrors(fe => ({ ...fe, [field]: undefined }));
    setError('');
  };

  const validateStep1 = () => {
    const fe = {};
    const cleanNicVal = cleanNIC(form.nic);
    const nicCheck = validateNIC(cleanNicVal);
    if (!nicCheck.valid) {
      fe.nic = nicCheck.message || 'Enter a valid NIC number';
    }
    const digits = normalisedPhone();
    if (digits.length !== 9) {
      fe.phone = 'Enter a valid 9-digit mobile number';
    } else if (!phoneVerified) {
      fe.phone = 'Please verify your mobile number to continue';
    }

    return fe;
  };

  // Identity documents are captured here, at registration, so the customer is
  // never asked for them again when applying for a service.
  const validateStep2 = () => {
    const fe = {};
    if (!form.nicFront) fe.nicFront = 'A photo of the front of your NIC is required';
    if (!form.nicBack) fe.nicBack = 'A photo of the back of your NIC is required';
    return fe;
  };

  const validateStep3 = () => {
    const fe = {};
    if (!form.title) fe.title = 'Title is required';
    if (!form.fullName?.trim()) fe.fullName = 'Full Name is required';
    if (!form.dob) fe.dob = 'Date of birth is required';
    if (!form.gender) fe.gender = 'Gender is required';
    if (!form.nic?.trim()) {
      fe.nic = 'NIC / Passport is required';
    } else if (/^\d{8,13}[VX]?$/.test(cleanNIC(form.nic))) {
      // Looks like an attempted NIC rather than a passport or BR number, so hold
      // it to the real format and say what is wrong rather than just "invalid".
      const check = validateNIC(form.nic);
      if (!check.valid) fe.nic = check.message;
    }
    if (!form.nationality) fe.nationality = 'Nationality is required';
    return fe;
  };

  const validateStep4 = () => {
    const fe = {};
    if (!form.addressLine1?.trim()) fe.addressLine1 = 'Address Line 1 is required';
    if (!form.city?.trim()) fe.city = 'City is required';
    if (!form.district) fe.district = 'District is required';
    if (!form.postalCode?.trim()) fe.postalCode = 'Postal Code is required';
    if (!form.preferredContact) fe.preferredContact = 'Preferred contact method is required';
    return fe;
  };

  const nextStep = () => {
    let fe = {};
    if (step === 1) {
      fe = validateStep1();
      if (Object.keys(fe).length > 0) {
        setFieldErrors(fe);
        if (!phoneVerified && !fe.nic && normalisedPhone().length === 9) {
          sendOtp();
        }
        return;
      }
    }
    if (step === 2) fe = validateStep2();
    if (step === 3) fe = validateStep3();
    
    if (Object.keys(fe).length > 0) {
      setFieldErrors(fe);
      return;
    }
    setStep(s => Math.min(s + 1, TOTAL_STEPS));
    window.scrollTo(0, 0);
  };

  const prevStep = () => {
    setStep(s => Math.max(s - 1, 1));
    window.scrollTo(0, 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (step < TOTAL_STEPS) return nextStep();

    const fe = validateStep4();
    if (Object.keys(fe).length > 0) { 
      setFieldErrors(fe); 
      return; 
    }

    setLoading(true);
    setError('');

    try {
      const payload = {
        name: `${form.title} ${form.fullName.trim()}`,
        phone: form.phone.replace(/[\s+\-()]/g, ''),
        NIC: form.nic.trim().toUpperCase(),
        role: 'Customer',
        title: form.title,
        dob: form.dob,
        gender: form.gender,
        nationality: form.nationality,
        contactNumber: form.contactNumber.trim(),
        addressLine1: form.addressLine1.trim(),
        addressLine2: form.addressLine2.trim(),
        city: form.city.trim(),
        district: form.district,
        postalCode: form.postalCode.trim(),
        preferredContact: form.preferredContact,
        // Identity documents captured in step 2.
        nicFront: form.nicFront,
        nicBack: form.nicBack,
        facePhoto: form.facePhoto
      };

      const res = await api.post('/auth/register', payload);
      const data = res.data;

      // Registered and phone-verified — sign them straight in.
      let accounts = [];
      try {
        const lookup = await api.post(
          '/customers/lookup',
          { phoneNumber: normalisedPhone() },
          data?.accessToken ? { headers: { Authorization: `Bearer ${data.accessToken}` } } : undefined
        );
        if (lookup.data?.customerExists && Array.isArray(lookup.data.customers)) {
          accounts = lookup.data.customers;
        }
      } catch {
        // Non-fatal — they can still apply for a new connection.
      }

      const customerProfile = data.customer || data.user;
      saveSession({
        phone: normalisedPhone(),
        customer: customerProfile || null,
        user: customerProfile || null,
        accountsList: accounts,
        tokens: { accessToken: data.accessToken, refreshToken: data.refreshToken },
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="signup-root">
      <div className="signup-card">
        
        {/* LEFT SIDEBAR */}
        <div 
          className="signup-sidebar" 
          style={{ 
            backgroundImage: `linear-gradient(160deg, rgba(6, 40, 110, 0.95) 0%, rgba(6, 40, 110, 0.88) 40%, rgba(3, 70, 50, 0.95) 100%), url(${signupBgImage})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center bottom',
            backgroundRepeat: 'no-repeat'
          }}
        >
          <div className="signup-sidebar-inner">
            <div className="signup-badge">
              <IconLock /> Secure &amp; Trusted
            </div>
            <h1 className="signup-sidebar-title">Create Your Account</h1>
            <p className="signup-sidebar-desc">
              Join SLTMobitel EasyApply and enjoy seamless self-service for connections, relocations and upgrades.
            </p>
            <div className="signup-features">
              <div className="signup-feature-item">
                <div className="signup-feature-icon"><IconShield /></div>
                <div>
                  <p className="signup-feature-title">100% Secure Process</p>
                  <p>Your data is safe with us</p>
                </div>
              </div>
              <div className="signup-feature-item">
                <div className="signup-feature-icon"><IconZap /></div>
                <div>
                  <p className="signup-feature-title">Instant Verification</p>
                  <p>Quick and easy account setup</p>
                </div>
              </div>
              <div className="signup-feature-item">
                <div className="signup-feature-icon"><IconHeadphones /></div>
                <div>
                  <p className="signup-feature-title">24/7 Support</p>
                  <p>We're here to help you anytime</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE (Form) */}
        <div className="signup-form-section">
          
          {/* Stepper Header */}
          <div className="signup-stepper">
            {[
              { n: 1, label: 'Account Details' },
              { n: 2, label: 'Identity' },
              { n: 3, label: 'Personal Details' },
              { n: 4, label: 'Address Details' },
            ].map(({ n, label }) => (
              <React.Fragment key={n}>
                {n > 1 && <div className={`signup-step-line ${step >= n ? 'active-line' : ''}`}></div>}
                <div className={`signup-step ${step >= n ? 'active' : ''}`}>
                  <div className="signup-step-num">{n}</div>
                  <span>{label}</span>
                </div>
              </React.Fragment>
            ))}
          </div>

          <div className="signup-form-header">
            <div className="signup-form-header-icon">
              {step === 1 && <IconUser />}
              {step === 2 && <IconCard />}
              {step === 3 && <IconUser />}
              {step === 4 && <IconMapPin />}
            </div>
            <div>
              <h2>{
                step === 1 ? 'Account Information'
                : step === 2 ? 'Identity Verification'
                : step === 3 ? 'Personal Information'
                : 'Address Information'
              }</h2>
              <p>
                {step === 1 ? 'Please fill in your details to create your account'
                 : step === 2 ? 'Upload or photograph your NIC and a headshot'
                 : step === 3 ? 'Please provide your personal details'
                 : 'Please provide your address details'}
              </p>
            </div>
          </div>

          <div role="alert" aria-live="assertive">{error && <div className="signup-error">{error}</div>}</div>

          <form onSubmit={handleSubmit} noValidate className="signup-form">
            
            {/* STEP 1 FIELDS */}
            {step === 1 && (
              <>
                <div className="signup-row" style={{ gridTemplateColumns: '1fr' }}>
                  {/* NIC Number */}
                  <div className="signup-field">
                    <label className="signup-label" htmlFor="signup-nic-step1">
                      NIC Number <span className="signup-required" aria-hidden="true">*</span>
                    </label>
                    <div className={`signup-input-wrap ${fieldErrors.nic ? 'has-error' : ''}`}>
                      <span className="signup-input-icon" aria-hidden="true"><IconCard /></span>
                      <input
                        id="signup-nic-step1"
                        name="nic"
                        type="text"
                        required
                        autoCapitalize="characters"
                        className="signup-input"
                        placeholder="e.g. 200210104449 or 851234567V"
                        maxLength={12}
                        readOnly={phoneVerified}
                        aria-invalid={!!fieldErrors.nic}
                        aria-describedby={fieldErrors.nic ? 'signup-nic-error' : 'signup-nic-help'}
                        value={form.nic}
                        onChange={set('nic')}
                      />
                    </div>
                    {fieldErrors.nic
                      ? <p className="signup-field-error" id="signup-nic-error">{fieldErrors.nic}</p>
                      : <p className="signup-field-help" id="signup-nic-help">Enter your 12-digit or 9-digit (with V/X) National Identity Card number.</p>}
                  </div>

                  {/* Mobile Number */}
                  <div className="signup-field">
                    <label className="signup-label" htmlFor="signup-phone">
                      Mobile Number <span className="signup-required" aria-hidden="true">*</span>
                    </label>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'stretch' }}>
                      <div className={`signup-input-wrap ${fieldErrors.phone ? 'has-error' : ''}`} style={{ flex: 1 }}>
                        <span className="signup-input-icon" aria-hidden="true"><IconPhone /></span>
                        <span className="signup-input-prefix" aria-hidden="true">+94</span>
                        <input
                          id="signup-phone"
                          name="phone"
                          type="tel"
                          required
                          inputMode="numeric"
                          autoComplete="tel-national"
                          className="signup-input"
                          placeholder="77 123 4567"
                          value={form.phone}
                          onChange={set('phone')}
                          maxLength={9}
                          readOnly={phoneVerified}
                          aria-invalid={!!fieldErrors.phone}
                          aria-describedby={fieldErrors.phone ? 'signup-phone-error' : 'signup-phone-help'}
                        />
                      </div>
                      {phoneVerified ? (
                        <span className="auth-verified-badge">
                          <FiCheck size={15} aria-hidden="true" /> Verified
                        </span>
                      ) : (
                        <button
                          type="button"
                          ref={verifyBtnRef}
                          className="auth-verify-btn"
                          onClick={sendOtp}
                          disabled={sendingOtp}
                          aria-busy={sendingOtp}
                        >
                          {sendingOtp ? 'Sending…' : 'Verify'}
                        </button>
                      )}
                    </div>
                    {fieldErrors.phone
                      ? <p className="signup-field-error" id="signup-phone-error">{fieldErrors.phone}</p>
                      : <p className="signup-field-help" id="signup-phone-help">
                          {phoneVerified
                            ? 'Identity and mobile number verified.'
                            : "Enter 9 digits without leading 0. Select Verify or Continue to receive a 6-digit OTP code."}
                        </p>}
                  </div>
                </div>
              </>
            )}

            {/* STEP 2 FIELDS */}
            {step === 2 && (
              <>
                <p style={{ margin: '0 0 1.25rem 0', fontSize: '0.88rem', color: '#475569' }}>
                  Please upload or photograph the front and back of your National Identity Card (NIC).
                  Our system will automatically fetch your details to save your time.
                </p>

                {ocrStatus && (
                  <div className={`nic-scan-banner ${ocrStatus.type}`}>
                    {ocrStatus.type === 'loading' && (
                      <span className="nic-scan-icon-spin"><FiRefreshCw size={18} /></span>
                    )}
                    {ocrStatus.type === 'success' && (
                      <FiCheck size={18} />
                    )}
                    {ocrStatus.type === 'error' && (
                      <FiAlertCircle size={18} />
                    )}
                    <span>{ocrStatus.message}</span>
                  </div>
                )}

                <IdentityCaptureField
                  label="NIC — Front Side"
                  variant="document"
                  required
                  value={form.nicFront}
                  error={fieldErrors.nicFront}
                  onChange={(v) => {
                    nicFrontRef.current = v;
                    setForm((f) => ({ ...f, nicFront: v }));
                    setFieldErrors((fe) => ({ ...fe, nicFront: undefined }));
                    if (v) triggerNicScan(v, nicBackRef.current);
                  }}
                  instructions={[
                    'Place the front of your NIC on a flat, dark surface',
                    'Make sure all four corners are inside the frame',
                    'Avoid glare — the photo and number must be readable',
                  ]}
                  helpText="Use the back camera for the clearest result."
                />

                <IdentityCaptureField
                  label="NIC — Back Side"
                  variant="document"
                  required
                  value={form.nicBack}
                  error={fieldErrors.nicBack}
                  onChange={(v) => {
                    nicBackRef.current = v;
                    setForm((f) => ({ ...f, nicBack: v }));
                    setFieldErrors((fe) => ({ ...fe, nicBack: undefined }));
                    if (v && nicFrontRef.current) triggerNicScan(nicFrontRef.current, v);
                  }}
                  instructions={[
                    'Turn the card over and capture the reverse side',
                    'Keep the whole card inside the frame',
                  ]}
                />

                <IdentityCaptureField
                  label="Your Photo (Headshot) — Optional"
                  variant="face"
                  required={false}
                  value={form.facePhoto}
                  error={fieldErrors.facePhoto}
                  onChange={(v) => {
                    setForm((f) => ({ ...f, facePhoto: v }));
                    setFieldErrors((fe) => ({ ...fe, facePhoto: undefined }));
                  }}
                  instructions={[
                    'Look straight at the camera in good, even lighting',
                    'Centre your face in the oval and fill the frame',
                    'No hat, sunglasses or face covering — prescription glasses are fine',
                  ]}
                  helpText="Optional headshot for secondary verification."
                />
              </>
            )}

            {step === 3 && (
              <>
                <div className="signup-row">
                  <div className="signup-field">
                    <label className="signup-label" htmlFor="signup-title">
                      Title <span className="signup-required" aria-hidden="true">*</span>
                      {autoFilledFields.has('title') && (
                        <span className="autofill-badge"><FiCheck size={10} /> Auto-filled</span>
                      )}
                    </label>
                    <div className={`signup-input-wrap ${fieldErrors.title ? 'has-error' : ''}`}>
                      <span className="signup-input-icon"><IconUser /></span>
                      <select className="signup-input signup-select" id="signup-title" value={form.title} onChange={set('title')}>
                        <option value="Mr.">Mr.</option>
                        <option value="Mrs.">Mrs.</option>
                        <option value="Ms.">Ms.</option>
                        <option value="Dr.">Dr.</option>
                        <option value="Rev.">Rev.</option>
                      </select>
                    </div>
                    {fieldErrors.title && <p className="signup-field-error">{fieldErrors.title}</p>}
                  </div>
                  <div className="signup-field">
                    <label className="signup-label" htmlFor="signup-dob">
                      Date of Birth <span className="signup-required" aria-hidden="true">*</span>
                      {autoFilledFields.has('dob') && (
                        <span className="autofill-badge"><FiCheck size={10} /> Auto-filled</span>
                      )}
                    </label>
                    <div className={`signup-input-wrap ${fieldErrors.dob ? 'has-error' : ''}`}>
                      <span className="signup-input-icon"><IconCalendar /></span>
                      <input type="date" className="signup-input" id="signup-dob" value={form.dob} onChange={set('dob')} />
                    </div>
                    {fieldErrors.dob && <p className="signup-field-error">{fieldErrors.dob}</p>}
                  </div>
                </div>

                <div className="signup-row">
                  <div className="signup-field">
                    <label className="signup-label" htmlFor="signup-fullname">
                      Full Name (As per NIC/Passport) <span className="signup-required" aria-hidden="true">*</span>
                      {autoFilledFields.has('fullName') && (
                        <span className="autofill-badge"><FiCheck size={10} /> Auto-filled</span>
                      )}
                    </label>
                    <div className={`signup-input-wrap ${fieldErrors.fullName ? 'has-error' : ''}`}>
                      <span className="signup-input-icon"><IconUser /></span>
                      <input type="text" className="signup-input" placeholder="John Michael Perera" id="signup-fullname" value={form.fullName} onChange={set('fullName')} />
                    </div>
                    {fieldErrors.fullName && <p className="signup-field-error">{fieldErrors.fullName}</p>}
                  </div>
                  <div className="signup-field">
                    <span className="signup-label" id="signup-gender-label">
                      Gender <span className="signup-required" aria-hidden="true">*</span>
                      {autoFilledFields.has('gender') && (
                        <span className="autofill-badge"><FiCheck size={10} /> Auto-filled</span>
                      )}
                    </span>
                    <div className="signup-radio-group" role="radiogroup" aria-labelledby="signup-gender-label">
                      <label className="signup-radio-label">
                        <input type="radio" name="gender" value="Male" checked={form.gender === 'Male'} onChange={set('gender')} /> Male
                      </label>
                      <label className="signup-radio-label">
                        <input type="radio" name="gender" value="Female" checked={form.gender === 'Female'} onChange={set('gender')} /> Female
                      </label>
                      <label className="signup-radio-label">
                        <input type="radio" name="gender" value="Other" checked={form.gender === 'Other'} onChange={set('gender')} /> Other
                      </label>
                    </div>
                    {fieldErrors.gender && <p className="signup-field-error">{fieldErrors.gender}</p>}
                  </div>
                </div>

                <div className="signup-row">
                  <div className="signup-field">
                    <label className="signup-label" htmlFor="signup-nic">
                      NIC / Passport / BR Number <span className="signup-required" aria-hidden="true">*</span>
                      {autoFilledFields.has('nic') && (
                        <span className="autofill-badge"><FiCheck size={10} /> Auto-filled</span>
                      )}
                    </label>
                    <div className={`signup-input-wrap ${fieldErrors.nic ? 'has-error' : ''}`}>
                      <span className="signup-input-icon"><IconCard /></span>
                      <input type="text" className="signup-input" placeholder="e.g. 199012345678" id="signup-nic" value={form.nic} onChange={set('nic')} maxLength="12" />
                    </div>
                    {fieldErrors.nic ? <p className="signup-field-error">{fieldErrors.nic}</p> : <p className="signup-field-help">Enter your National Identity Card, Passport or Birth Registration number</p>}
                  </div>
                  <div className="signup-field">
                    <label className="signup-label" htmlFor="signup-nationality">Nationality <span className="signup-required" aria-hidden="true">*</span></label>
                    <div className={`signup-input-wrap ${fieldErrors.nationality ? 'has-error' : ''}`}>
                      <span className="signup-input-icon"><IconGlobe /></span>
                      <select className="signup-input signup-select" id="signup-nationality" value={form.nationality} onChange={set('nationality')}>
                        <option value="Sri Lankan">Sri Lankan</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    {fieldErrors.nationality && <p className="signup-field-error">{fieldErrors.nationality}</p>}
                  </div>
                </div>

                <div className="signup-row">
                  <div className="signup-field">
                    <label className="signup-label" htmlFor="signup-contact">Contact Number (Optional)</label>
                    <div className="signup-input-wrap">
                      <span className="signup-input-icon"><IconPhone /></span>
                      <input type="tel" className="signup-input" placeholder="011 2 345 678" id="signup-contact" value={form.contactNumber} onChange={set('contactNumber')} maxLength="10" />
                    </div>
                  </div>
                  <div></div>
                </div>
              </>
            )}

            {/* STEP 4 FIELDS */}
            {step === 4 && (
              <>
                <div className="signup-row">
                  <div className="signup-field">
                    <label className="signup-label" htmlFor="signup-address1">
                      Address Line 1 <span className="signup-required" aria-hidden="true">*</span>
                      {autoFilledFields.has('addressLine1') && (
                        <span className="autofill-badge"><FiCheck size={10} /> Auto-filled</span>
                      )}
                    </label>
                    <div className={`signup-input-wrap ${fieldErrors.addressLine1 ? 'has-error' : ''}`}>
                      <span className="signup-input-icon"><IconMapPin /></span>
                      <input type="text" className="signup-input" placeholder="123, Galle Road" id="signup-address1" value={form.addressLine1} onChange={set('addressLine1')} />
                    </div>
                    {fieldErrors.addressLine1 && <p className="signup-field-error">{fieldErrors.addressLine1}</p>}
                  </div>
                  <div className="signup-field">
                    <label className="signup-label" htmlFor="signup-address2">
                      Address Line 2 (Optional)
                      {autoFilledFields.has('addressLine2') && (
                        <span className="autofill-badge"><FiCheck size={10} /> Auto-filled</span>
                      )}
                    </label>
                    <div className="signup-input-wrap">
                      <input type="text" className="signup-input" style={{ paddingLeft: '1rem' }} placeholder="Colombo 03" id="signup-address2" value={form.addressLine2} onChange={set('addressLine2')} />
                    </div>
                  </div>
                </div>

                <div className="signup-row">
                  <div className="signup-field">
                    <label className="signup-label" htmlFor="signup-city">
                      City <span className="signup-required" aria-hidden="true">*</span>
                      {autoFilledFields.has('city') && (
                        <span className="autofill-badge"><FiCheck size={10} /> Auto-filled</span>
                      )}
                    </label>
                    <div className={`signup-input-wrap ${fieldErrors.city ? 'has-error' : ''}`}>
                      <span className="signup-input-icon"><IconBuilding /></span>
                      <input type="text" className="signup-input" placeholder="Colombo" id="signup-city" value={form.city} onChange={set('city')} />
                    </div>
                    {fieldErrors.city && <p className="signup-field-error">{fieldErrors.city}</p>}
                  </div>
                  <div className="signup-field">
                    <label className="signup-label" htmlFor="signup-district">
                      District <span className="signup-required" aria-hidden="true">*</span>
                      {autoFilledFields.has('district') && (
                        <span className="autofill-badge"><FiCheck size={10} /> Auto-filled</span>
                      )}
                    </label>
                    <div className={`signup-input-wrap ${fieldErrors.district ? 'has-error' : ''}`}>
                      <span className="signup-input-icon"><IconBuilding /></span>
                      <select className="signup-input signup-select" id="signup-district" value={form.district} onChange={set('district')}>
                        <option value="Ampara">Ampara</option>
                        <option value="Anuradhapura">Anuradhapura</option>
                        <option value="Badulla">Badulla</option>
                        <option value="Batticaloa">Batticaloa</option>
                        <option value="Colombo">Colombo</option>
                        <option value="Galle">Galle</option>
                        <option value="Gampaha">Gampaha</option>
                        <option value="Hambantota">Hambantota</option>
                        <option value="Jaffna">Jaffna</option>
                        <option value="Kalutara">Kalutara</option>
                        <option value="Kandy">Kandy</option>
                        <option value="Kegalle">Kegalle</option>
                        <option value="Kilinochchi">Kilinochchi</option>
                        <option value="Kurunegala">Kurunegala</option>
                        <option value="Mannar">Mannar</option>
                        <option value="Matale">Matale</option>
                        <option value="Matara">Matara</option>
                        <option value="Monaragala">Monaragala</option>
                        <option value="Mullaitivu">Mullaitivu</option>
                        <option value="Nuwara Eliya">Nuwara Eliya</option>
                        <option value="Polonnaruwa">Polonnaruwa</option>
                        <option value="Puttalam">Puttalam</option>
                        <option value="Ratnapura">Ratnapura</option>
                        <option value="Trincomalee">Trincomalee</option>
                        <option value="Vavuniya">Vavuniya</option>
                      </select>
                    </div>
                    {fieldErrors.district && <p className="signup-field-error">{fieldErrors.district}</p>}
                  </div>
                </div>

                <div className="signup-row">
                  <div className="signup-field">
                    <label className="signup-label" htmlFor="signup-postal">
                      Postal Code <span className="signup-required" aria-hidden="true">*</span>
                      {autoFilledFields.has('postalCode') && (
                        <span className="autofill-badge"><FiCheck size={10} /> Auto-filled</span>
                      )}
                    </label>
                    <div className={`signup-input-wrap ${fieldErrors.postalCode ? 'has-error' : ''}`}>
                      <span className="signup-input-icon"><IconBuilding /></span>
                      <input type="text" className="signup-input" placeholder="00300" id="signup-postal" value={form.postalCode} onChange={set('postalCode')} />
                    </div>
                    {fieldErrors.postalCode && <p className="signup-field-error">{fieldErrors.postalCode}</p>}
                  </div>
                  <div className="signup-field">
                    <span className="signup-label" id="signup-contact-label">Preferred Contact Method <span className="signup-required" aria-hidden="true">*</span></span>
                    <div className="signup-contact-methods" role="radiogroup" aria-labelledby="signup-contact-label">
                      {[
                        { value: 'Email', Icon: IconMail },
                        { value: 'SMS', Icon: IconPhone },
                        { value: 'Call', Icon: IconPhone },
                      ].map(({ value, Icon }) => (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={form.preferredContact === value}
                          className={`signup-contact-method ${form.preferredContact === value ? 'active' : ''}`}
                          onClick={() => setForm({ ...form, preferredContact: value })}
                        >
                          <Icon aria-hidden="true" /> {value}
                        </button>
                      ))}
                    </div>
                    {fieldErrors.preferredContact && <p className="signup-field-error">{fieldErrors.preferredContact}</p>}
                  </div>
                </div>

                <div className="signup-secure-box">
                  <div className="signup-secure-icon">
                    <IconShield />
                  </div>
                  <div>
                    <p className="signup-secure-title">Your Information is Secure</p>
                    <p>We use industry-standard encryption to protect your personal data.<br/>Your information will only be used to provide you with our services.</p>
                  </div>
                </div>
              </>
            )}

            {/* BUTTONS */}
            <div className="signup-action-row">
              {step === 1 ? (
                <>
                  <button type="button" className="signup-btn-secondary" onClick={() => navigate(-1)}>Cancel</button>
                  <button type="submit" className="signup-btn">
                    Continue <IconArrowRight />
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="signup-btn-secondary" onClick={prevStep}>
                    <IconArrowLeft /> Back
                  </button>
                  <button type="submit" className={`signup-btn ${loading ? 'loading' : ''}`} disabled={loading}>
                    {loading ? <div className="signup-spinner" /> : (step === TOTAL_STEPS ? 'Create Account' : 'Continue')}
                    {!loading && <IconArrowRight />}
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* EMAIL VERIFICATION — TEMPORARILY DISABLED (see banner near the top).
          The dialog below is intact and only needs uncommenting. */}
      {/*
            {emailModalOpen && (
        <div className="otp-overlay" onClick={() => setEmailModalOpen(false)}>
          <div
            className="otp-dialog"
            ref={emailModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="email-otp-title"
            aria-describedby="email-otp-desc"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setEmailModalOpen(false)}
              style={{ position: 'absolute', top: '0.6rem', right: '0.6rem', background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '40px', height: '40px', borderRadius: '8px' }}
              aria-label="Close verification dialog"
            >
              <FiX size={20} aria-hidden="true" />
            </button>

            <div style={{ backgroundColor: '#eff6ff', color: '#0b4a91', width: '54px', height: '54px', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem auto' }}>
              <IconMail />
            </div>

            <h3 id="email-otp-title" style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0f172a', margin: '0 0 0.3rem 0' }}>
              Verify Your Email Address
            </h3>
            <p id="email-otp-desc" style={{ fontSize: '0.85rem', color: '#5b6472', marginBottom: '1.5rem', fontWeight: 500 }}>
              Enter the 6-digit code sent to <strong style={{ color: '#0f172a' }}>{form.email}</strong>
            </p>

            <div role="group" aria-labelledby="email-otp-desc" className="otp-boxes" style={{ justifyContent: 'center', marginBottom: '1rem' }}>
              {emailOtp.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => { emailOtpRefs.current[index] = el; }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  maxLength={1}
                  value={digit}
                  disabled={verifyingEmailOtp}
                  aria-label={`Email verification code digit ${index + 1} of 6`}
                  aria-invalid={!!emailOtpError}
                  onChange={(e) => handleEmailOtpChange(index, e.target.value)}
                  onKeyDown={(e) => handleEmailOtpKeyDown(index, e)}
                  className={`otp-box ${digit ? 'is-filled' : ''} ${emailOtpError ? 'is-error' : ''}`}
                  style={{ flex: '0 0 44px', width: '44px' }}
                />
              ))}
            </div>

            <div role="alert" aria-live="assertive">
              {emailOtpError && (
                <p style={{ color: '#b91c1c', fontSize: '0.82rem', marginBottom: '1rem', fontWeight: 700 }}>{emailOtpError}</p>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
              {emailResendIn > 0 ? (
                <span style={{ fontSize: '0.8rem', color: '#5b6472', fontWeight: 600 }} aria-live="polite">
                  Resend code in <strong style={{ color: '#0f172a' }}>{emailResendIn}s</strong>
                </span>
              ) : (
                <button type="button" className="auth-link-btn" onClick={handleResendEmailOtp} disabled={verifyingEmailOtp}>
                  <FiRefreshCw size={13} aria-hidden="true" />
                  <span>Resend Code</span>
                </button>
              )}

              {import.meta.env.DEV && (
                <p className="auth-dev-hint" style={{ margin: 0 }}>
                  Email delivery is not wired up yet — use code <strong>000000</strong>.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
      */}

      {/* OTP Verification Modal — blurs everything behind it */}
      {otpModalOpen && (
        <div className="otp-overlay" onClick={() => setOtpModalOpen(false)}>
            <div
              className="otp-dialog"
              onClick={(e) => e.stopPropagation()}
              ref={modalRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="otp-dialog-title"
              aria-describedby="otp-dialog-desc"
            >
              <button
                type="button"
                onClick={() => setOtpModalOpen(false)}
                style={{ position: 'absolute', top: '0.6rem', right: '0.6rem', background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '40px', height: '40px', borderRadius: '12px' }}
                aria-label="Close verification dialog"
              >
                <FiX size={20} aria-hidden="true" />
              </button>

              <div
                style={{
                  backgroundColor: '#dcfce7',
                  color: '#16a34a',
                  width: '54px',
                  height: '54px',
                  borderRadius: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1.25rem auto',
                }}
              >
                <FiShield size={26} aria-hidden="true" />
              </div>

              <h3 id="otp-dialog-title" style={{ fontSize: '1.25rem', fontWeight: 900, color: '#0f172a', margin: '0 0 0.3rem 0' }}>
                Verify Your Mobile Number
              </h3>
              <p id="otp-dialog-desc" style={{ fontSize: '0.85rem', color: '#5b6472', marginBottom: '1.25rem', fontWeight: 500 }}>
                Enter the 6-digit code sent to <strong style={{ color: '#0f172a' }}>+94 {normalisedPhone()}</strong>
              </p>

              {/* 15-Minute Lockout Display */}
              {isLockedOut && (
                <div
                  role="alert"
                  style={{
                    backgroundColor: '#fff1f2',
                    border: '1.5px solid #fecdd3',
                    color: '#be123c',
                    padding: '0.85rem 1rem',
                    borderRadius: '12px',
                    marginBottom: '1rem',
                    textAlign: 'center',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem', marginBottom: '0.35rem' }}>
                    <FiLock size={16} />
                    <span>Too many incorrect OTP attempts. OTP verification is locked for 15 minutes.</span>
                  </div>
                  <div style={{ color: '#9f1239', fontWeight: 800, fontSize: '0.95rem' }}>
                    OTP verification locked. Try again in {formatTimer(lockoutIn)}
                  </div>
                </div>
              )}

              {/* 5-Minute Expiry Countdown Display */}
              {!isLockedOut && (
                <div style={{ marginBottom: '1rem', fontSize: '0.85rem' }}>
                  {isOtpExpired ? (
                    <span style={{ color: '#b42318', fontWeight: 700 }}>OTP expired</span>
                  ) : (
                    <span style={{ color: '#0369a1', fontWeight: 700 }}>OTP expires in {formatTimer(otpExpiresIn)}</span>
                  )}
                </div>
              )}

              <div
                role="group"
                aria-labelledby="otp-dialog-desc"
                className="otp-boxes"
                style={{ justifyContent: 'center', marginBottom: '1rem' }}
              >
                {otp.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => { otpRefs.current[index] = el; }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? 'one-time-code' : 'off'}
                    maxLength={1}
                    value={digit}
                    disabled={verifyingOtp || isLockedOut || isOtpExpired}
                    aria-label={`Verification code digit ${index + 1} of 6`}
                    aria-invalid={!!otpError}
                    onChange={(e) => handleOtpChange(index, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(index, e)}
                    className={`otp-box ${digit ? 'is-filled' : ''} ${otpError ? 'is-error' : ''}`}
                    style={{ flex: '0 0 44px', width: '44px' }}
                  />
                ))}
              </div>

              <div role="alert" aria-live="assertive">
                {otpError && (
                  <p style={{ color: '#b91c1c', fontSize: '0.82rem', marginBottom: '1rem', fontWeight: 700 }}>
                    {otpError}
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
                {/* Resend section: hidden while OTP is valid, appears immediately after expiry */}
                {isOtpExpired && !isLockedOut && (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem' }}>
                    <button
                      type="button"
                      className="auth-link-btn"
                      onClick={handleResendOtp}
                      disabled={verifyingOtp || sendingOtp}
                      id="btn-resend-signup-otp"
                    >
                      <FiRefreshCw size={13} aria-hidden="true" />
                      <span>{sendingOtp ? 'Sending…' : 'Resend OTP'}</span>
                    </button>
                  </div>
                )}

                {import.meta.env.DEV && (
                  <p className="auth-dev-hint" style={{ margin: 0 }}>
                    Development only — demo code <strong>000000</strong> is accepted when OTP is active and valid.
                  </p>
                )}
              </div>
            </div>
        </div>
      )}
    </div>
  );
}
