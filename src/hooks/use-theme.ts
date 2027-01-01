/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Palettes, SoftFill } from '@/constants/theme';
import { usePalette } from '@/features/settings/palette-context';
import { useColorScheme } from '@/hooks/use-color-scheme';

/** `force` is for what always sits on a dark ground, such as over a photo. */
export function useTheme(force?: 'light' | 'dark') {
  const system = useColorScheme();
  const scheme = force ?? system;
  const { palette } = usePalette();

  return Palettes[palette][named(scheme)];
}

/** See `SoftFill`. */
export function useSoftFill(forced?: 'light' | 'dark') {
  const scheme = named(useColorScheme());
  return SoftFill[forced ?? scheme];
}

const named = (scheme: ReturnType<typeof useColorScheme>) =>
  scheme === 'dark' ? 'dark' : 'light';
