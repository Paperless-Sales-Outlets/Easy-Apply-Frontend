import api from './api.js';

export const OTP_STORAGE_PREFIX = 'easyapply:otp_state_';
export const OTP_EXPIRED_MESSAGE_TTL_MS = 60 * 60 * 1000; // Exactly 1 hour after OTP expiration

/**
 * Formats a number of seconds into MM:SS string (e.g. 300 -> '05:00', 59 -> '00:59', 899 -> '14:59')
 */
export function formatTimer(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Normalizes an OTP target: lowercase trimmed string for email, 9 digits for phone
 */
export function normalizeOtpTarget(target) {
  const str = String(target || '').trim();
  if (str.includes('@')) {
    return str.toLowerCase();
  }
  return str.replace(/\D/g, '').slice(-9);
}

const getStorage = () => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage;
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch { /* storage unavailable */ }
  return null;
};

const listOtpStorageKeys = (storage) => {
  if (!storage) return [];
  try {
    if (typeof storage.length === 'number' && typeof storage.key === 'function') {
      const keys = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key && key.startsWith(OTP_STORAGE_PREFIX)) keys.push(key);
      }
      return keys;
    }
    if (storage.store instanceof Map) {
      return Array.from(storage.store.keys()).filter((k) => String(k).startsWith(OTP_STORAGE_PREFIX));
    }
    return Object.keys(storage).filter((k) => k.startsWith(OTP_STORAGE_PREFIX));
  } catch {
    return [];
  }
};

const getExpiredMessageClearAtMs = (data, expiresAtMs) => {
  if (!expiresAtMs || !Number.isFinite(expiresAtMs)) return 0;
  if (data?.expiredMessageExpiresAt) {
    const parsed = new Date(data.expiredMessageExpiresAt).getTime();
    if (Number.isFinite(parsed) && parsed >= expiresAtMs) return parsed;
  }
  return expiresAtMs + OTP_EXPIRED_MESSAGE_TTL_MS;
};

/**
 * Removes any persisted OTP states whose 1-hour post-expiration retention window
 * (and any lockout period) has already elapsed.
 */
export function cleanupExpiredOtpStorage(now = Date.now()) {
  try {
    const storage = getStorage();
    if (!storage) return;

    const keys = listOtpStorageKeys(storage);
    for (const key of keys) {
      try {
        const raw = storage.getItem(key);
        if (!raw) continue;
        const data = JSON.parse(raw);

        const expiresAtMs = data?.expiresAt ? new Date(data.expiresAt).getTime() : 0;
        const clearAtMs = getExpiredMessageClearAtMs(data, expiresAtMs);
        const lockedUntilMs = data?.lockedUntil ? new Date(data.lockedUntil).getTime() : 0;

        const otpRetentionElapsed = expiresAtMs > 0 && now >= clearAtMs;
        const lockoutActive = lockedUntilMs > now;

        if (lockoutActive) {
          if (otpRetentionElapsed) {
            storage.setItem(key, JSON.stringify({ lockedUntil: data.lockedUntil, updatedAt: now }));
          }
        } else if (otpRetentionElapsed || (!expiresAtMs && lockedUntilMs <= now)) {
          storage.removeItem(key);
        }
      } catch {
        storage.removeItem(key);
      }
    }
  } catch { /* storage unavailable */ }
}

/**
 * Saves OTP timer timestamps from backend response to localStorage for cross-refresh/tab persistence
 */
export function saveOtpTimers(target, { expiresAt, resendAvailableAt, lockedUntil } = {}) {
  const cleanTarget = normalizeOtpTarget(target);
  if (!cleanTarget) return;

  try {
    const storage = getStorage();
    if (!storage) return;

    const existingRaw = storage.getItem(`${OTP_STORAGE_PREFIX}${cleanTarget}`);
    const existing = existingRaw ? JSON.parse(existingRaw) : {};

    let expiryFields = {};
    if (expiresAt !== undefined) {
      if (expiresAt) {
        const expMs = new Date(expiresAt).getTime();
        expiryFields = {
          expiresAt,
          expiredMessageExpiresAt: Number.isFinite(expMs)
            ? new Date(expMs + OTP_EXPIRED_MESSAGE_TTL_MS).toISOString()
            : null,
        };
      } else {
        expiryFields = {
          expiresAt: null,
          expiredMessageExpiresAt: null,
        };
      }
    }

    const updated = {
      ...existing,
      ...expiryFields,
      ...(resendAvailableAt !== undefined ? { resendAvailableAt } : {}),
      ...(lockedUntil !== undefined ? { lockedUntil } : {}),
      updatedAt: Date.now(),
    };

    storage.setItem(`${OTP_STORAGE_PREFIX}${cleanTarget}`, JSON.stringify(updated));
  } catch { /* storage unavailable */ }
}

/**
 * Retrieves remaining seconds and timestamps for a phone number or email from localStorage.
 * Expired OTP entries remain observable for 1 hour after `expiresAt` and are automatically
 * purged once `now >= expiresAt + 1 hour`.
 */
