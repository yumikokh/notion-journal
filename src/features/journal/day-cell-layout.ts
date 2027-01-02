/**
 * Sizes inside a day of the calendar. Text is only cut off cleanly when its
 * number of lines is known, so what fits is worked out here, not by layout.
 */

/** Cell height relative to width — taller than square so photos read well. */
export const CELL_HEIGHT_RATIO = 1.4;

/** White that can be read on a white photo too. */
export const TEXT_OVER_PHOTO = {
  color: '#ffffff',
  textShadowColor: 'rgba(0,0,0,0.8)',
  // There is no shadow at all without an offset.
  textShadowOffset: { width: 0, height: 0 },
  textShadowRadius: 3,
} as const;
/** Room for that shadow, which would be cut off where the text ends. Moves nothing. */
export const SHADOW_ROOM = { padding: 5, margin: -5 } as const;

export const DATE_WIDTH = 20;
export const DATE_HEIGHT = 18;
/** An icon with the space around it. */
export const HABIT_SLOT = 13;
export const DIARY_LINE_HEIGHT = 11;
/** An emoji is taller than its line, and would be cut at the top. */
export const DIARY_PADDING_TOP = 2;
/** What the cell keeps free around its content, both sides together. */
const MARGIN_X = 5;
const MARGIN_Y = 4;

/** Rows the icons need under the one that starts beside the date. */
function rowsUnderDate(cellWidth: number, icons: number): number {
  const width = cellWidth - MARGIN_X;
  const besideDate = Math.max(0, Math.floor((width - DATE_WIDTH) / HABIT_SLOT));
  const perRow = Math.max(1, Math.floor(width / HABIT_SLOT));
  return Math.ceil(Math.max(0, icons - besideDate) / perRow);
}

/** Lines of diary that fit under the date and the icons that start beside it. */
export function diaryLines(cellWidth: number, cellHeight: number, icons: number): number {
  const moreRows = rowsUnderDate(cellWidth, icons);
  const height =
    cellHeight - MARGIN_Y - DATE_HEIGHT - moreRows * HABIT_SLOT - DIARY_PADDING_TOP;
  return Math.max(1, Math.floor(height / DIARY_LINE_HEIGHT));
}

/**
 * What goes over a photo to make the white on it readable: as far down as the
 * icons go, and all the way for a diary. With the date alone, which has a
 * shadow of its own, the photo keeps its colors.
 */
export function coverShade(
  cellWidth: number,
  { icons, diary }: { icons: number; diary: boolean },
): string | null {
  if (icons === 0 && !diary) return null;
  const header = DATE_HEIGHT + rowsUnderDate(cellWidth, icons) * HABIT_SLOT;
  const stops = [
    'rgba(0,0,0,0.42)',
    ...(icons > 0 ? [`rgba(0,0,0,0.3) ${header}px`] : []),
    `rgba(0,0,0,${diary ? 0.14 : 0}) ${header + 15}px`,
  ];
  return `linear-gradient(to bottom, ${stops.join(', ')})`;
}
