import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import api from '../api.js';
import {
  DRAFT_TOKEN_KEY,
  getCustomerProfileByNic,
  syncCustomerOcr,
  saveDraftPhoto,
} from '../../../customer/services/draftService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_SRC = path.resolve(__dirname, '../../..');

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

test('Frontend NIC Verification & Upload Guard', async (t) => {
  const originalLocalStorage = globalThis.localStorage;
  const originalSessionStorage = globalThis.sessionStorage;
  const originalWindow = globalThis.window;
  const originalGet = api.get;
  const originalPost = api.post;
  const originalPut = api.put;

  globalThis.localStorage = new MockStorage();
  globalThis.sessionStorage = new MockStorage();
  globalThis.window = { dispatchEvent: () => {} };

  t.after(() => {
    globalThis.localStorage = originalLocalStorage;
    globalThis.sessionStorage = originalSessionStorage;
    globalThis.window = originalWindow;
    api.get = originalGet;
    api.post = originalPost;
    api.put = originalPut;
  });

  await t.test('getCustomerProfileByNic attaches x-draft-token header when draftToken is stored', async () => {
    localStorage.setItem(DRAFT_TOKEN_KEY, 'draft-jwt-123');
    let capturedArgs = null;
    api.get = async (url, config) => {
      capturedArgs = { url, config };
      return { data: { success: true } };
    };

    await getCustomerProfileByNic('199012345678');

    assert.equal(capturedArgs.url, '/customers/profile');
    assert.deepEqual(capturedArgs.config.params, { nic: '199012345678' });
    assert.equal(capturedArgs.config.headers['x-draft-token'], 'draft-jwt-123');
  });

  await t.test('syncCustomerOcr attaches x-draft-token header when draftToken is stored', async () => {
    localStorage.setItem(DRAFT_TOKEN_KEY, 'draft-jwt-456');
    let capturedArgs = null;
    api.post = async (url, body, config) => {
      capturedArgs = { url, body, config };
      return { data: { success: true } };
    };

    await syncCustomerOcr({ phone: '0771234567', nic: '199012345678' });

    assert.equal(capturedArgs.url, '/customers/sync-ocr');
    assert.equal(capturedArgs.config.headers['x-draft-token'], 'draft-jwt-456');
  });

  await t.test('saveDraftPhoto rejects cleanly when backend returns 403 NIC verification required', async () => {
    localStorage.setItem(DRAFT_TOKEN_KEY, 'draft-jwt-789');
    api.put = async () => {
      const err = new Error('Please verify your NIC before uploading documents.');
      err.response = {
        status: 403,
        data: {
          code: 'NIC_VERIFICATION_REQUIRED',
          message: 'Please verify your NIC before uploading documents.',
        },
      };
      throw err;
    };

    await assert.rejects(
      () => saveDraftPhoto('nicFront', 'data:image/jpeg;base64,abc'),
      (err) => err.response?.status === 403 && err.response?.data?.code === 'NIC_VERIFICATION_REQUIRED'
    );
    // 403 must NOT clear the valid draftToken
    assert.equal(localStorage.getItem(DRAFT_TOKEN_KEY), 'draft-jwt-789');
  });

  await t.test('IdentityCaptureField blocks camera, file input, buttons, and drag-and-drop when disabled', () => {
    const captureFieldSrc = fs.readFileSync(
      path.join(FRONTEND_SRC, 'customer/components/form/IdentityCaptureField.jsx'),
      'utf8'
    );
    assert.match(captureFieldSrc, /disabled = false/);
    assert.match(captureFieldSrc, /disabledMessage = 'Please verify your NIC before uploading documents\.'/);
    assert.match(captureFieldSrc, /if \(disabled\) return;/);
    assert.match(captureFieldSrc, /onDragOver=\{preventDisabledDrop\}/);
    assert.match(captureFieldSrc, /onDrop=\{preventDisabledDrop\}/);
    assert.match(captureFieldSrc, /disabled=\{disabled\}/);
  });

  await t.test('IdentityStep enforces NIC verification across all document fields and displays required message', () => {
    const identityStepSrc = fs.readFileSync(
      path.join(FRONTEND_SRC, 'customer/pages/NewConnectionWizard/IdentityStep.jsx'),
      'utf8'
    );
    assert.match(identityStepSrc, /Please verify your NIC before uploading documents\./);
    const disabledCount = (identityStepSrc.match(/disabled=\{!nicVerified\}/g) || []).length;
    assert.equal(disabledCount, 3, 'All 3 KYC IdentityCaptureField instances must pass disabled={!nicVerified}');
    assert.match(identityStepSrc, /if \(v && !nicVerified\)/);
    assert.match(identityStepSrc, /getCustomerProfileByNic\(clean\)/);
  });
});
