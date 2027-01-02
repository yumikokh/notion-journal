/**
 * Sizes inside a day of the calendar. Text is only cut off cleanly when its
 * number of lines is known, so what fits is worked out here, not by layout.
 */

/** Cell height relative to width — taller than square so photos read well. */
export const CELL_HEIGHT_RATIO = 1.4;
/** Over a photo: darker at the top, where the date and the habits are in white. */
export const COVER_SHADE =
  'linear-gradient(to bottom, rgba(0,0,0,0.42), rgba(0,0,0,0.14) 45%)';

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

/** Lines of diary that fit under the date and the icons that start beside it. */
export function diaryLines(cellWidth: number, cellHeight: number, icons: number): number {
  const width = cellWidth - MARGIN_X;
  const besideDate = Math.max(0, Math.floor((width - DATE_WIDTH) / HABIT_SLOT));
  const perRow = Math.max(1, Math.floor(width / HABIT_SLOT));
  const moreRows = Math.ceil(Math.max(0, icons - besideDate) / perRow);
  const height =
    cellHeight - MARGIN_Y - DATE_HEIGHT - moreRows * HABIT_SLOT - DIARY_PADDING_TOP;
  return Math.max(1, Math.floor(height / DIARY_LINE_HEIGHT));
}
