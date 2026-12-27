import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react'

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  window.addEventListener('popstate', notify)
  return () => void listeners.delete(listener)
}

export function navigate(to: string, replace = false) {
  const same = to === location.pathname + location.search
  history[replace || same ? 'replaceState' : 'pushState'](null, '', to)
  notify()
  window.scrollTo(0, 0)
}

export const usePath = () => useSyncExternalStore(subscribe, () => location.pathname)
export const useQuery = () => useSyncExternalStore(subscribe, () => location.search)

export function Link({
  to,
  onClick,
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  return (
    <a
      {...props}
      href={to}
      onClick={(event) => {
        onClick?.(event)
        // Leave modified clicks (new tab) to the browser.
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
        event.preventDefault()
        navigate(to)
      }}
    >
      {children}
    </a>
  )
}
