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

// Too old for the app to start (below Chrome 111, Safari 16.4 or so): say it rather than stay blank.
if (!window.CSS || !CSS.supports('color', 'color-mix(in srgb, red, red)'))
  addEventListener('load', function () {
    var root = document.getElementById('root')
    if (!root.firstChild)
      root.textContent =
        'Browser ini terlalu lama untuk AruSaku. Perbarui browser atau sistem ponselmu, lalu buka lagi. Catatan yang sudah ada tidak diubah.'
  })
