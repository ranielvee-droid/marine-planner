/**
 * Every Lucide icon the app uses, from one place (DESIGN.md §6d). Stroke 2, round caps, currentColor.
 * Fixed vocabulary: never substitute these meanings with other glyphs.
 * Feature modules import from here: `import { Ship, ICON_SIZES } from '@/design/icons'`.
 * Need another icon? Add it here (the ui-kit owns this file) rather than importing lucide-react directly.
 */
export {
  // Navigation destinations
  House,
  CalendarDays,
  Compass,
  Ship,
  UserRound,
  // Status vocabulary
  CircleCheck,
  Clock,
  TriangleAlert,
  Info,
  CircleAlert,
  CircleDashed,
  // Shell and actions
  ClipboardList,
  Hourglass,
  LayoutGrid,
  ShipWheel,
  ListFilter,
  ListChecks,
  Plus,
  Search,
  ArrowLeft,
  Menu,
  EllipsisVertical,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Calendar,
  X,
  Undo2,
  Trash2,
  Delete,
  Check,
  Minus,
  ArrowUp,
  ArrowDown,
  LoaderCircle,
  Pencil,
  Copy,
  Share2,
  Save,
  Download,
  Upload,
  RotateCcw,
  Settings,
  // Security
  Lock,
  LockOpen,
  KeyRound,
  Fingerprint,
  ShieldCheck,
  Eye,
  EyeOff,
  // Domain
  Anchor,
  LifeBuoy,
  FileText,
  IdCard,
  Image,
  HardDrive,
  Usb,
  Bell,
  Languages,
  Ruler,
  Gauge,
  Waves,
  Flag,
  Radio,
  Package,
  BookOpen,
  Bug,
  CloudOff,
  Smartphone,
  Tablet,
  Monitor,
  Vibrate,
  SwatchBook,
  CircleHelp,
  Telescope,
  LogOut,
  FolderOpen,
  Globe,
  // Phase 2: certificates, scans and the personal profile
  Stethoscope,
  GraduationCap,
  Building2,
  ScanLine,
  Camera,
  ImageOff,
  ZoomIn,
  ZoomOut,
  RotateCw,
  FileSpreadsheet,
  History,
  Plane,
  Banknote,
  Users,
  Shirt,
  Send,
  Maximize2,
  // Polish: neutral tags (Current Anchor, Next ArrowRight, Coming CircleDashed)
  ArrowRight,
  // Rest hours
  BedDouble,
  // Navigation tools
  Crosshair,
  ScrollText,
  SlidersHorizontal,
  Star,
  Sun,
  Sunrise,
  // Exam study: the subjects without a glyph of their own, and practice
  Sailboat,
  Scale,
  Container,
  CloudSun,
  RadioTower,
  // Mock exam
  Timer,
  ClipboardCheck,
  Bookmark,
  BookmarkCheck,
  // COLREGs: players, the viewer and the tools
  Play,
  Pause,
  SkipBack,
  Volume2,
  Moon,
  Radar,
  Lightbulb,
  Rotate3d,
  Route,
  Megaphone,
  // Navigation tools: noon, Polaris, sky, squat
  SunMedium,
  SunMoon,
  Orbit,
  Sparkles,
  ArrowDownToLine,
} from 'lucide-react'

export type { LucideIcon, LucideProps } from 'lucide-react'

/** Icon sizes in dp (DESIGN.md §6d). */
export const ICON_SIZES = {
  /** chips, helper rows, table sort marks, busy glyph in buttons */
  sm: 20,
  /** default: buttons, list leading slot, fields */
  md: 24,
  /** bottom nav, rail, app-bar actions */
  lg: 28,
  /** empty states, Readout status line */
  xl: 32,
} as const

export type IconSize = keyof typeof ICON_SIZES

/** Stroke width used everywhere (heavier stroke survives glare). */
export const ICON_STROKE = 2
