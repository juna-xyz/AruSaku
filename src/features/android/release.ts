import { NATIVE } from '../../lib/platform'
import published from './release.json'

export interface AndroidRelease {
  version: string
  /** Bytes. */
  size: number
  sha256: string
  minAndroid: number
  apk: string
  page: string
}

/**
 * The signed APK that was checked after it was published (scripts/android-release.mjs writes it).
 * While this is null, nothing in the app mentions a download.
 */
export const release = published as AndroidRelease | null

/** What to offer here: the APK itself, a page to open on the phone, or nothing. */
export function androidOffer(agent = navigator.userAgent, touchPoints = navigator.maxTouchPoints) {
  if (NATIVE || !release) return null
  const android = /Android (\d+)/.exec(agent)
  if (android) return Number(android[1]) >= release.minAndroid ? 'apk' : null
  // iPads call themselves Macintosh, but no Mac has a touch screen.
  const desktop = /Windows NT|X11|CrOS/.test(agent) || (/Macintosh/.test(agent) && touchPoints < 2)
  return desktop ? 'page' : null
}