export function getOtpTimers(target, now = Date.now()) {
  const cleanTarget = normalizeOtpTarget(target);
  if (!cleanTarget) {
    return {
      expiresIn: 0,
      resendIn: 0,
      lockoutIn: 0,
      isExpired: true,
      isLocked: false,
      canResend: true,
      expiresAt: null,
      resendAvailableAt: null,
      lockedUntil: null,
      expiredMessageClearAt: null,
      expiredMessageClearIn: 0,
    };
  }

  try {
    const storage = getStorage();
    if (!storage) {
      return {
        expiresIn: 0,
        resendIn: 0,
        lockoutIn: 0,
        isExpired: false,
        isLocked: false,
        canResend: true,
        expiresAt: null,
        resendAvailableAt: null,
        lockedUntil: null,
        expiredMessageClearAt: null,
        expiredMessageClearIn: 0,
      };
    }

    const raw = storage.getItem(`${OTP_STORAGE_PREFIX}${cleanTarget}`);
    if (!raw) {
      return {
        expiresIn: 0,
        resendIn: 0,
        lockoutIn: 0,
        isExpired: false,
        isLocked: false,
        canResend: true,
        expiresAt: null,
        resendAvailableAt: null,
        lockedUntil: null,
        expiredMessageClearAt: null,
        expiredMessageClearIn: 0,
      };
    }

    const data = JSON.parse(raw);

    const expiresAtMs = data.expiresAt ? new Date(data.expiresAt).getTime() : 0;
    const clearAtMs = getExpiredMessageClearAtMs(data, expiresAtMs);
    const lockedUntilMs = data.lockedUntil ? new Date(data.lockedUntil).getTime() : 0;

    const lockoutIn = lockedUntilMs > now ? Math.ceil((lockedUntilMs - now) / 1000) : 0;
    const isLocked = lockoutIn > 0;

    const isRetentionElapsed = expiresAtMs > 0 && now >= clearAtMs;
    if (isRetentionElapsed || (!isLocked && lockedUntilMs > 0 && !expiresAtMs)) {
      clearExpiredOtpTimers(cleanTarget, now);
    }

    const activeExpiresAtMs = isRetentionElapsed ? 0 : expiresAtMs;
    const activeClearAtMs = isRetentionElapsed ? 0 : clearAtMs;

    const expiresIn = activeExpiresAtMs > now ? Math.ceil((activeExpiresAtMs - now) / 1000) : 0;
    const isExpired = !isLocked && activeExpiresAtMs > 0 && now >= activeExpiresAtMs && now < activeClearAtMs;
    const expiredMessageClearIn = isExpired ? Math.ceil((activeClearAtMs - now) / 1000) : 0;

    // Resend rules:
    // - While OTP is valid (expiresIn > 0): Resend is blocked.
    // - Immediately after expiration (now >= expiresAtMs): Resend is enabled immediately (no 60s cooldown).
    // - Target must not be locked out.
    const canResend = !isLocked && (isExpired || activeExpiresAtMs === 0);

    return {
      expiresIn,
      resendIn: 0, // Obsolete 60s cooldown eliminated completely
      canResend,
      lockoutIn,
      isExpired,
      isLocked,
      expiresAt: activeExpiresAtMs > 0 ? (data.expiresAt || null) : null,
      resendAvailableAt: activeExpiresAtMs > 0 ? (data.expiresAt || null) : null,
      lockedUntil: isLocked ? (data.lockedUntil || null) : null,
      expiredMessageClearAt: activeClearAtMs > 0 ? activeClearAtMs : null,
      expiredMessageClearIn,
    };
  } catch {
    return {
      expiresIn: 0,
      resendIn: 0,
      canResend: true,
      lockoutIn: 0,
      isExpired: false,
      isLocked: false,
      expiresAt: null,
      resendAvailableAt: null,
      lockedUntil: null,
      expiredMessageClearAt: null,
      expiredMessageClearIn: 0,
    };
  }
}

/**
 * Clears stored OTP timestamps upon successful verification
 */
export function clearOtpTimers(target) {
  const cleanTarget = normalizeOtpTarget(target);
  if (!cleanTarget) return;
  try {
    const storage = getStorage();
    if (storage) storage.removeItem(`${OTP_STORAGE_PREFIX}${cleanTarget}`);
  } catch { /* storage unavailable */ }
}

/**
 * Clears stale OTP expiration timestamps while preserving any still-active lockout.
 */
export function clearExpiredOtpTimers(target, now = Date.now()) {
  const cleanTarget = normalizeOtpTarget(target);
  if (!cleanTarget) return;
  try {
    const storage = getStorage();
    if (!storage) return;

    const key = `${OTP_STORAGE_PREFIX}${cleanTarget}`;
    const raw = storage.getItem(key);
    if (!raw) return;

    const data = JSON.parse(raw);
    const lockedUntilMs = data?.lockedUntil ? new Date(data.lockedUntil).getTime() : 0;

    if (lockedUntilMs > now) {
      storage.setItem(key, JSON.stringify({ lockedUntil: data.lockedUntil, updatedAt: now }));
    } else {
      storage.removeItem(key);
    }
  } catch { /* storage unavailable */ }
}

// Sweep >1 hour expired OTP caches immediately when browser loads this module
cleanupExpiredOtpStorage();

/**
 * Returns remaining whole seconds (rounded up) until a deadline timestamp in ms.
 */
export function remainingSecondsUntil(deadlineMs, now = Date.now()) {
  if (!deadlineMs || !Number.isFinite(deadlineMs) || deadlineMs <= now) return 0;
  return Math.ceil((deadlineMs - now) / 1000);
}

/**
 * Calls backend to fetch authoritative OTP and lockout status (phone or email)
 */
export async function syncOtpStatus(target) {
  const cleanTarget = normalizeOtpTarget(target);
  if (!cleanTarget) return null;

  try {
    const isMail = cleanTarget.includes('@');
    const endpoint = isMail
      ? `/otp/status-email?email=${encodeURIComponent(cleanTarget)}`
      : `/otp/status?phone=${encodeURIComponent(cleanTarget)}`;
    const res = await api.get(endpoint);
    const data = res.data;
    if (data && data.success) {
      saveOtpTimers(cleanTarget, {
        expiresAt: data.expiresAt,
        resendAvailableAt: data.resendAvailableAt,
        lockedUntil: data.lockedUntil,
      });
      return data;
    }
  } catch { /* storage unavailable */ }
  return null;
}
