/** The app's own small Android plugin; see android/app/src/main/java. Never reached in the web build. */
import { registerPlugin } from '@capacitor/core'

export interface NativeFile {
  name: string
  mime: string
  /** Base64. */
  data: string
}

interface AruSakuPlugin {
  /** The first screen is drawn: the splash screen can go. */
  ready(): Promise<void>
  /** `unavailable` means the phone itself has no screen lock. */
  authenticate(): Promise<{ result: 'ok' | 'cancelled' | 'unavailable' }>
  /** The colour behind and around the page, for a theme that differs from the phone's. */
  setBackground(options: { dark: boolean }): Promise<void>
  /** Hides the app's contents in the list of recent apps. */
  setPrivate(options: { on: boolean }): Promise<void>
  /** Lets the user choose where to store a file. */
  save(file: NativeFile): Promise<{ saved: boolean }>
  share(file: NativeFile): Promise<void>
  haptic(): Promise<void>
  /** One recovery copy outside the WebView's own storage, still private to the app. */
  keep(options: { data: string }): Promise<void>
  kept(): Promise<{ data?: string }>
  forget(): Promise<void>
}

export const native = /* @__PURE__ */ registerPlugin<AruSakuPlugin>('AruSaku')
