import {
  Award,
  Ban,
  BadgeCheck,
  Bike,
  Book,
  BookOpen,
  Brain,
  Cake,
  CircleX,
  ClipboardCheck,
  Clock,
  Cookie,
  Crown,
  Dices,
  Ear,
  Film,
  Flag,
  Flame,
  Footprints,
  Frown,
  Gamepad2,
  Gift,
  Hand,
  Handshake,
  HandHelping,
  Heart,
  HeartHandshake,
  Hourglass,
  IceCream,
  Leaf,
  Lightbulb,
  Medal,
  Megaphone,
  MessageCircleOff,
  Mountain,
  Music,
  Palette,
  PartyPopper,
  Pencil,
  Pizza,
  Popcorn,
  Puzzle,
  Rocket,
  Scissors,
  ShieldAlert,
  Smile,
  Sparkles,
  Sprout,
  Star,
  Sun,
  Target,
  ThumbsUp,
  TreePine,
  TriangleAlert,
  Trophy,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  Zap,
  type LucideIcon,
} from 'lucide-react'

/**
 * Vaste set iconen die de leerkracht kan kiezen voor gedragingen, categorieën
 * en beloningen. Opgeslagen als tekstsleutel, zodat de database los staat van
 * de gebruikte iconenbibliotheek.
 */
export const ICONS: Record<string, LucideIcon> = {
  'thumbs-up': ThumbsUp,
  star: Star,
  sparkles: Sparkles,
  'hand-helping': HandHelping,
  handshake: Handshake,
  'heart-handshake': HeartHandshake,
  users: Users,
  'user-check': UserCheck,
  brain: Brain,
  ear: Ear,
  'clipboard-check': ClipboardCheck,
  trophy: Trophy,
  medal: Medal,
  award: Award,
  'badge-check': BadgeCheck,
  lightbulb: Lightbulb,
  mountain: Mountain,
  heart: Heart,
  palette: Palette,
  rocket: Rocket,
  smile: Smile,
  'book-open': BookOpen,
  book: Book,
  pencil: Pencil,
  zap: Zap,
  target: Target,
  puzzle: Puzzle,
  music: Music,
  leaf: Leaf,
  sprout: Sprout,
  sun: Sun,
  flame: Flame,
  crown: Crown,
  footprints: Footprints,
  flag: Flag,
  // Aandachtspunten
  'volume-x': VolumeX,
  'volume-2': Volume2,
  'message-circle-off': MessageCircleOff,
  hand: Hand,
  ban: Ban,
  clock: Clock,
  hourglass: Hourglass,
  'triangle-alert': TriangleAlert,
  frown: Frown,
  scissors: Scissors,
  megaphone: Megaphone,
  'shield-alert': ShieldAlert,
  'circle-x': CircleX,
  // Beloningen
  gift: Gift,
  'gamepad-2': Gamepad2,
  dices: Dices,
  film: Film,
  popcorn: Popcorn,
  'tree-pine': TreePine,
  bike: Bike,
  'party-popper': PartyPopper,
  'ice-cream': IceCream,
  cookie: Cookie,
  cake: Cake,
  pizza: Pizza,
}

export const ICON_GROUPS: { label: string; keys: string[] }[] = [
  {
    label: 'Positief',
    keys: [
      'thumbs-up', 'star', 'sparkles', 'hand-helping', 'handshake', 'heart-handshake', 'users', 'user-check',
      'brain', 'ear', 'clipboard-check', 'trophy', 'medal', 'award', 'badge-check', 'lightbulb', 'mountain',
      'heart', 'palette', 'rocket', 'smile', 'book-open', 'book', 'pencil', 'zap', 'target', 'puzzle', 'music',
      'leaf', 'sprout', 'sun', 'flame', 'crown', 'footprints', 'flag',
    ],
  },
  {
    label: 'Aandachtspunten',
    keys: [
      'volume-x', 'volume-2', 'message-circle-off', 'hand', 'ban', 'clock', 'hourglass', 'triangle-alert', 'frown',
      'scissors', 'megaphone', 'shield-alert', 'circle-x',
    ],
  },
  {
    label: 'Beloningen',
    keys: [
      'gift', 'gamepad-2', 'dices', 'film', 'popcorn', 'tree-pine', 'bike', 'party-popper', 'ice-cream', 'cookie',
      'cake', 'pizza', 'music', 'star', 'trophy',
    ],
  },
]

export function getIcon(key: string | null | undefined, fallback: LucideIcon = Star): LucideIcon {
  return (key && ICONS[key]) || fallback
}

export function AppIcon({
  name,
  className,
  fallback,
  strokeWidth,
}: {
  name: string | null | undefined
  className?: string
  fallback?: LucideIcon
  strokeWidth?: number
}) {
  const Icon = getIcon(name, fallback)
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden="true" />
}
