/**
 * Checks that an installation address (typed text or a map pin) lies in the
 * city / region the customer selected.
 *
 * "Inside a city" is judged in two ways:
 *  - by name: the town, area or postcode the map service gives for the address
 *    matches the selected city (or one of its other names);
 *  - by distance: the address is within the city's radius of its centre point.
 *
 * Cities are passed in (the wizard's SRI_LANKA_CITY_POSTAL_DATA list), so this
 * file has no dependency on any page. Nothing here throws: when the address
 * cannot be looked up the result is 'unverified'.
 */
import { loadGoogleMapsScript } from './loadGoogleMaps.js';

// Wait this long after the customer stops typing before looking the address up.
export const ADDRESS_CHECK_DELAY_MS = 1000;

// Other names people and map services use for some areas in the list.
const EXTRA_ALIASES = {
  'Colombo 03': ['Kollupitiya'],
  'Colombo 06': ['Wellawatta'],
  'Colombo 15': ['Mattakkuliya', 'Mutwal'],
  'Sri Jayawardenepura Kotte': ['Kotte', 'Sri Jayawardenapura Kotte', 'Ethul Kotte', 'Pita Kotte'],
  'Nuwara Eliya (Rural)': ['Nuwara Eliya'],
  'Vavuniya (Outskirts)': ['Vavuniya'],
};

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const normPostcode = (s) => {
  const digits = String(s || '').replace(/\D/g, '');
  return digits ? String(Number(digits)) : '';
};

/** How far from its centre point an address may be and still count as in the city. */
export function cityRadiusKm(city) {
  if (!city) return 0;
  if (typeof city.radiusKm === 'number') return city.radiusKm;
  if (/^Colombo \d{2}$/.test(city.city)) return 2.5;
  if (/rural|outskirts/i.test(city.city)) return 15;
  if (city.district === 'Colombo') return 4;
  return 8;
}

/** Every name the city is known by, as written. */
function cityNames(city) {
  const names = [city.city, city.city.replace(/\s*\(.*\)\s*/, '')];
  const inBrackets = /\(([^)]+)\)/.exec(city.label || '');
  if (inBrackets && !/rural|outskirts/i.test(inBrackets[1])) names.push(inBrackets[1]);
  const numbered = /^Colombo 0(\d)$/.exec(city.city);
  if (numbered) names.push(`Colombo ${numbered[1]}`);
  names.push(...(EXTRA_ALIASES[city.city] || []));
  return names;
}

/** Every name the city is known by, normalised for comparison. */
function cityAliases(city) {
  return new Set(cityNames(city).map(norm).filter(Boolean));
}

// A place name followed by one of these is a road named after the place
// ("Galle Road" runs through Colombo), not the place itself.
const ROAD_WORDS = new Set([
  'road', 'rd', 'street', 'st', 'mawatha', 'mawata', 'mw', 'lane', 'ln', 'avenue', 'ave', 'place', 'pl',
  'drive', 'terrace', 'highway', 'hwy', 'bypass', 'junction', 'veediya', 'para', 'handiya',
]);
// Names too common as ordinary words to read as a place in typed text ("Galle Fort").
const TOO_GENERIC_IN_TEXT = new Set(['fort']);

const toWords = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);

/** Whether the typed text names the city as a place (not as part of a road name). */
function textNamesCity(textWords, city) {
  for (const name of cityNames(city)) {
    const nameWords = toWords(name);
    if (!nameWords.length || TOO_GENERIC_IN_TEXT.has(nameWords.join(' '))) continue;
    for (let i = 0; i + nameWords.length <= textWords.length; i++) {
      const same = nameWords.every((w, j) => textWords[i + j] === w);
      if (same && !ROAD_WORDS.has(textWords[i + nameWords.length])) return true;
    }
  }
  return false;
}

/**
 * The listed city other than the selected one that the typed address names,
 * or null. Naming the selected city, or its district, is never flagged.
 */
function otherCityNamedInText(text, selectedCity, cities) {
  const textWords = toWords(text);
  if (textNamesCity(textWords, selectedCity)) return null;
  const district = norm(selectedCity.district);
  return (
    cities.find(
      (c) => c.city !== selectedCity.city && norm(c.city) !== district && textNamesCity(textWords, c)
    ) || null
  );
}

/** Straight-line distance in kilometres between two {lat, lng} points. */
export function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

const hasPoint = (p) => p && typeof p.lat === 'number' && typeof p.lng === 'number';

