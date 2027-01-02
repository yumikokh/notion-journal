import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { LabelBubble } from '@/components/label-bubble';
import { Spacing } from '@/constants/theme';
import { habitIcon } from '@/features/journal/habit-icons';
import type { HabitDef } from '@/features/notion/mapping-config';
import { useTheme } from '@/hooks/use-theme';

type HabitChecksProps = {
  /** The habits this user tracks, in display order. */
  habits: HabitDef[];
  /** Checked state by habit key; missing = unchecked. */
  value: Record<string, boolean>;
  onToggle: (key: string, checked: boolean) => void;
  size?: 36 | 40;
};

/**
 * Icon-only habit chips. Tap toggles; long-press shows the habit's name in
 * a small bubble above the chip (released = gone) without toggling — the
 * chips stay compact enough for a dense row, and the label is still
 * discoverable on touch devices. VoiceOver reads it from
 * `accessibilityLabel`.
 */
export function HabitChecks({ habits, value, onToggle, size = 36 }: HabitChecksProps) {
  const theme = useTheme();
  // Which chip is being long-pressed right now (its bubble is showing).
  const [labelFor, setLabelFor] = useState<string | null>(null);

  return (
    <View style={styles.row}>
      {habits.map(({ key, name }) => {
        const on = value[key] === true;
        const Icon = habitIcon(name);
        // Checked chips invert to the theme's high-contrast color.
        const background = on ? theme.text : theme.backgroundElement;
        const foreground = on ? theme.background : theme.textSecondary;
        return (
          <View key={key} style={styles.chipWrap}>
            {labelFor === key && (
              <LabelBubble label={name} anchorWidth={size} anchorHeight={size} />
            )}
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel={name}
              accessibilityHint={`${name} の習慣を切り替える`}
              accessibilityState={{ checked: on }}
              onPress={() => onToggle(key, !on)}
              // Long-press = peek the label, never toggle (Pressable skips
              // onPress when onLongPress has fired).
              onLongPress={() => setLabelFor(key)}
              delayLongPress={250}
              onPressOut={() => setLabelFor(null)}
              // hitSlop keeps the 44pt touch target the smaller chip gave up.
              hitSlop={4}
              style={[
                styles.chip,
                { width: size, height: size, borderRadius: size / 2, backgroundColor: background },
              ]}>
              <Icon size={size === 40 ? 18 : 16} color={foreground} strokeWidth={2} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
  chipWrap: {
    alignItems: 'center',
  },
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
