/** True only in the bundle that ships inside the Android app (`vite build --mode android`). */
export const NATIVE = import.meta.env.MODE === 'android'

export const SITE = 'arusaku-app.vercel.app'

/** Browsers keep records per address, so the first address stays up and shows the way to SITE. */
export const OLD_SITE = !NATIVE && globalThis.location?.hostname === 'arusaku-gamma.vercel.app'

/**
 * AruSaku in a browser tab on an iPhone or iPad, where WebKit erases a site's storage after seven days of
 * browsing without a visit. Added to the Home Screen, it does not count as part of the browser.
 */
export const IOS_TAB = (navigator as { standalone?: boolean }).standalone === false

/**
 * Android's font size setting. WebView multiplies every CSS font size by it, also one that was worked out to
 * fit its box. It stays the same until the app is opened anew.
 */
export const TEXT_ZOOM = NATIVE ? parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 : 1
