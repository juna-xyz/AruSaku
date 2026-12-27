import { createElement } from 'react'
import {
  Banknote,
  BookOpen,
  Briefcase,
  Bus,
  Car,
  Coffee,
  CreditCard,
  Dumbbell,
  Ellipsis,
  Gamepad2,
  Gift,
  GraduationCap,
  HandCoins,
  HeartPulse,
  House,
  Landmark,
  PawPrint,
  PiggyBank,
  Plane,
  Receipt,
  Shirt,
  ShoppingBag,
  Smartphone,
  Utensils,
  Wallet,
  Wifi,
  type LucideIcon,
} from 'lucide-react'

export const ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  food: { icon: Utensils, label: 'Makanan' },
  coffee: { icon: Coffee, label: 'Kopi' },
  bus: { icon: Bus, label: 'Bus' },
  car: { icon: Car, label: 'Kendaraan' },
  bag: { icon: ShoppingBag, label: 'Tas belanja' },
  shirt: { icon: Shirt, label: 'Pakaian' },
  study: { icon: GraduationCap, label: 'Toga' },
  book: { icon: BookOpen, label: 'Buku' },
  game: { icon: Gamepad2, label: 'Gim' },
  gift: { icon: Gift, label: 'Hadiah' },
  travel: { icon: Plane, label: 'Perjalanan' },
  bill: { icon: Receipt, label: 'Struk' },
  wifi: { icon: Wifi, label: 'Internet' },
  home: { icon: House, label: 'Rumah' },
  health: { icon: HeartPulse, label: 'Kesehatan' },
  fitness: { icon: Dumbbell, label: 'Olahraga' },
  pet: { icon: PawPrint, label: 'Hewan' },
  money: { icon: Banknote, label: 'Uang' },
  coins: { icon: HandCoins, label: 'Koin' },
  work: { icon: Briefcase, label: 'Kerja' },
  cash: { icon: Wallet, label: 'Dompet' },
  bank: { icon: Landmark, label: 'Bank' },
  phone: { icon: Smartphone, label: 'Ponsel' },
  card: { icon: CreditCard, label: 'Kartu' },
  save: { icon: PiggyBank, label: 'Celengan' },
  more: { icon: Ellipsis, label: 'Lainnya' },
}

export const COLORS = [
  '#2f6b4f',
  '#3f7f7a',
  '#56708a',
  '#7d5a6e',
  '#b0586a',
  '#b35c44',
  '#c08a2e',
  '#7a7f3a',
  '#6b6f6c',
]

/** Keys can come from imported files, so never read inherited members such as `constructor`. */
export function KeyIcon({ name, size }: { name: string; size: number }) {
  const { icon } = Object.hasOwn(ICONS, name) ? ICONS[name]! : ICONS.more!
  return createElement(icon, { size, 'aria-hidden': true })
}

export function Badge({ icon, color, size = 40 }: { icon: string; color: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-[10px]"
      style={{
        width: size,
        height: size,
        // Mixing with the ink colour keeps the icon readable in both themes.
        color: `color-mix(in srgb, ${color} 65%, var(--ink))`,
        background: `color-mix(in srgb, ${color} 18%, transparent)`,
      }}
    >
      <KeyIcon name={icon} size={size * 0.48} />
    </span>
  )
}
