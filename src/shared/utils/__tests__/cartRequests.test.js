// What the cart sends to the server. The backend creates an empty cart when asked to
// remove from, or clear, a cart that does not exist, so those requests must only be
// sent when the device really held cart items.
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
globalThis.window = { location: { pathname: '/cart', href: '' }, dispatchEvent: () => true };
console.warn = () => {};

const server = { down: false, requests: [], cart: [] };
axios.defaults.adapter = async (config) => {
  const path = config.url.replace(/^.*\/api/, '');
  server.requests.push(`${config.method.toUpperCase()} ${path}`);
  const reply = (status, data) => {
    const response = { status, data, headers: {}, config, statusText: '' };
    if (status < 400) return response;
    throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, response);
  };
  if (server.down) throw new AxiosError('Network Error', 'ERR_NETWORK', config);
  if (config.method === 'get' && path === '/cart') return reply(200, { data: { items: server.cart } });
  return reply(200, { success: true, data: { items: server.cart } });
};

const { addToCart, removeFromCart, getCart, getLocalCart } = await import('../../../customer/services/productService.js');
const { clearSessionCart, hasLocalCartItems } = await import('../api.js');
const { logoutVerifiedSession } = await import('../authSession.js');

const product = { _id: 'p1', name: 'Fibre 100', monthlyPrice: 4490, price: 4490 };
const otherProduct = { _id: 'p2', name: 'PEO TV', monthlyPrice: 1500, price: 1500 };

function reset() {
  Object.assign(server, { down: false, requests: [], cart: [] });
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('slt_session_id', 'sess-1'); // every browser gets one, used or not
}
const sent = (prefix) => server.requests.filter((r) => r.startsWith(prefix));

test('opening an empty cart only reads: nothing is created or deleted', async () => {
  reset();
  const res = await getCart();
  assert.deepEqual(res.data.items, []);
  assert.equal(res.offline, false);
  assert.deepEqual(server.requests, ['GET /cart']);
});

test('adding the first product sends one request, then several products one each', async () => {
  reset();
  assert.equal((await addToCart(product, 1)).synced, true);
  assert.deepEqual(server.requests, ['POST /cart']);
  await addToCart(otherProduct, 1);
  assert.equal(sent('POST').length, 2);
  assert.deepEqual(getLocalCart().map((i) => i.productId), ['p1', 'p2']);
});

test('a decrease stays on the device and sends nothing the server would reject', async () => {
  reset();
  await addToCart(product, 2);
  server.requests.length = 0;
  await addToCart(getLocalCart()[0], -1);
  assert.deepEqual(server.requests, []);
  assert.equal(getLocalCart()[0].quantity, 1);
});

test('removing an item that is not in the cart sends nothing', async () => {
  reset();
  const result = await removeFromCart('p1');
  assert.deepEqual(server.requests, []);
  assert.equal(result.synced, true);
});

test('removing every product sends one delete each, and the cart is then empty', async () => {
  reset();
  await addToCart(product, 1);
  await addToCart(otherProduct, 1);
  server.requests.length = 0;
  await removeFromCart('p1');
  await removeFromCart('p2');
  assert.deepEqual(server.requests, ['DELETE /cart/p1', 'DELETE /cart/p2']);
  assert.deepEqual(getLocalCart(), []);
  assert.equal(hasLocalCartItems(), false);
});

test('refreshing: the server copy is restored into the device cart', async () => {
  reset();
  server.cart = [{ productId: 'p1', productName: 'Fibre 100', price: 4490, quantity: 3 }];
  const res = await getCart();
  assert.equal(res.data.items[0].quantity, 3);
  assert.equal(getLocalCart()[0].quantity, 3);
  assert.deepEqual(server.requests, ['GET /cart']);
});

test('the page is told when the server could not be reached, and the saved cart is kept', async () => {
  reset();
  await addToCart(product, 1);
  server.down = true;
  const res = await getCart();
  assert.equal(res.offline, true);
  assert.equal(res.data.items.length, 1);
  assert.equal((await addToCart(otherProduct, 1)).synced, false);
  assert.equal((await removeFromCart('p1')).synced, false);
  assert.deepEqual(getLocalCart().map((i) => i.productId), ['p2']);
});

test('finishing an application or signing out never creates a cart that was never used', async () => {
  reset();
  await clearSessionCart();
  logoutVerifiedSession();
  assert.deepEqual(server.requests, []);
  assert.equal(localStorage.getItem('slt_session_id'), null, 'local clean-up still happens');
});

test('clearing a cart that was used is still sent once, and empties the device', async () => {
  reset();
  await addToCart(product, 1);
  server.requests.length = 0;
  await clearSessionCart();
  assert.deepEqual(server.requests, ['DELETE /cart/clear']);
  assert.deepEqual(getLocalCart(), []);
});
