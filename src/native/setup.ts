import { App } from '@capacitor/app'
import { SystemBars, SystemBarsStyle } from '@capacitor/core'
import { navigate } from '../app/router'
import type { Preferences } from '../db/settings'
import { native } from './bridge'

/** Back closes what is on top, then goes back a page, and leaves the app from Beranda. */
export function setupBackButton() {
  void App.addListener('backButton', ({ canGoBack }) => {
    const dialog = [...document.querySelectorAll('dialog[open]')].at(-1)
    if (dialog?.hasAttribute('data-lock')) void App.minimizeApp()
    else if (dialog) dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
    else if (location.pathname === '/') void App.minimizeApp()
    else if (canGoBack) history.back()
    else navigate('/', true)
  })
}

export function styleSystem(theme: Preferences['theme']) {
  const dark = theme === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : theme === 'dark'
  void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
  void native.setBackground({ dark })
}