/** Listed city whose area contains the point, nearest first; null when none. */
export function cityContainingPoint(point, cities) {
  let best = null;
  let bestDistance = Infinity;
  for (const c of cities) {
    if (!hasPoint(c)) continue;
    const d = distanceKm(point, c);
    if (d <= cityRadiusKm(c) && d < bestDistance) {
      best = c;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * Whether a map pin is inside the selected city.
 * Returns { status: 'none' | 'inside' | 'outside', suggestedCity? }.
 */
export function getPinCityStatus(pin, selectedCity, cities = []) {
  if (!hasPoint(pin) || !hasPoint(selectedCity)) return { status: 'none' };
  if (distanceKm(pin, selectedCity) <= cityRadiusKm(selectedCity)) return { status: 'inside' };
  const other = cityContainingPoint(pin, cities);
  return { status: 'outside', suggestedCity: other && other.city !== selectedCity.city ? other.city : null };
}

// The typed address and the map pin may be this far apart and still be the same place.
export const ADDRESS_PIN_MAX_KM = 2;

/**
 * Whether the typed address (where the map service found it) and the map pin
 * point to the same place.
 * Returns { status: 'none' | 'near' | 'far', distanceKm? }.
 */
export function getAddressPinStatus(addressPoint, pin) {
  if (!hasPoint(addressPoint) || !hasPoint(pin)) return { status: 'none' };
  const d = distanceKm(addressPoint, pin);
  return { status: d > ADDRESS_PIN_MAX_KM ? 'far' : 'near', distanceKm: d };
}

/**
 * The map pin for a typed address: where the map service found it, when the
 * address is verified and that spot is inside the selected city; else null.
 * `fromAddress` marks it as not placed by the customer.
 */
export function pinFromAddressCheck(check, selectedCity) {
  if (check?.status !== 'match' || getPinCityStatus(check.point, selectedCity).status !== 'inside') return null;
  return { lat: check.point.lat, lng: check.point.lng, fromAddress: true };
}

const ROAD_SHORT_FORMS = { rd: 'road', st: 'street', mw: 'mawatha', mawata: 'mawatha', ln: 'lane', ave: 'avenue', pl: 'place' };
const streetWords = (s) => toWords(s).map((w) => ROAD_SHORT_FORMS[w] || w);

/** The street in an address line, without the house number: "No. 45/2, Temple Rd, Fort" gives "temple road". */
function streetNameOf(addressLine) {
  for (const part of String(addressLine || '').split(',')) {
    const words = streetWords(part);
    while (words.length && /^(no|\d+[a-z]?)$/.test(words[0])) words.shift();
    if (words.length) return words.join(' ');
  }
  return '';
}

/**
 * Whether a pin the customer placed still belongs to the typed address: the
 * address is on the street the pin was placed on (`pin.addressLine1`). Adding
 * a house number keeps the pin; typing a different street does not.
 */
export function pinBelongsToAddress(pin, addressLine1) {
  const street = streetNameOf(pin?.addressLine1);
  return Boolean(street) && ` ${streetWords(addressLine1).join(' ')} `.includes(` ${street} `);
}

/** Identifies which address text and city a stored check result belongs to. */
export function makeAddressCheckKey(addressLine1, addressLine2, city) {
  return [addressLine1, addressLine2, city].map((s) => String(s || '').trim().toLowerCase()).join('|');
}

// A box around the city, used to prefer (not force) matches in that city.
export function cityBox(city) {
  const km = cityRadiusKm(city) * 2;
  const dLat = km / 111;
  const dLng = km / (111 * Math.cos((city.lat * Math.PI) / 180));
  return { south: city.lat - dLat, north: city.lat + dLat, west: city.lng - dLng, east: city.lng + dLng };
}

const PRECISE_GOOGLE_TYPES = ['street_address', 'premise', 'subpremise', 'route', 'establishment', 'point_of_interest', 'intersection'];
const GOOGLE_NAME_TYPES = ['locality', 'sublocality', 'sublocality_level_1', 'sublocality_level_2', 'neighborhood', 'postal_town', 'administrative_area_level_3', 'administrative_area_level_4'];

async function lookUpWithGoogle(query, box) {
  const gMaps = await loadGoogleMapsScript();
  if (!gMaps?.Geocoder) return null;
  const geocoder = new gMaps.Geocoder();
  let results;
  try {
    ({ results } = await geocoder.geocode({
      address: query,
      region: 'lk',
      componentRestrictions: { country: 'LK' },
      bounds: new gMaps.LatLngBounds({ lat: box.south, lng: box.west }, { lat: box.north, lng: box.east }),
    }));
  } catch (err) {
    // "Nothing found" is an answer; any other error means try OpenStreetMap.
    if (err?.code === 'ZERO_RESULTS') return { found: false };
    throw err;
  }
  const r = results?.[0];
  if (!r?.geometry?.location) return { found: false };

  const comps = r.address_components || [];
  const hasRoute = comps.some((c) => c.types.includes('route'));
  const precise = hasRoute || r.types.some((t) => PRECISE_GOOGLE_TYPES.includes(t));
  const names = comps.filter((c) => c.types.some((t) => GOOGLE_NAME_TYPES.includes(t))).map((c) => c.long_name);
  const postcode = comps.find((c) => c.types.includes('postal_code'))?.long_name || '';
  return {
    found: true,
    precise: precise && !(r.partial_match && !hasRoute),
    point: { lat: r.geometry.location.lat(), lng: r.geometry.location.lng() },
    names,
    postcode,
  };
}

async function lookUpWithOpenStreetMap(query, box) {
  const params = new URLSearchParams({
    format: 'jsonv2',
    addressdetails: '1',
    limit: '1',
    countrycodes: 'lk',
    viewbox: `${box.west},${box.north},${box.east},${box.south}`,
    q: query,
  });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: { 'Accept-Language': 'en' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const r = data?.[0];
  if (!r) return { found: false };
  const a = r.address || {};
  return {
    found: true,
    precise: Boolean(a.road || a.house_number || ['building', 'amenity', 'shop', 'highway', 'office', 'tourism'].includes(r.category)),
    point: { lat: parseFloat(r.lat), lng: parseFloat(r.lon) },
    names: [a.city, a.town, a.village, a.suburb, a.neighbourhood, a.quarter, a.city_district, a.hamlet].filter(Boolean),
    postcode: a.postcode || '',
  };
}

// Same address text and city give the same answer: don't ask the map services twice.
const cache = new Map();

/**
 * Looks the typed address up and compares it with the selected city.
 * Resolves to { status: 'match' | 'mismatch' | 'unverified', foundCity?, point? }.
 */
export async function checkAddressInCity({ addressLine1, addressLine2, selectedCity, cities = [] }) {
  const text = [addressLine1, addressLine2].map((s) => String(s || '').trim()).filter(Boolean).join(', ');
  if (!text || !hasPoint(selectedCity)) return { status: 'unverified' };

  // The typed address itself names another listed city: it is not in the
  // selected one, whatever the map service finds (or fails to find).
  const namedOther = otherCityNamedInText(text, selectedCity, cities);
  if (namedOther) return { status: 'mismatch', foundCity: namedOther.city };

  // The selected city is deliberately left out of the search text: with it,
  // the map service tends to return a spot in that city whatever the street.
  const query = `${text}, Sri Lanka`;
  const cacheKey = `${norm(query)}|${selectedCity.city}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  const box = cityBox(selectedCity);
  let found = null;
  try {
    found = await lookUpWithGoogle(query, box);
  } catch {
    found = null;
  }
  if (!found) {
    try {
      found = await lookUpWithOpenStreetMap(query, box);
    } catch {
      found = null;
    }
  }

  const result = compareWithCity(found, selectedCity, cities);
  // Only remember real answers; a failed lookup is tried again next time.
  if (found) cache.set(cacheKey, result);
  return result;
}

function compareWithCity(found, selectedCity, cities) {
  if (!found?.found || !found.precise || !hasPoint(found.point)) return { status: 'unverified' };

  const foundNames = new Set(found.names.map(norm).filter(Boolean));
  const foundPostcode = normPostcode(found.postcode);
  const namesMatch = (city) =>
    [...cityAliases(city)].some((alias) => foundNames.has(alias)) ||
    (foundPostcode && foundPostcode === normPostcode(city.postalCode));

  // 1. The map service names the selected city.
  if (namesMatch(selectedCity)) return { status: 'match', point: found.point };

  // 2. It names a different city from the list.
  const namedOther = cities.find((c) => c.city !== selectedCity.city && namesMatch(c));
  if (namedOther) return { status: 'mismatch', foundCity: namedOther.city, point: found.point };

  // 3. No name either way: decide by distance from the city centre.
  if (distanceKm(found.point, selectedCity) <= cityRadiusKm(selectedCity)) {
    return { status: 'match', point: found.point };
  }
  const nearOther = cityContainingPoint(found.point, cities);
  return {
    status: 'mismatch',
    foundCity: nearOther && nearOther.city !== selectedCity.city ? nearOther.city : null,
    foundPlace: found.names[0] || null,
    point: found.point,
  };
}
