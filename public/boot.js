// Applies the saved appearance before first paint (kept external so the CSP can forbid inline scripts).
try {
  var p = JSON.parse(localStorage.getItem('arusaku-appearance') || '{}')
  var d = document.documentElement
  if (p.theme === 'light' || p.theme === 'dark') d.dataset.theme = p.theme
  if (p.lite) d.dataset.lite = ''
  if (p.reducedMotion) d.dataset.reducedMotion = ''
} catch {
  // Storage can be unavailable; the system appearance is used instead.
}
