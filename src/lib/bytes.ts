const one = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 })
const UNITS = ['KB', 'MB', 'GB']

/** A file or storage size for reading, such as `1,3 MB`. */
export function formatBytes(bytes: number) {
  let size = bytes / 1024
  let unit = 0
  while (size >= 1024 && unit < UNITS.length - 1) {
    size /= 1024
    unit++
  }
  return `${one.format(unit ? size : Math.ceil(size))} ${UNITS[unit]}`
}
