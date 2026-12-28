/** True only in the bundle that ships inside the Android app (`vite build --mode android`). */
export const NATIVE = import.meta.env.MODE === 'android'

/**
 * AruSaku in a browser tab on an iPhone or iPad, where WebKit erases a site's storage after seven days of
 * browsing without a visit. Added to the Home Screen, it does not count as part of the browser.
 */
export const IOS_TAB = (navigator as { standalone?: boolean }).standalone === false
