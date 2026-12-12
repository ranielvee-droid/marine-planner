import { Moon, MoonStar, Sun, type LucideIcon } from '../icons'
import type { Theme } from '../theme'

/** Theme glyphs (DESIGN.md §6d): Day Sun, Dark Moon, Night MoonStar. */
export const THEME_ICONS: Record<Theme, LucideIcon> = { day: Sun, dark: Moon, night: MoonStar }
