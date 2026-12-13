let googleMapsPromise = null;

// The libraries the app uses: Map + Marker, Places Autocomplete, Geocoder.
const LIBRARIES = ['maps', 'marker', 'places', 'geocoding'];

/** True only when the Map class itself is available, not just the `google.maps` namespace. */
function isReady() {
  return typeof window.google?.maps?.Map === 'function' && typeof window.google?.maps?.Geocoder === 'function';
}

/**
 * With `loading=async` the script first defines only a small `google.maps`
 * starter object; the classes arrive through `importLibrary`. Wait for them.
 */
async function finishLoading() {
  const g = window.google?.maps;
  if (!g) throw new Error('Google Maps script loaded but window.google.maps is undefined');
  if (typeof g.importLibrary === 'function') {
    await Promise.all(LIBRARIES.map((name) => g.importLibrary(name)));
  }
  if (!isReady()) throw new Error('Google Maps loaded but google.maps.Map is not available');
  return window.google.maps;
}

/** Loads the Google Maps script once and resolves with `google.maps`; rejects if it cannot load. */
export function loadGoogleMapsScript() {
  if (isReady()) {
    return Promise.resolve(window.google.maps);
  }

  if (googleMapsPromise) {
    return googleMapsPromise;
  }

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return Promise.reject(new Error('VITE_GOOGLE_MAPS_API_KEY is not defined'));
  }

  googleMapsPromise = new Promise((resolve, reject) => {
    const done = () => finishLoading().then(resolve, reject);

    // Google's starter object is already on the page (from us or the host page).
    if (typeof window.google?.maps?.importLibrary === 'function') {
      done();
      return;
    }

    const existingScript = document.getElementById('google-maps-script');
    if (existingScript) {
      existingScript.addEventListener('load', done);
      existingScript.addEventListener('error', (e) => reject(e));
      return;
    }

    const script = document.createElement('script');
    script.id = 'google-maps-script';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places,geometry&loading=async`;
    script.async = true;
    script.defer = true;
    script.onload = done;
    script.onerror = (err) => reject(err);

    document.head.appendChild(script);
  }).catch((err) => {
    // Let a later call try again instead of reusing a failed load.
    googleMapsPromise = null;
    throw err;
  });

  return googleMapsPromise;
}
