import test from 'node:test';
import assert from 'node:assert/strict';
import { streetPartOfAddress } from '../addressFormatter.js';

test('streetPartOfAddress', async (t) => {
  await t.test('keeps street and neighbourhood, drops city, postcode and country (Google style)', () => {
    assert.equal(
      streetPartOfAddress('45 Temple Road, Kollupitiya, Colombo 00300, Sri Lanka', ['Colombo 03', 'Colombo']),
      '45 Temple Road, Kollupitiya'
    );
  });

  await t.test('keeps a separate house number, drops district and province (OpenStreetMap style)', () => {
    assert.equal(
      streetPartOfAddress('12, Peradeniya Road, Kandy, Kandy District, Central Province, 20000, Sri Lanka', ['Kandy']),
      '12, Peradeniya Road'
    );
  });

  await t.test('drops plus codes and raw coordinates', () => {
    assert.equal(streetPartOfAddress('7M2J+WX, Galle Road, Galle, Sri Lanka', ['Galle']), 'Galle Road');
    assert.equal(streetPartOfAddress('Lat: 6.90000, Lng: 79.85000', []), '');
  });

  await t.test('nothing street-like left gives an empty string', () => {
    assert.equal(streetPartOfAddress('Kandy, Sri Lanka', ['Kandy']), '');
    assert.equal(streetPartOfAddress('Selected Location, Sri Lanka', []), '');
    assert.equal(streetPartOfAddress('', ['Kandy']), '');
    assert.equal(streetPartOfAddress(null), '');
  });

  await t.test('keeps a road named after the city', () => {
    assert.equal(streetPartOfAddress('Kandy Road, Kadawatha, Sri Lanka', ['Kandy']), 'Kandy Road, Kadawatha');
  });
});
