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

/** Every name the city is known by, normalised for comparison. */
function cityAliases(city) {
  const names = [city.city, city.city.replace(/\s*\(.*\)\s*/, '')];
  const inBrackets = /\(([^)]+)\)/.exec(city.label || '');
  if (inBrackets && !/rural|outskirts/i.test(inBrackets[1])) names.push(inBrackets[1]);
  const numbered = /^Colombo 0(\d)$/.exec(city.city);
  if (numbered) names.push(`Colombo ${numbered[1]}`);
  names.push(...(EXTRA_ALIASES[city.city] || []));
  return new Set(names.map(norm).filter(Boolean));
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
function cityContainingPoint(point, cities) {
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
