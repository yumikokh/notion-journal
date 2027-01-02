import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { SubScreen } from '@/components/sub-screen';
import { ThemedText } from '@/components/themed-text';
import { Palettes, Radius, Spacing, type PaletteKey } from '@/constants/theme';
import { usePalette } from '@/features/settings/palette-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

const PALETTE_ORDER: PaletteKey[] = ['coolGray', 'cream', 'terracotta'];

/**
 * デザイン (palette) picker — each option is a card in its own ground with
 * just the accent swatch and name; applied on tap.
 */
export function DesignScreen() {
  const theme = useTheme();
  const { palette, setPalette } = usePalette();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';

  return (
    <SubScreen>
      <View accessibilityRole="radiogroup" style={styles.options}>
        {PALETTE_ORDER.map((key) => {
          const option = Palettes[key];
          const selected = palette === key;
          const colors = option[scheme];
          return (
            <Pressable
              key={key}
              onPress={() => setPalette(key)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={option.label}
              style={[
                styles.card,
                {
                  backgroundColor: colors.background,
                  borderColor: selected ? theme.accent : theme.backgroundSelected,
                },
              ]}>
              <View style={[styles.accentDot, { backgroundColor: colors.accent }]} />
              <ThemedText style={[styles.cardLabel, { color: colors.text }]}>{option.label}</ThemedText>
              {selected && <Check size={18} color={colors.accent} strokeWidth={2.5} />}
            </Pressable>
          );
        })}
      </View>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  options: {
    gap: Spacing.two,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    minHeight: 60,
    borderRadius: Radius.card,
    borderCurve: 'continuous',
    borderWidth: 2,
    paddingHorizontal: Spacing.three,
  },
  cardLabel: {
    flex: 1,
    fontWeight: '600',
  },
  accentDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
});
