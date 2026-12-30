import {
  BookOpen,
  Dumbbell,
  Globe,
  Image as ImageIcon,
  Moon,
  Palette,
  Pencil,
  PenLine,
  Sparkles,
  SquareCheck,
  Sunrise,
  type LucideIcon,
} from 'lucide-react-native';

/**
 * Habit / display-toggle icons.
 *
 * Notion (web) renders its UI with Lucide icons; using the same library
 * keeps the calendar visually consistent with the source-of-truth tool.
 * Notion's API does not expose per-checkbox-property icons, so we map
 * familiar habit names to specific Lucide glyphs on the app side and fall
 * back to a generic check-box for the rest.
 */

const KNOWN_HABIT_ICONS: { pattern: RegExp; icon: LucideIcon }[] = [
  { pattern: /output|アウトプット|書く|執筆/i, icon: Pencil },
  { pattern: /book|read|読書|本/i, icon: BookOpen },
  { pattern: /design|デザイン|絵|drawing/i, icon: Palette },
  { pattern: /english|language|英語|語学/i, icon: Globe },
  { pattern: /exercise|workout|gym|運動|筋トレ|散歩|ラン/i, icon: Dumbbell },
  { pattern: /sleep|早寝|睡眠/i, icon: Moon },
  { pattern: /早起き|朝活|morning/i, icon: Sunrise },
  { pattern: /clean|掃除|片付け/i, icon: Sparkles },
];

const FALLBACK_HABIT_ICON: LucideIcon = SquareCheck;

export function habitIcon(name: string): LucideIcon {
  return KNOWN_HABIT_ICONS.find(({ pattern }) => pattern.test(name))?.icon ?? FALLBACK_HABIT_ICON;
}

export const DIARY_TOGGLE_ICON: LucideIcon = PenLine;
export const COVER_TOGGLE_ICON: LucideIcon = ImageIcon;
