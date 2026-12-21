import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  OTP_STORAGE_PREFIX,
  OTP_EXPIRED_MESSAGE_TTL_MS,
  formatTimer,
  normalizeOtpTarget,
  saveOtpTimers,
  getOtpTimers,
  clearOtpTimers,
  clearExpiredOtpTimers,
  cleanupExpiredOtpStorage,
  remainingSecondsUntil,
} from '../otpSecurity.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_SRC = path.resolve(__dirname, '../../..');

// Setup minimal localStorage mock for Node test environment
class MockLocalStorage {
  constructor() {
    this.store = new Map();
  }
  getItem(key) {
    return this.store.has(key) ? this.store.get(key) : null;
  }
  setItem(key, value) {
    this.store.set(key, String(value));
  }
  removeItem(key) {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}

test('formatTimer', async (t) => {
  await t.test('formats 5 minutes as 05:00', () => {
    assert.equal(formatTimer(300), '05:00');
  });

  await t.test('formats 4 minutes 59 seconds as 04:59', () => {
    assert.equal(formatTimer(299), '04:59');
  });

  await t.test('formats 59 seconds as 00:59', () => {
    assert.equal(formatTimer(59), '00:59');
  });

  await t.test('formats 1 second as 00:01', () => {
    assert.equal(formatTimer(1), '00:01');
  });

  await t.test('formats 0 seconds as 00:00', () => {
    assert.equal(formatTimer(0), '00:00');
  });

  await t.test('formats negative numbers safely as 00:00', () => {
    assert.equal(formatTimer(-10), '00:00');
  });

  await t.test('formats 14 minutes 59 seconds as 14:59 (for 15-minute lockout display)', () => {
    assert.equal(formatTimer(899), '14:59');
  });

  await t.test('formats 15 minutes as 15:00', () => {
    assert.equal(formatTimer(900), '15:00');
  });

  await t.test('handles non-numeric or null input gracefully as 00:00', () => {
    assert.equal(formatTimer(null), '00:00');
    assert.equal(formatTimer(undefined), '00:00');
    assert.equal(formatTimer('abc'), '00:00');
  });
});

test('saveOtpTimers, getOtpTimers and clearOtpTimers', async (t) => {
  const originalLocalStorage = globalThis.localStorage;
  globalThis.localStorage = new MockLocalStorage();

  t.after(() => {
    globalThis.localStorage = originalLocalStorage;
  });

  await t.test('saves and retrieves accurate 5-minute countdown seconds; resend is blocked while valid', () => {
    const phone = '0771234567';
    const now = Date.now();
    const expiresAt = new Date(now + 300 * 1000).toISOString();
    const resendAvailableAt = expiresAt;

    saveOtpTimers(phone, { expiresAt, resendAvailableAt });

    const timers = getOtpTimers(phone);
    assert.ok(timers.expiresIn >= 298 && timers.expiresIn <= 300);
    assert.equal(timers.isExpired, false);
    assert.equal(timers.canResend, false, 'Resend is blocked while OTP is valid');
    assert.equal(timers.resendIn, 0, 'No additional cooldown countdown');
    assert.equal(timers.isLocked, false);
  });

  await t.test('reports isExpired=true and enables immediate resend with NO 60s cooldown', () => {
    const phone = '0771234567';
    const now = Date.now();
    // OTP expired 10 seconds ago
    const pastExpiresAt = new Date(now - 10 * 1000).toISOString();

    saveOtpTimers(phone, { expiresAt: pastExpiresAt, resendAvailableAt: pastExpiresAt });

    const timers = getOtpTimers(phone);
    assert.equal(timers.expiresIn, 0);
    assert.equal(timers.isExpired, true);
    assert.equal(timers.canResend, true, 'Resend is immediately enabled upon expiry');
    assert.equal(timers.resendIn, 0, 'No 60-second cooldown period');
  });

  await t.test('simulating page reload calculates timers from server timestamps without resetting to 05:00', () => {
    const phone = '0771234567';
    const t0 = Date.now();
    const expiresAt = new Date(t0 + 300 * 1000).toISOString();

    // Step 1: Initial OTP issue
    saveOtpTimers(phone, { expiresAt, resendAvailableAt: expiresAt });
    const initialTimers = getOtpTimers(phone);
    assert.equal(initialTimers.isExpired, false);
    assert.ok(initialTimers.expiresIn >= 298 && initialTimers.expiresIn <= 300);
    assert.equal(initialTimers.canResend, false);

    // Step 2: Simulate page reload 180 seconds later (2 minutes left of 5 minutes)
    const simulatedNow = t0 + 180 * 1000;
    const originalDateNow = Date.now;
    Date.now = () => simulatedNow;
    try {
      const reloadedTimers = getOtpTimers(phone);
      assert.equal(reloadedTimers.isExpired, false, 'Still within first 5 minutes');
      assert.ok(reloadedTimers.expiresIn >= 118 && reloadedTimers.expiresIn <= 120,
        `expiresIn should be ~120s after 180s elapsed (got ${reloadedTimers.expiresIn})`);
      assert.equal(reloadedTimers.canResend, false, 'Resend still blocked during 5-minute validity');

      // Step 3: Simulate page reload 305 seconds later (5 seconds after OTP expired)
      Date.now = () => t0 + 305 * 1000;
      const expiredReloaded = getOtpTimers(phone);
      assert.equal(expiredReloaded.isExpired, true, 'OTP has expired after 305s');
      assert.equal(expiredReloaded.expiresIn, 0);
      assert.equal(expiredReloaded.canResend, true, 'Resend is immediately available upon reload after expiry');
      assert.equal(expiredReloaded.resendIn, 0, 'No 60-second waiting period');
    } finally {
      Date.now = originalDateNow;
    }
  });

  await t.test('saves and reports active lockout state', () => {
    const phone = '0771234567';
    const now = Date.now();
    const lockedUntil = new Date(now + 15 * 60 * 1000).toISOString();

    saveOtpTimers(phone, { lockedUntil });

    const timers = getOtpTimers(phone);
    assert.equal(timers.isLocked, true);
    assert.equal(timers.canResend, false, 'Cannot resend while locked out');
    assert.ok(timers.lockoutIn >= 898 && timers.lockoutIn <= 900);
  });

  await t.test('clears OTP state on demand', () => {
    const phone = '0771234567';
    clearOtpTimers(phone);
    const timers = getOtpTimers(phone);
    assert.equal(timers.isLocked, false);
    assert.equal(timers.expiresIn, 0);
  });
});

test('normalizeOtpTarget', async (t) => {
  await t.test('normalizes phone numbers to standard 9 digits', () => {
    assert.equal(normalizeOtpTarget('0771234567'), '771234567');
    assert.equal(normalizeOtpTarget('+94 77 123 4567'), '771234567');
    assert.equal(normalizeOtpTarget('771234567'), '771234567');
  });

  await t.test('normalizes email addresses to lower-case trimmed string', () => {
    assert.equal(normalizeOtpTarget('User@Example.Com '), 'user@example.com');
    assert.equal(normalizeOtpTarget('  TEST.CUSTOMER@SLT.LK  '), 'test.customer@slt.lk');
  });
});

test('Email OTP Security: saveOtpTimers, getOtpTimers and clearOtpTimers with email target (Identical to Mobile)', async (t) => {
  const originalLocalStorage = globalThis.localStorage;
  globalThis.localStorage = new MockLocalStorage();

  t.after(() => {
    globalThis.localStorage = originalLocalStorage;
  });

  const email = 'customer.verify@slt.lk';

  await t.test('saves and retrieves accurate 5-minute countdown for email; resend is blocked while valid', () => {
    const now = Date.now();
    const expiresAt = new Date(now + 300 * 1000).toISOString();

    saveOtpTimers(email, { expiresAt, resendAvailableAt: expiresAt });

    const timers = getOtpTimers(email);
    assert.ok(timers.expiresIn >= 298 && timers.expiresIn <= 300);
    assert.equal(timers.isExpired, false);
    assert.equal(timers.canResend, false, 'Resend blocked while Email OTP is valid');
    assert.equal(timers.resendIn, 0);
    assert.equal(timers.isLocked, false);
  });

  await t.test('reports isExpired=true and enables immediate resend for email with NO 60s cooldown', () => {
    const now = Date.now();
    // Email OTP expired 10 seconds ago
    const pastExpiresAt = new Date(now - 10 * 1000).toISOString();

    saveOtpTimers(email, { expiresAt: pastExpiresAt, resendAvailableAt: pastExpiresAt });

    const timers = getOtpTimers(email);
    assert.equal(timers.expiresIn, 0);
    assert.equal(timers.isExpired, true);
    assert.equal(timers.canResend, true, 'Email resend is immediately enabled upon expiry');
    assert.equal(timers.resendIn, 0, 'No 60-second waiting period for email');
  });

  await t.test('saves and reports 15-minute lockout state for email target', () => {
    const now = Date.now();
    const lockedUntil = new Date(now + 15 * 60 * 1000).toISOString();

    saveOtpTimers(email, { lockedUntil });

    const timers = getOtpTimers(email);
    assert.equal(timers.isLocked, true);
    assert.equal(timers.canResend, false);
    assert.ok(timers.lockoutIn >= 898 && timers.lockoutIn <= 900);
  });

  await t.test('clears email OTP state on demand', () => {
    clearOtpTimers(email);
    const timers = getOtpTimers(email);
    assert.equal(timers.isLocked, false);
    assert.equal(timers.expiresIn, 0);
  });

  await t.test('clearExpiredOtpTimers removes stale OTP cache without dropping an active lockout', () => {
    const phone = '0771122334';
    const pastExpiresAt = new Date(Date.now() - 30 * 1000).toISOString();
    const futureLockout = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    // Case 1: Expired OTP with no lockout -> storage key removed completely
    saveOtpTimers(phone, { expiresAt: pastExpiresAt, resendAvailableAt: pastExpiresAt });
    clearExpiredOtpTimers(phone);
    assert.equal(globalThis.localStorage.getItem(`${OTP_STORAGE_PREFIX}771122334`), null);
    assert.equal(getOtpTimers(phone).isExpired, false);
    assert.equal(getOtpTimers(phone).canResend, true);

    // Case 2: Expired OTP + active lockout -> expired OTP cleared, lockout preserved
    saveOtpTimers(phone, {
      expiresAt: pastExpiresAt,
      resendAvailableAt: pastExpiresAt,
      lockedUntil: futureLockout,
    });
    clearExpiredOtpTimers(phone);
    const afterTimers = getOtpTimers(phone);
    assert.equal(afterTimers.isLocked, true);
    assert.equal(afterTimers.expiresAt, null);
    assert.equal(afterTimers.isExpired, false);
    clearOtpTimers(phone);
  });

  await t.test('remainingSecondsUntil calculates accurate remaining seconds from deadline', () => {
    const now = Date.now();
    assert.equal(remainingSecondsUntil(now + 125000, now), 125);
    assert.equal(remainingSecondsUntil(now + 1, now), 1);
    assert.equal(remainingSecondsUntil(now, now), 0);
    assert.equal(remainingSecondsUntil(now - 5000, now), 0);
    assert.equal(remainingSecondsUntil(0, now), 0);
  });

  await t.test('LoginPage enforces 1-hour background expired-message cleanup for both mobile and email without a 1-hour UI countdown', () => {
    const loginSrc = fs.readFileSync(
      path.join(FRONTEND_SRC, 'customer/pages/LoginPage.jsx'),
      'utf8'
    );
    assert.match(loginSrc, /clearExpiredOtpTimers/);
    assert.match(loginSrc, /cleanupExpiredOtpStorage/);
    assert.match(loginSrc, /OTP_EXPIRED_MESSAGE_TTL_MS/);
    assert.match(loginSrc, /remainingSecondsUntil/);
    assert.match(loginSrc, /visibilitychange/);
    assert.match(loginSrc, /phoneExpiredMessageDeadlineRef/);
    assert.match(loginSrc, /emailExpiredMessageDeadlineRef/);
    assert.match(loginSrc, /clearExpiredPhoneMessage/);
    assert.match(loginSrc, /clearExpiredEmailMessage/);
    assert.match(loginSrc, /setPhoneError\(\(prev\) => \(prev === msgToClear \? '' : prev\)\)/);
    assert.match(loginSrc, /setEmailError\(\(prev\) => \(prev === msgToClear \? '' : prev\)\)/);
    assert.match(loginSrc, /Your OTP has expired\. Please request a new OTP\./);
    assert.match(loginSrc, /login\.otpExpiredTag/);
  });

  await t.test('LandingPage no longer displays "~10 min" or "to apply" KPI card', () => {
    const landingSrc = fs.readFileSync(
      path.join(FRONTEND_SRC, 'customer/pages/LandingPage.jsx'),
      'utf8'
    );
    assert.doesNotMatch(landingSrc, /~10 min/);
    assert.doesNotMatch(landingSrc, /kpiTimeVal/);
    assert.doesNotMatch(landingSrc, /kpiTimeLabel/);
  });

  await t.test('1-hour expired OTP cleanup clears mobile and email states automatically without extending on refresh', () => {
    assert.equal(OTP_EXPIRED_MESSAGE_TTL_MS, 60 * 60 * 1000, 'Post-expiry message TTL is exactly 1 hour');

    const phone = '0779988776';
    const emailAddr = 'Expire.Check@SLT.LK';
    const t0 = Date.now();
    const phoneExpiresAt = new Date(t0 + 5 * 60 * 1000).toISOString();
    const emailExpiresAt = new Date(t0 + 5 * 60 * 1000 + 30 * 60 * 1000).toISOString(); // 30m later

    saveOtpTimers(phone, { expiresAt: phoneExpiresAt, resendAvailableAt: phoneExpiresAt });
    saveOtpTimers(emailAddr, { expiresAt: emailExpiresAt, resendAvailableAt: emailExpiresAt });

    // 10 minutes after phone OTP expired (still within 1 hour): expired message window active
    const duringHourPhone = getOtpTimers(phone, t0 + 15 * 60 * 1000);
    assert.equal(duringHourPhone.isExpired, true);
    assert.equal(duringHourPhone.expiresIn, 0);
    assert.equal(
      duringHourPhone.expiredMessageClearAt,
      new Date(phoneExpiresAt).getTime() + OTP_EXPIRED_MESSAGE_TTL_MS
    );

    // Simulating a page reload 30 minutes later: clearAt deadline must stay anchored to original expiry
    const reloadedPhone = getOtpTimers(phone, t0 + 45 * 60 * 1000);
    assert.equal(reloadedPhone.isExpired, true);
    assert.equal(
      reloadedPhone.expiredMessageClearAt,
      new Date(phoneExpiresAt).getTime() + OTP_EXPIRED_MESSAGE_TTL_MS
    );

    // Exactly 1 hour after phone OTP expiration (t0 + 65m): phone state clears automatically,
    // while email OTP (expiring later) remains untouched in its own key!
    const exactOneHourMs = t0 + 65 * 60 * 1000;
    cleanupExpiredOtpStorage(exactOneHourMs);
    assert.equal(globalThis.localStorage.getItem(`${OTP_STORAGE_PREFIX}779988776`), null);

    const afterOneHourPhone = getOtpTimers(phone, exactOneHourMs);
    assert.equal(afterOneHourPhone.isExpired, false);
    assert.equal(afterOneHourPhone.expiredMessageClearAt, null);
    assert.equal(afterOneHourPhone.canResend, true);

    const emailStillWithinHour = getOtpTimers(emailAddr, exactOneHourMs);
    assert.equal(emailStillWithinHour.isExpired, true, 'Email expired message remains independent from mobile');

    // Exactly 1 hour after email OTP expiration: email state also clears automatically
    const afterEmailHourMs = new Date(emailExpiresAt).getTime() + OTP_EXPIRED_MESSAGE_TTL_MS;
    cleanupExpiredOtpStorage(afterEmailHourMs);
    assert.equal(globalThis.localStorage.getItem(`${OTP_STORAGE_PREFIX}expire.check@slt.lk`), null);
    assert.equal(getOtpTimers(emailAddr, afterEmailHourMs).isExpired, false);
  });

  await t.test('2-day-old legacy expired OTP entries (without expiredMessageExpiresAt) are purged automatically on startup and before fresh OTPs', () => {
    const phone = '0771239876';
    const emailAddr = 'legacy.user@slt.lk';
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

    // Simulate legacy localStorage entries written before expiredMessageExpiresAt existed
    globalThis.localStorage.setItem(
      `${OTP_STORAGE_PREFIX}771239876`,
      JSON.stringify({ expiresAt: twoDaysAgo, resendAvailableAt: twoDaysAgo, updatedAt: Date.now() })
    );
    globalThis.localStorage.setItem(
      `${OTP_STORAGE_PREFIX}legacy.user@slt.lk`,
      JSON.stringify({ expiresAt: twoDaysAgo, resendAvailableAt: twoDaysAgo, updatedAt: Date.now() })
    );

    cleanupExpiredOtpStorage();
    assert.equal(globalThis.localStorage.getItem(`${OTP_STORAGE_PREFIX}771239876`), null);
    assert.equal(globalThis.localStorage.getItem(`${OTP_STORAGE_PREFIX}legacy.user@slt.lk`), null);
    assert.equal(getOtpTimers(phone).isExpired, false);
    assert.equal(getOtpTimers(emailAddr).isExpired, false);

    // Fresh OTP after 2 days works cleanly with a full 5-minute validity window
    const freshExpiry = new Date(Date.now() + 300 * 1000).toISOString();
    saveOtpTimers(phone, { expiresAt: freshExpiry, resendAvailableAt: freshExpiry, lockedUntil: null });
    const freshTimers = getOtpTimers(phone);
    assert.equal(freshTimers.isExpired, false);
    assert.ok(freshTimers.expiresIn >= 298 && freshTimers.expiresIn <= 300);
    clearOtpTimers(phone);
  });

  await t.test('PaymentStep clears stale expired OTP state, avoids auto-opening expired OTP phase, and auto-clears after 1 hour', () => {
    const paymentSrc = fs.readFileSync(
      path.join(FRONTEND_SRC, 'customer/pages/PaymentStep/index.jsx'),
      'utf8'
    );
    assert.match(paymentSrc, /clearExpiredOtpTimers/);
    assert.match(paymentSrc, /cleanupExpiredOtpStorage/);
    assert.match(paymentSrc, /OTP_EXPIRED_MESSAGE_TTL_MS/);
    assert.match(paymentSrc, /clearExpiredOtpMessage/);
    assert.match(paymentSrc, /remainingSecondsUntil/);
    assert.match(paymentSrc, /visibilitychange/);
    assert.match(paymentSrc, /otpDeadlineRef/);
    assert.match(paymentSrc, /expiredMessageDeadlineRef/);
    assert.match(paymentSrc, /otpSeqRef/);
    assert.match(paymentSrc, /if \(isLoading \|\| isLockedOut \|\| isOtpExpired\) return;/);
    assert.match(paymentSrc, /login\.otpExpiredTag/);
    assert.match(paymentSrc, /btn-resend-payment-otp/);
    // Must not auto-open expired OTP phase from stale localStorage timers
    assert.doesNotMatch(
      paymentSrc,
      /else if \(timers\.isExpired\)\s*\{[^}]*?(setIsOtpExpired\(true\)|setPhase\('otp'\))[^}]*?\}/
    );
  });

