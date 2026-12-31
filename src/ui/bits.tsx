import { ArrowLeft, Calculator, ChevronLeft, ChevronRight, Check } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useSettings } from '../db/hooks'
import { wholePercent } from '../domain/finance'
import { calculate } from '../lib/calc'
import { formatDigits, formatIDR, parseDigits } from '../lib/money'
import { Link } from '../app/router'
import { COLORS, ICONS } from './icons'

export const HIDDEN = 'Rp ••••••'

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
        <span aria-hidden>{HIDDEN}</span>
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
      <h1 className="min-w-0 flex-[1_1_8ch]">{title}</h1>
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

const CALC_KEYS = [
  ['+', 'tambah'],
  ['−', 'kurang'],
  ['×', 'kali'],
  ['÷', 'bagi'],
  ['=', 'sama dengan'],
] as const

/** Keeps the amount field focused, and its sum open, while one of its buttons is tapped. */
const keepFocus = (event: MouseEvent) => event.preventDefault()

/** A Rupiah field that also works out sums such as "12.000+5000*2". */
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
  const input = useRef<HTMLInputElement>(null)
  const resultId = useId()
  // A sum as the user typed it. `text` is null once it has collapsed into its result.
  const [draft, setDraft] = useState<{ text: string | null; value: number; error?: string } | null>(null)
  const [keys, setKeys] = useState(false)
  // A value the parent set itself (prefill, reset) replaces whatever was being typed.
  if (draft && draft.value !== value) setDraft(null)

  const expression = draft?.text ?? null
  const shown = expression ?? (value ? formatDigits(value) : '')
  const error = draft?.error

  // Native validation keeps an unreadable sum from being saved as zero.
  useEffect(() => input.current?.setCustomValidity(error ?? ''), [error])

  function edit(typed: string) {
    const text = typed.replaceAll('=', '')
    const result = calculate(text)
    if (result.kind === 'number') {
      setDraft(null)
      onChange(result.value)
    } else if (result.kind === 'invalid') {
      setDraft({ text, value: 0, error: result.error })
      onChange(0)
    } else {
      // Typing "=" asks for the result right away.
      setDraft({ text: text === typed ? text : null, value: result.value })
      onChange(result.value)
    }
  }

  // Regrouping the thousands would send the caret to the end, and the next digit with it.
  const [caret, setCaret] = useState({ digitsAfter: 0 })
  useLayoutEffect(() => {
    const field = input.current!
    if (!caret.digitsAfter || !/^[\d.]+$/.test(field.value)) return
    let at = field.value.length
    for (let left = caret.digitsAfter; left && at;) if (field.value[--at] !== '.') left--
    // Before a dot rather than after it, so Backspace always reaches a digit.
    if (field.value[at - 1] === '.') at--
    field.setSelectionRange(at, at)
  }, [caret])

  const collapse = () => {
    if (draft && !draft.error) setDraft({ text: null, value: draft.value })
  }

  function press(key: string) {
    if (key === '=') return collapse()
    // A second operator replaces the unfinished one.
    const head = shown.replace(/[+\-−–×xX*÷/:\s]+$/, '')
    if (!head) return
    edit(head + key)
    input.current?.focus()
  }

  function addThousands() {
    if (expression === null) {
      if (value) onChange(parseDigits(`${value}000`))
    } else if (/\d$/.test(expression)) edit(`${expression}000`)
  }

  // A sum needs more room than a number; the line height stays so nothing below it moves.
  const size = !large ? '' : expression === null ? 'text-2xl/9 min-[375px]:text-3xl' : 'text-xl/9'

  return (
    <div>
      <label className="label" htmlFor={`amount-${label}`}>
        {label}
      </label>
      <div className={`flex flex-wrap gap-2 ${large ? 'max-[374px]:gap-1' : ''}`}>
        <div className="input flex flex-[1_1_12ch] items-center gap-2 focus-within:outline-2 focus-within:outline-primary">
          <span className="shrink-0 font-semibold text-muted">Rp</span>
          <input
            ref={input}
            id={`amount-${label}`}
            data-autofocus
            inputMode="numeric"
            autoComplete="off"
            // Long enough for any sum typed by hand; keeps a stray paste from stalling the parser.
            maxLength={80}
            className={`amount w-full min-w-0 bg-transparent py-2 outline-none ${size}`}
            placeholder="0"
            value={shown}
            onChange={(e) => {
              const { value: typed, selectionStart } = e.target
              setCaret({ digitsAfter: typed.slice(selectionStart ?? typed.length).replace(/\D/g, '').length })
              edit(typed)
            }}
            onBlur={collapse}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? resultId : undefined}
          />
        </div>
        <button
          type="button"
          className={`btn shrink-0 ${large ? 'px-2 min-[375px]:px-3' : ''}`}
          onMouseDown={expression === null ? undefined : keepFocus}
          onClick={addThousands}
          aria-label="000, tambahkan tiga nol"
        >
          000
        </button>
        {large && (
          <button
            type="button"
            className="btn btn-icon"
            onMouseDown={keepFocus}
            onClick={() => setKeys(!keys)}
            aria-label="Kalkulator"
            aria-expanded={keys}
          >
            <Calculator size={20} aria-hidden />
          </button>
        )}
      </div>
      {/* Hidden rather than removed after collapsing, so blurring never shifts the Save button. */}
      <p
        id={resultId}
        aria-live="polite"
        className={
          draft
            ? `mt-1 text-sm font-semibold tabular-nums ${error ? 'text-danger' : 'text-muted'} ${expression === null ? 'invisible' : ''}`
            : ''
        }
      >
        {draft && (error ?? `= ${formatIDR(draft.value)}`)}
      </p>
      {keys && (
        <div role="group" aria-label="Operator hitung" className="mt-2 grid grid-cols-5 gap-2">
          {CALC_KEYS.map(([key, name]) => (
            <button
              key={key}
              type="button"
              className="btn px-0 text-xl"
              onMouseDown={keepFocus}
              onClick={() => press(key)}
              aria-label={name}
            >
              <span aria-hidden>{key}</span>
            </button>
          ))}
        </div>
      )}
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
    <fieldset className="flex flex-wrap gap-1 rounded-xl bg-sunken p-1">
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
  disabled,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="row cursor-pointer">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="switch"
        checked={checked}
        disabled={disabled}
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
      aria-valuenow={Math.min(100, wholePercent(ratio))}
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
