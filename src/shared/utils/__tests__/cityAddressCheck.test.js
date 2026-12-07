import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkAddressInCity,
  getPinCityStatus,
  getAddressPinStatus,
  makeAddressCheckKey,
  cityRadiusKm,
  distanceKm,
} from '../cityAddressCheck.js';

// A few entries in the same shape as SRI_LANKA_CITY_POSTAL_DATA.
const COLOMBO_03 = { label: 'Colombo 03 (Kollupitiya)', city: 'Colombo 03', district: 'Colombo', postalCode: '00300', lat: 6.9056, lng: 79.8519 };
const COLOMBO_04 = { label: 'Colombo 04 (Bambalapitiya)', city: 'Colombo 04', district: 'Colombo', postalCode: '00400', lat: 6.8905, lng: 79.8561 };
const NUGEGODA = { label: 'Nugegoda', city: 'Nugegoda', district: 'Colombo', postalCode: '10250', lat: 6.8649, lng: 79.8997 };
const KANDY = { label: 'Kandy', city: 'Kandy', district: 'Kandy', postalCode: '20000', lat: 7.2906, lng: 80.6337 };
const CITIES = [COLOMBO_03, COLOMBO_04, NUGEGODA, KANDY];

// No browser here, so Google Maps cannot load and the OpenStreetMap lookup
// (fetch) is used. Each test sets what that lookup answers.
let lastUrl = '';
function answerWith(results, ok = true) {
  globalThis.fetch = async (url) => {
    lastUrl = String(url);
    return { ok, json: async () => results };
  };
}
const osm = (lat, lon, address, category = 'highway') => [{ lat: String(lat), lon: String(lon), category, address }];

test('checkAddressInCity', async (t) => {
  await t.test('matches when the map names the selected city', async () => {
    answerWith(osm(6.906, 79.852, { road: 'Galle Road', suburb: 'Kollupitiya' }));
    const res = await checkAddressInCity({ addressLine1: '12 Galle Road', selectedCity: COLOMBO_03, cities: CITIES });
    assert.equal(res.status, 'match');
  });

  await t.test('reports the other city when the map names a different listed city', async () => {
    answerWith(osm(6.865, 79.9, { road: 'High Level Road', town: 'Nugegoda' }));
    const res = await checkAddressInCity({ addressLine1: '5 High Level Road', selectedCity: KANDY, cities: CITIES });
    assert.equal(res.status, 'mismatch');
    assert.equal(res.foundCity, 'Nugegoda');
  });

  await t.test('a neighbouring Colombo area is a mismatch even though it is close', async () => {
    answerWith(osm(6.89, 79.856, { road: 'Galle Road', suburb: 'Bambalapitiya' }));
    const res = await checkAddressInCity({ addressLine1: '200 Galle Road', selectedCity: COLOMBO_03, cities: CITIES });
    assert.equal(res.status, 'mismatch');
    assert.equal(res.foundCity, 'Colombo 04');
  });

  await t.test('matches by postcode', async () => {
    answerWith(osm(6.9, 79.85, { road: 'Some Lane', postcode: '300' }));
    const res = await checkAddressInCity({ addressLine1: '3 Some Lane', selectedCity: COLOMBO_03, cities: CITIES });
    assert.equal(res.status, 'match');
  });

  await t.test('with no place name, decides by distance from the city centre', async () => {
    answerWith(osm(7.295, 80.636, { road: 'Temple Street' }));
    const near = await checkAddressInCity({ addressLine1: '1 Temple Street', selectedCity: KANDY, cities: CITIES });
    assert.equal(near.status, 'match');

    answerWith(osm(8.5, 81.0, { road: 'Temple Street' }));
    const far = await checkAddressInCity({ addressLine1: '2 Temple Street', selectedCity: KANDY, cities: CITIES });
    assert.equal(far.status, 'mismatch');
  });

  await t.test('is unverified when only a town (no street) is found', async () => {
    answerWith(osm(7.29, 80.63, { city: 'Kandy' }, 'place'));
    const res = await checkAddressInCity({ addressLine1: 'Unknown lane 9', selectedCity: KANDY, cities: CITIES });
    assert.equal(res.status, 'unverified');
  });

  await t.test('is unverified when nothing is found', async () => {
    answerWith([]);
    const res = await checkAddressInCity({ addressLine1: 'Nowhere 1', selectedCity: KANDY, cities: CITIES });
    assert.equal(res.status, 'unverified');
  });

  await t.test('is unverified, not an error, when the lookup fails, and retries next time', async () => {
    globalThis.fetch = async () => {
      throw new Error('offline');
    };
    const failed = await checkAddressInCity({ addressLine1: '7 Retry Road', selectedCity: KANDY, cities: CITIES });
    assert.equal(failed.status, 'unverified');

    answerWith(osm(7.29, 80.634, { road: 'Retry Road', city: 'Kandy' }));
    const retried = await checkAddressInCity({ addressLine1: '7 Retry Road', selectedCity: KANDY, cities: CITIES });
    assert.equal(retried.status, 'match');
  });

  await t.test('does not put the selected city in the search text', async () => {
    answerWith([]);
    await checkAddressInCity({ addressLine1: '8 Hill Street', selectedCity: KANDY, cities: CITIES });
    const q = new URL(lastUrl).searchParams.get('q');
    assert.equal(q, '8 Hill Street, Sri Lanka');
  });

  await t.test('is unverified with no address or no city', async () => {
    assert.equal((await checkAddressInCity({ addressLine1: '', selectedCity: KANDY })).status, 'unverified');
    assert.equal((await checkAddressInCity({ addressLine1: '1 Road', selectedCity: null })).status, 'unverified');
  });
});

