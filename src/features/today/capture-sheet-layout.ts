import { Spacing } from '@/constants/theme';

/**
 * Bottom padding of the きろく sheet's surface. Whichever is tallest wins:
 * the keyboard plus breathing space for the input above it (the surface
 * extends behind the keyboard, so the rounded corners of the iOS 26 keyboard
 * reveal sheet background rather than the dimmed screen), the home-indicator
 * inset, or a minimum on inset-less devices.
 *
 * Marked as a worklet so the sheet's UI-thread keyboard-tracking style can
 * call it every frame.
 */
export function sheetBottomPadding(keyboardHeight: number, insetBottom: number): number {
  'worklet';
  return Math.max(keyboardHeight + Spacing.three, insetBottom, Spacing.three);
}
