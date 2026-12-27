import { Field } from '../../ui/bits'

export function PinField({
  label,
  value,
  onChange,
  first,
}: {
  label: string
  value: string
  onChange: (pin: string) => void
  /** Gets the focus when its dialog opens. */
  first?: boolean
}) {
  return (
    <Field label={label}>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={12}
        className="input tracking-[0.3em]"
        data-autofocus={first || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
      />
    </Field>
  )
}
