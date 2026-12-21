// Admin access-token refresh behaviour of the shared API client. A fake axios
// adapter stands in for the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import axios, { AxiosError } from 'axios';

const memoryStorage = () => {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
};
globalThis.localStorage = memoryStorage();
globalThis.sessionStorage = memoryStorage();
globalThis.window = { location: { pathname: '/admin/users', href: '' }, dispatchEvent: () => true };
console.error = () => {};

const server = { valid: 'new', refreshStatus: 200, refreshCalls: 0, calls: [], onRefresh: null };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

axios.defaults.adapter = async (config) => {
  const path = config.url.replace(/^.*\/api/, '');
  const sent = config.headers.Authorization;
  server.calls.push(path);
  const reply = (status, data) => {
    const response = { status, data, headers: {}, config, statusText: '' };
    if (status < 400) return response;
    throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, response);
  };
  if (path === '/auth/refresh') {
    server.refreshCalls += 1;
    await sleep(10);
    server.onRefresh?.();
    return reply(server.refreshStatus, { accessToken: server.valid });
  }
  if (path === '/auth/login') return reply(401, { message: 'Invalid email or password' });
  await sleep(path === '/admin/slow' && sent !== `Bearer ${server.valid}` ? 40 : 1);
  return reply(sent === `Bearer ${server.valid}` ? 200 : 401, { path });
};

const { default: api, setAdminAccessToken, setAdminLogoutHandler } = await import('../api.js');

let logouts = 0;
setAdminLogoutHandler(() => { logouts += 1; });

function reset() {
  Object.assign(server, { valid: 'new', refreshStatus: 200, refreshCalls: 0, calls: [], onRefresh: null });
  sessionStorage.clear();
  localStorage.clear();
  sessionStorage.setItem('refreshToken', 'refresh-1');
  setAdminAccessToken('expired');
  window.location.href = '';
  logouts = 0;
}

test('an expired access token is refreshed once and the request is retried', async () => {
  reset();
  const res = await api.get('/admin/users');
  assert.equal(res.status, 200);
  assert.equal(server.refreshCalls, 1);
});

test('simultaneous 401s share one refresh and all succeed', async () => {
  reset();
  const results = await Promise.all(['a', 'b', 'c', 'd', 'e'].map((n) => api.get(`/admin/${n}`)));
  assert.deepEqual(results.map((r) => r.status), [200, 200, 200, 200, 200]);
  assert.equal(server.refreshCalls, 1);
});

test('a 401 that arrives after the refresh finished reuses the new token', async () => {
  reset();
  await Promise.all([api.get('/admin/users'), api.get('/admin/slow')]);
  assert.equal(server.refreshCalls, 1);
});

test('a rejected refresh token ends the session without looping', async () => {
  reset();
  server.refreshStatus = 401;
  const results = await Promise.allSettled([api.get('/admin/a'), api.get('/admin/b'), api.get('/admin/c')]);
  assert.ok(results.every((r) => r.status === 'rejected'));
  assert.equal(server.refreshCalls, 1);
  assert.equal(sessionStorage.getItem('refreshToken'), null);
  assert.ok(logouts > 0);
  assert.match(window.location.href, /\/admin\/login$/);
});

test('a request still rejected after refreshing is not retried again', async () => {
  reset();
  // The server stops accepting the token it has just issued.
  server.onRefresh = () => queueMicrotask(() => { server.valid = 'something-else'; });
  await assert.rejects(api.get('/admin/users'));
  assert.equal(server.refreshCalls, 1);
  assert.equal(server.calls.filter((p) => p === '/admin/users').length, 2);
});

test('a wrong password at sign-in is sent once and never triggers a refresh', async () => {
  reset();
  await assert.rejects(api.post('/auth/login', { email: 'a@slt.com.lk', password: 'x' }));
  assert.equal(server.refreshCalls, 0);
  assert.equal(server.calls.filter((p) => p === '/auth/login').length, 1);
});

test('signing out while a refresh is in flight does not restore the session', async () => {
  reset();
  server.onRefresh = () => {
    sessionStorage.removeItem('refreshToken');
    setAdminAccessToken(null);
  };
  await assert.rejects(api.get('/admin/users'));
  assert.equal(api.defaults.headers.common.Authorization, undefined);
});

test('a new session does not wait on the previous session\'s refresh', async () => {
  reset();
  const { refreshAdminAccessToken } = await import('../api.js');
  const old = refreshAdminAccessToken();
  sessionStorage.setItem('refreshToken', 'refresh-2');
  const fresh = refreshAdminAccessToken();
  await assert.rejects(old, /Session changed/);
  assert.equal(await fresh, 'new');
  assert.equal(server.refreshCalls, 2);
});