test('getPinCityStatus', async (t) => {
  await t.test('inside the selected city', () => {
    assert.equal(getPinCityStatus({ lat: 7.291, lng: 80.634 }, KANDY, CITIES).status, 'inside');
  });

  await t.test('outside, suggesting the city the pin is in', () => {
    const res = getPinCityStatus({ lat: 6.865, lng: 79.9 }, KANDY, CITIES);
    assert.equal(res.status, 'outside');
    assert.equal(res.suggestedCity, 'Nugegoda');
  });

  await t.test('outside every listed city gives no suggestion', () => {
    const res = getPinCityStatus({ lat: 8.5, lng: 81.0 }, KANDY, CITIES);
    assert.equal(res.status, 'outside');
    assert.equal(res.suggestedCity, null);
  });

  await t.test('no pin or no city', () => {
    assert.equal(getPinCityStatus(null, KANDY, CITIES).status, 'none');
    assert.equal(getPinCityStatus({ lat: 7.29, lng: 80.63 }, null, CITIES).status, 'none');
  });
});

test('getAddressPinStatus', async (t) => {
  await t.test('near when the pin is on the found address', () => {
    assert.equal(getAddressPinStatus({ lat: 7.2906, lng: 80.6337 }, { lat: 7.295, lng: 80.636 }).status, 'near');
  });

  await t.test('far when the pin is several km from the found address, with the distance', () => {
    const res = getAddressPinStatus({ lat: 7.2906, lng: 80.6337 }, { lat: 7.34, lng: 80.66 });
    assert.equal(res.status, 'far');
    assert.ok(res.distanceKm > 5 && res.distanceKm < 7, `got ${res.distanceKm}`);
  });

  await t.test('none when either point is missing', () => {
    assert.equal(getAddressPinStatus(null, { lat: 7.29, lng: 80.63 }).status, 'none');
    assert.equal(getAddressPinStatus({ lat: 7.29, lng: 80.63 }, undefined).status, 'none');
  });
});

test('helpers', async (t) => {
  await t.test('makeAddressCheckKey ignores case and surrounding spaces', () => {
    assert.equal(makeAddressCheckKey(' 12 Main St ', '', 'Kandy'), makeAddressCheckKey('12 main st', null, 'Kandy'));
    assert.notEqual(makeAddressCheckKey('12 Main St', '', 'Kandy'), makeAddressCheckKey('12 Main St', '', 'Galle'));
  });

  await t.test('cityRadiusKm by kind of area', () => {
    assert.equal(cityRadiusKm(COLOMBO_03), 2.5);
    assert.equal(cityRadiusKm(NUGEGODA), 4);
    assert.equal(cityRadiusKm(KANDY), 8);
    assert.equal(cityRadiusKm({ city: 'Vavuniya (Outskirts)', district: 'Vavuniya' }), 15);
  });

  await t.test('distanceKm, Colombo 03 to Kandy is about 95 km', () => {
    const d = distanceKm(COLOMBO_03, KANDY);
    assert.ok(d > 90 && d < 100, `got ${d}`);
  });
});
