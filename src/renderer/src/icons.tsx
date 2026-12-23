import {
  Bot,
  GitBranch,
  Brain,
  Bug,
  Container,
  Database,
  FileText,
  Flame,
  FlaskConical,
  Globe,
  Hammer,
  MessageSquare,
  Package,
  Rocket,
  SquareTerminal,
  Wrench,
  Zap,
  type LucideIcon
} from 'lucide-react'

export const TERMINAL_ICONS: Record<string, LucideIcon> = {
  terminal: SquareTerminal,
  bot: Bot,
  brain: Brain,
  wrench: Wrench,
  hammer: Hammer,
  rocket: Rocket,
  package: Package,
  flask: FlaskConical,
  bug: Bug,
  globe: Globe,
  database: Database,
  file: FileText,
  zap: Zap,
  container: Container,
  flame: Flame,
  message: MessageSquare
}

export const ICON_NAMES = Object.keys(TERMINAL_ICONS)

/** A terminal's icon on a soft tile of its color. Unknown names (e.g. old emoji values) fall back to a terminal. */
export function IconTile({
  icon,
  color,
  size = 'md'
}: {
  icon: string
  color: string
  size?: 'sm' | 'md' | 'lg'
}) {
  const Icon = TERMINAL_ICONS[icon] ?? SquareTerminal
  const px = size === 'lg' ? 22 : size === 'sm' ? 15 : 17
  return (
    <span className={'icon-tile ' + size} style={{ '--accent': color } as React.CSSProperties}>
      <Icon size={px} strokeWidth={2} />
    </span>
  )
}

/** The icon alone, in the terminal's color: for compact places like headers. */
export function PlainIcon({ icon, color, size = 15 }: { icon: string; color: string; size?: number }) {
  const Icon = TERMINAL_ICONS[icon] ?? SquareTerminal
  return <Icon size={size} strokeWidth={2} color={color} className="plain-icon" />
}

/** A git branch name with its icon. */
export function Branch({ name }: { name: string }) {
  return (
    <span className="branch">
      <GitBranch size={11} strokeWidth={2.2} />
      {name}
    </span>
  )
}
