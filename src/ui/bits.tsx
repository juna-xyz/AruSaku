import { ArrowLeft, ChevronLeft, ChevronRight, Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { useSettings } from '../db/hooks'
import { formatDigits, formatIDR, parseDigits } from '../lib/money'
import { Link } from '../app/router'
import { COLORS, ICONS } from './icons'

/** Every amount on screen goes through here so "hide balance" covers all of them. */
export function Money({
  value,
  sign,
  className = '',
  compact,
}: {
  value: number
  /** Show an explicit + or −, so meaning never depends on colour. */
  sign?: boolean
  className?: string
  compact?: boolean
}) {
  const { hideBalance, compactNumbers } = useSettings()
  if (hideBalance)
    return (
      <span className={`amount ${className}`}>
        <span aria-hidden>Rp ••••••</span>
        <span className="sr-only">Nominal disembunyikan</span>
      </span>
    )
  const prefix = value < 0 ? '−' : sign && value > 0 ? '+' : ''
  return (
    <span className={`amount ${className}`}>
      {prefix}
      {formatIDR(Math.abs(value), compact && compactNumbers)}
    </span>
  )
}

export function PageHeader({
  title,
  back,
  children,
}: {
  title: string
  back?: string
  children?: ReactNode
}) {
  return (
    <header className="mb-4 flex min-h-11 flex-wrap items-center gap-2">
      {back && (
        <Link to={back} className="btn btn-ghost btn-icon -ml-2 lg:hidden" aria-label="Kembali">
          <ArrowLeft size={20} aria-hidden />
        </Link>
      )}
      <h1 className="mr-auto">{title}</h1>
      {children}
    </header>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

export function AmountInput({
  value,
  onChange,
  label = 'Nominal',
  large,
}: {
  value: number
  onChange: (value: number) => void
  label?: string
  large?: boolean
}) {
  return (
    <div>
      <label className="label" htmlFor={`amount-${label}`}>
        {label}
      </label>
      <div className="flex gap-2">
        <div className="input flex items-center gap-2 focus-within:outline-2 focus-within:outline-primary">
          <span className="shrink-0 font-semibold text-muted">Rp</span>
          <input
            id={`amount-${label}`}
            data-autofocus
            inputMode="numeric"
            autoComplete="off"
            className={`amount w-full min-w-0 bg-transparent outline-none ${large ? 'py-2 text-3xl' : 'py-2'}`}
            placeholder="0"
            value={value ? formatDigits(value) : ''}
            onChange={(e) => onChange(parseDigits(e.target.value))}
          />
        </div>
        <button
          type="button"
          className="btn shrink-0"
          onClick={() => value && onChange(parseDigits(`${value}000`))}
          aria-label="000, tambahkan tiga nol"
        >
          000
        </button>
      </div>
    </div>
  )
}

/** A radio group styled as a row of buttons. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly (readonly [T, string])[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="flex gap-1 rounded-xl bg-sunken p-1">
      <legend className="sr-only">{label}</legend>
      {options.map(([key, text]) => (
        <label
          key={key}
          className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-sm font-semibold text-muted has-checked:bg-surface has-checked:text-ink has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-primary"
        >
          <input
            type="radio"
            name={label}
            className="sr-only"
            checked={value === key}
            onChange={() => onChange(key)}
          />
          {text}
        </label>
      ))}
    </fieldset>
  )
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="row cursor-pointer">
      <span className="mr-auto">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="size-6 shrink-0 accent-primary"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  )
}

export function Appearance({
  icon,
  color,
  onIcon,
  onColor,
}: {
  icon: string
  color: string
  onIcon: (icon: string) => void
  onColor: (color: string) => void
}) {
  return (
    <>
      <fieldset>
        <legend className="label">Ikon</legend>
        <div className="flex flex-wrap gap-1">
          {Object.entries(ICONS).map(([key, { icon: Icon, label }]) => (
            <label key={key} className="chip w-11 justify-center !px-0" title={label}>
              <input
                type="radio"
                name="icon"
                className="sr-only"
                checked={icon === key}
                onChange={() => onIcon(key)}
              />
              <Icon size={18} aria-hidden />
              <span className="sr-only">{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="label">Warna</legend>
        <div className="flex flex-wrap gap-1">
          {COLORS.map((value, index) => (
            <label
              key={value}
              className="grid size-11 cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-primary"
            >
              <input
                type="radio"
                name="color"
                className="sr-only"
                checked={color === value}
                onChange={() => onColor(value)}
              />
              <span className="grid size-8 place-items-center rounded-full" style={{ background: value }}>
                {color === value && <Check size={18} className="text-white" aria-hidden />}
              </span>
              <span className="sr-only">Warna {index + 1}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  )
}

export function Progress({
  ratio,
  label,
  tone = 'primary',
}: {
  ratio: number
  label: string
  tone?: 'primary' | 'amber' | 'danger'
}) {
  const fill = { primary: 'bg-primary', amber: 'bg-amber', danger: 'bg-danger' }[tone]
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(ratio * 100))}
      className="h-2 overflow-hidden rounded-full bg-sunken"
    >
      <div
        className={`h-full origin-left transition-transform duration-200 ${fill}`}
        style={{ transform: `scaleX(${Math.min(1, Math.max(0, ratio))})` }}
      />
    </div>
  )
}

export function Empty({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-4 py-8 text-center">
      <p className="font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{body}</p>
      {children && <div className="mt-4 flex justify-center gap-2">{children}</div>}
    </div>
  )
}

export function Stepper({
  label,
  onPrevious,
  onNext,
}: {
  label: string
  onPrevious: () => void
  onNext: () => void
}) {
  return (
    <div className="flex items-center">
      <button
        type="button"
        className="btn btn-ghost btn-icon"
        onClick={onPrevious}
        aria-label="Periode sebelumnya"
      >
        <ChevronLeft size={20} aria-hidden />
      </button>
      <span className="min-w-28 text-center text-sm font-semibold" aria-live="polite">
        {label}
      </span>
      <button
        type="button"
        className="btn btn-ghost btn-icon"
        onClick={onNext}
        aria-label="Periode berikutnya"
      >
        <ChevronRight size={20} aria-hidden />
      </button>
    </div>
  )
}