  await t.test('SignUpPage clears stale expired OTP state, removes stuck resend cooldown, and auto-clears expired state after 1 hour', () => {
    const signUpSrc = fs.readFileSync(
      path.join(FRONTEND_SRC, 'customer/pages/SignUpPage.jsx'),
      'utf8'
    );
    assert.match(signUpSrc, /clearExpiredOtpTimers/);
    assert.match(signUpSrc, /cleanupExpiredOtpStorage/);
    assert.match(signUpSrc, /OTP_EXPIRED_MESSAGE_TTL_MS/);
    assert.match(signUpSrc, /clearExpiredOtpMessage/);
    assert.match(signUpSrc, /remainingSecondsUntil/);
    assert.match(signUpSrc, /visibilitychange/);
    assert.match(signUpSrc, /otpDeadlineRef/);
    assert.match(signUpSrc, /expiredMessageDeadlineRef/);
    assert.match(signUpSrc, /otpSeqRef/);
    assert.match(signUpSrc, /Your OTP has expired\. Please request a new OTP\./);
    assert.match(signUpSrc, />OTP expired</);
    assert.match(signUpSrc, /btn-resend-signup-otp/);
    // Must not set isOtpExpired(true) from stale localStorage timers or reintroduce stuck resendIn cooldown
    assert.doesNotMatch(signUpSrc, /else if \(timers\.isExpired\)\s*\{[^}]*?setIsOtpExpired\(true\)[^}]*?\}/);
    assert.doesNotMatch(signUpSrc, /const RESEND_SECONDS\s*=/);
    assert.doesNotMatch(signUpSrc, /if \(resendIn > 0/);
  });
});
