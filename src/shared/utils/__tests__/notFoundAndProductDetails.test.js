import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = path.resolve(__dirname, '../../../..');

class MockStorage {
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

if (!globalThis.localStorage) globalThis.localStorage = new MockStorage();
if (!globalThis.sessionStorage) globalThis.sessionStorage = new MockStorage();
if (!globalThis.window) {
  globalThis.window = {
    dispatchEvent: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}
if (!globalThis.Event) {
  globalThis.Event = class Event {
    constructor(type) {
      this.type = type;
    }
  };
}

const apiModule = await import('../api.js');
const api = apiModule.default;
const {
  getProductById,
  getProductDetails,
  addToCart,
  removeFromCart,
} = await import('../../../customer/services/productService.js');
const { normalizeProductDetail } = await import('../productHubAdapter.js');

test('Product Service & Hub Detail Adapter', async (t) => {
  const originalGet = api.get;
  const originalPost = api.post;
  const originalDelete = api.delete;

  t.after(() => {
    api.get = originalGet;
    api.post = originalPost;
    api.delete = originalDelete;
    globalThis.localStorage.clear();
  });

  await t.test('getProductDetails validates blank ID without calling API', async () => {
    let called = false;
    api.get = async () => {
      called = true;
      return { data: {} };
    };

    const res = await getProductDetails('   ');
    assert.equal(called, false);
    assert.equal(res.success, false);
    assert.equal(res.source, 'INVALID_ID');
    assert.equal(res.product, null);
  });

  await t.test('getProductDetails calls single encoded backend endpoint and normalizes image fields', async () => {
    const requestedUrls = [];
    api.get = async (url) => {
      requestedUrls.push(url);
      return {
        data: {
          success: true,
          source: 'LIVE_PRODUCT_HUB',
          product: {
            id: 'fibre/100 mbps',
            productName: 'Any Time Fibre 100',
            category: 'Fibre Broadband',
            price: 4490,
            imageUrl: 'https://cdn.example.com/fibre.png',
            fixedFields: [{ name: 'Commitment Period', value: '1 Year' }],
          },
          tables: [{ title: 'Speed Tiers', columns: ['Tier', 'Speed'], rows: [['Download', '100 Mbps']] }],
        },
      };
    };

    const res = await getProductDetails('fibre/100 mbps');
    assert.deepEqual(requestedUrls, ['/products/fibre%2F100%20mbps/details']);
    assert.equal(res.success, true);
    assert.equal(res.product.image, 'https://cdn.example.com/fibre.png');
    assert.equal(res.product.bannerUrl, 'https://cdn.example.com/fibre.png');
    assert.equal(res.tables.length, 1);
  });

  await t.test('getProductDetails distinguishes Hub NOTICE from network/server ERROR', async () => {
    api.get = async () => ({
      data: {
        success: false,
        source: 'NOTICE',
        message: 'Specs currently in design.',
        data: null,
      },
    });
    const noticeRes = await getProductDetails('prod-1');
    assert.equal(noticeRes.success, false);
    assert.equal(noticeRes.source, 'NOTICE');
    assert.equal(noticeRes.error, undefined);

    api.get = async () => {
      const err = new Error('Gateway Timeout');
      err.response = { status: 504, data: { message: 'Upstream Hub timeout' } };
      throw err;
    };
    const errorRes = await getProductDetails('prod-1');
    assert.equal(errorRes.success, false);
    assert.equal(errorRes.error, true);
    assert.equal(errorRes.status, 504);
    assert.equal(errorRes.message, 'Upstream Hub timeout');
  });

  await t.test('getProductDetails treats aborted requests cleanly without surfacing error state', async () => {
    api.get = async () => {
      const err = new Error('canceled');
      err.name = 'CanceledError';
      err.code = 'ERR_CANCELED';
      throw err;
    };
    const res = await getProductDetails('prod-1');
    assert.equal(res.success, false);
    assert.equal(res.aborted, true);
    assert.equal(res.error, undefined);
  });

  await t.test('getProductById encodes IDs safely and handles empty/error states', async () => {
    const urls = [];
    api.get = async (url) => {
      urls.push(url);
      return { data: { success: true, data: { _id: 'a/b', name: 'Sample Plan' } } };
    };
    const emptyRes = await getProductById('');
    assert.equal(emptyRes.success, false);
    assert.equal(emptyRes.notFound, true);

    const okRes = await getProductById('a/b');
    assert.deepEqual(urls, ['/products/a%2Fb']);
    assert.equal(okRes.data.name, 'Sample Plan');
  });

  await t.test('addToCart and removeFromCart resolve cleanly without rawList ReferenceError', async () => {
    api.post = async () => ({
      data: { success: true, data: { items: [{ productId: 'p-1', quantity: 1 }] } },
    });
    api.delete = async () => ({
      data: { success: true, data: { items: [] } },
    });

    const addRes = await addToCart({ _id: 'p-1', name: 'Plan 1', monthlyPrice: 2500 }, 1);
    assert.equal(addRes.success, true);
    assert.equal(addRes.data.items.length, 1);

    const rmRes = await removeFromCart('p-1');
    assert.equal(rmRes.success, true);
    assert.equal(rmRes.data.items.length, 0);
  });

  await t.test('normalizeProductDetail preserves fallback catalog fields without inventing PEO TV/price defaults', () => {
    const normalized = normalizeProductDetail(
      {
        product: {
          id: 'fbb-200',
          productName: 'Fibre Flash 200 Mbps',
          category: 'Fibre Broadband',
          description: 'Symmetric 200 Mbps fibre',
          fixedFields: [{ name: 'Commitment Period', value: '12 Months' }],
        },
        tables: [],
      },
      {
        _id: 'fbb-200',
        name: 'Fibre Flash 200 Mbps',
        category: 'Fibre Broadband',
        monthlyPrice: 6990,
        installationFee: 0,
        speed: '200 Mbps',
        features: ['Unlimited Anytime Data', 'Wi-Fi Router Included'],
        bannerUrl: 'https://cdn.example.com/flash200.png',
      }
    );

    assert.equal(normalized.id, 'fbb-200');
    assert.equal(normalized.monthlyPrice, 6990);
    assert.equal(normalized.installationFee, 0);
    assert.equal(normalized.speed, '200 Mbps');
    assert.equal(normalized.image, 'https://cdn.example.com/flash200.png');
    assert.equal(normalized.terms.commitment, '12 Months');
    assert.equal(normalized.terms.taxRate, null);
    assert.deepEqual(normalized.featureHighlights, [
      'Unlimited Anytime Data',
      'Wi-Fi Router Included',
    ]);
  });
});

test('404 Catch-All Route & PackageDetailModal Structural Checks', () => {
  const appSrc = fs.readFileSync(path.join(FRONTEND_ROOT, 'src/App.jsx'), 'utf8');
  assert.match(appSrc, /const NotFoundPage = lazy\(/);
  assert.match(appSrc, /<Route path="\*" element=\{<PageWrapper><NotFoundPage \/><\/PageWrapper>\} \/>/);

  const notFoundSrc = fs.readFileSync(
    path.join(FRONTEND_ROOT, 'src/customer/pages/NotFoundPage.jsx'),
    'utf8'
  );
  assert.match(notFoundSrc, /404/);
  assert.match(notFoundSrc, /Page Not Found/);
  assert.match(notFoundSrc, /Go to Home/);
  assert.match(notFoundSrc, /navigate\('\/'\)/);

  const modalSrc = fs.readFileSync(
    path.join(FRONTEND_ROOT, 'src/customer/components/PackageDetailModal.jsx'),
    'utf8'
  );
  assert.match(modalSrc, /createPortal/);
  assert.match(modalSrc, /AbortController/);
  assert.match(modalSrc, /setImgFailed\(true\)/);
  assert.match(modalSrc, /setFetchError\(null\)/);
  assert.match(modalSrc, /setNotice\(null\)/);
  assert.match(modalSrc, /setActiveTab\('overview'\)/);
  assert.doesNotMatch(modalSrc, /1125/);
  assert.doesNotMatch(modalSrc, /Peo Silver/);
  assert.doesNotMatch(modalSrc, /peo_qpdary\.jpg/);

  const catalogSrc = fs.readFileSync(
    path.join(FRONTEND_ROOT, 'src/customer/pages/ProductCatalogPage.jsx'),
    'utf8'
  );
  assert.match(catalogSrc, /<PackageDetailModal/);
  assert.match(catalogSrc, /isInCart=\{modalInCart\}/);
  assert.match(catalogSrc, /onRemovePackage=/);
});
