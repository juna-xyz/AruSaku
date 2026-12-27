import { App } from '@capacitor/app'
import { SystemBars, SystemBarsStyle } from '@capacitor/core'
import { navigate } from '../app/router'
import type { Preferences } from '../db/settings'
import { toast } from '../ui/feedback'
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

/** Android may close the app while the file picker is in front; the answer then arrives after a restart. */
export function reportRestoredSave() {
  void App.addListener('appRestoredResult', ({ pluginId, methodName, success, data, error }) => {
    if (pluginId !== 'AruSaku' || methodName !== 'save') return
    if (!success) toast(error?.message ?? 'File tidak bisa disimpan.', { error: true })
    else if ((data as { saved?: boolean } | undefined)?.saved) toast('File disimpan')
  })
}

export function styleSystem(theme: Preferences['theme']) {
  const dark = theme === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : theme === 'dark'
  void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
  void native.setBackground({ dark })
}
