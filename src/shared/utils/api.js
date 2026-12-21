import axios from 'axios';
import { isSessionExpired, expireSessionDueToInactivity, getVerifiedPhone } from './authSession.js';

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || 'http://localhost:5050/api';

// Create an instance of Axios
const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ── In-Memory Admin Access Token Accessor ─────────────────────────────────────
let adminAccessToken = null;
let onForceLogout = null;

/** Sets (or clears) the admin bearer token sent on every API request. */
export const setAdminAccessToken = (token) => {
  adminAccessToken = token;
  if (token) {
    api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common['Authorization'];
  }
};

// One refresh at a time: everything that needs a new token while a refresh is
// running waits for that same call.
let refreshInFlight = null;
let refreshInFlightFor = null;

/** Exchanges the stored refresh token for a new access token and starts using it. */
export const refreshAdminAccessToken = () => {
  const refreshToken = sessionStorage.getItem('refreshToken');
  if (!refreshToken) return Promise.reject(new Error('No refresh token'));
  // Shared only within one session; a newer sign-in refreshes for itself.
  if (refreshInFlight && refreshInFlightFor === refreshToken) return refreshInFlight;

  // Plain axios, so a rejected refresh is never intercepted and refreshed again.
  refreshInFlightFor = refreshToken;
  const call = axios
    .post(`${API_BASE_URL}/auth/refresh`, { refreshToken })
    .then((res) => {
      const token = res.data?.accessToken;
      if (!token) throw new Error('No access token returned from refresh endpoint.');
      // Signed out (or in again) while we were waiting: this token is not wanted.
      if (sessionStorage.getItem('refreshToken') !== refreshToken) {
        throw new Error('Session changed during refresh.');
      }
      setAdminAccessToken(token);
      return token;
    })
    .finally(() => {
      if (refreshInFlight === call) refreshInFlight = null;
    });

  refreshInFlight = call;
  return call;
};

// A 401 from these is the answer itself, not an expired access token.
const SESSION_ENDPOINTS = /\/auth\/(login|refresh|logout)$/;

/** Registers the callback invoked when the API rejects the admin session. */
export const setAdminLogoutHandler = (handler) => {
  onForceLogout = handler;
};

// ── Session ID ─────────────────────────────────────────────────────────────
// Provides a stable, anonymous cart session without requiring login.
const getSessionId = () => {
  let sid = localStorage.getItem('slt_session_id');
  if (!sid) {
    // Generate a simple UUID-like identifier on first visit
    sid = 'sess-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
    localStorage.setItem('slt_session_id', sid);
  }
  return sid;
};

/**
 * Clear the cart after a successful application submission or payment.
 *
 * There are two cart stores that must both be cleared:
 *   1. localStorage key "easy_apply_cart"  — productService local cart
 *   2. localStorage key "slt_session_id"   — backend session ID for MongoDB cart
 *
 * Both steps are attempted independently so a backend failure does not
 * block the localStorage clean-up.
 */
/** True when this device holds at least one cart item. */
export const hasLocalCartItems = () => {
  try {
    const items = JSON.parse(localStorage.getItem('easy_apply_cart') || '[]');
    return Array.isArray(items) && items.length > 0;
  } catch {
    return false;
  }
};

export const clearSessionCart = async () => {
  // 1. Tell the backend to empty the MongoDB cart for this session. The server creates
  //    an empty cart when asked to clear one that does not exist, so only ask when this
  //    device actually used the cart.
  try {
    if (hasLocalCartItems()) await api.delete('/cart/clear');
  } catch (err) {
    // Non-fatal — the 7-day TTL index will eventually clean up the DB document
    console.warn('Could not clear cart on server:', err?.response?.data?.message || err.message);
  }

  // 2. Wipe the local cart stored in localStorage by productService.js
  try {
    localStorage.removeItem('easy_apply_cart');   // ← the actual key used by productService
    localStorage.removeItem('slt_session_id');    // ← backend session ID (starts a fresh cart session)
    sessionStorage.removeItem('selectedProduct'); // ← product carried into the checkout form
  } catch {
    // ignore storage errors in sandboxed environments
  }

  // 3. Tell all listeners (navbar badge, FloatingCartButton, etc.) the cart is now empty
  try {
    window.dispatchEvent(new Event('easyapply:cart-updated'));
  } catch {}
};

// Request Interceptor: Attach in-memory admin accessToken & session ID
api.interceptors.request.use(
  (config) => {
    // 0. Prevent access to protected APIs using an expired customer session
    if ((getVerifiedPhone() || localStorage.getItem('verifiedEmail')) && isSessionExpired()) {
      expireSessionDueToInactivity();
      return Promise.reject(new Error('Your session has expired due to inactivity. Please log in again.'));
    }

    // 1. Attach in-memory admin accessToken or stored admin token if available
    const token =
      adminAccessToken ||
      sessionStorage.getItem('adminAccessToken') ||
      localStorage.getItem('adminAccessToken') ||
      localStorage.getItem('accessToken');

    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }

    // Always send the session ID for cart operations
    config.headers['x-session-id'] = getSessionId();

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response Interceptor: Handle 401 Unauthorized for admin API requests
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const is401 = error.response && error.response.status === 401;

    // 4. Check if request is an admin request
    const isAdminRequest =
      originalRequest?.url?.includes('/admin') ||
      window.location.pathname.includes('/admin');

    if (is401 && isAdminRequest && !originalRequest._retry && !SESSION_ENDPOINTS.test(originalRequest.url)) {
      originalRequest._retry = true;

      // Sent with a token that has since been replaced: retry with the new one.
      if (adminAccessToken && originalRequest.headers['Authorization'] !== `Bearer ${adminAccessToken}`) {
        return api(originalRequest);
      }

      const storedRefreshToken = sessionStorage.getItem('refreshToken');

      // 3. Try calling token refresh (POST /api/auth/refresh) once before logging out
      if (storedRefreshToken) {
        try {
          await refreshAdminAccessToken();
          // The request interceptor attaches the new token.
          return api(originalRequest);
        } catch (refreshErr) {
          console.error('Admin token auto-refresh failed. Status:', refreshErr?.response?.status || 'no response');

          // A different session was started meanwhile; leave it alone.
          const current = sessionStorage.getItem('refreshToken');
          if (current && current !== storedRefreshToken) return Promise.reject(error);
        }
      }

      // 2. If refresh fails or no refresh token exists -> Clear session and redirect to /admin/login
      setAdminAccessToken(null);
      sessionStorage.removeItem('refreshToken');
      sessionStorage.removeItem('admin_session');

      if (onForceLogout) {
        onForceLogout();
      }

      const base = import.meta.env?.BASE_URL || '/';
      const loginUrl = base.replace(/\/$/, '') + '/admin/login';
      if (window.location.pathname !== loginUrl) {
        window.location.href = loginUrl;
      }
    }

    // 4. Non-admin / customer-facing API calls remain unaffected
    return Promise.reject(error);
  }
);

export default api;
