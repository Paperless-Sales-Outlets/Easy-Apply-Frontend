import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canOpenPage, landingPage } from '../../../admin/utils/pageAccess.js';

const officer = { role: 'Sales Officer', permissions: ['dashboard', 'analytics', 'forms'] };

test('a Sales Officer has no Dashboard or Reports, but keeps Forms and My Dashboard', () => {
  assert.equal(canOpenPage(officer, 'dashboard'), false);
  assert.equal(canOpenPage(officer, 'analytics'), false);
  assert.equal(canOpenPage(officer, 'forms'), true);
  assert.equal(landingPage(officer), 'so-dashboard');
});

test('other staff keep Dashboard and Reports', () => {
  const staff = { role: 'Staff', permissions: ['dashboard', 'analytics'] };
  assert.equal(canOpenPage(staff, 'dashboard'), true);
  assert.equal(canOpenPage(staff, 'analytics'), true);
});
