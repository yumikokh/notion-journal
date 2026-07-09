import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { LabelBubble } from '@/components/label-bubble';
import { Spacing } from '@/constants/theme';
import { HABITS, type HabitKey } from '@/features/journal/draft';
import { habitIcon } from '@/features/journal/habit-icons';
import { useTheme } from '@/hooks/use-theme';

type HabitChecksProps = {
  value: Record<HabitKey, boolean>;
  onToggle: (key: HabitKey) => void;
};

/**
 * Icon-only habit chips. Tap toggles; long-press shows the habit's name in
 * a small bubble above the chip (released = gone) without toggling — the
 * visual chip stays compact for a dense row of 5+ habits, and the label is
 * still discoverable on touch devices. VoiceOver reads it from
 * `accessibilityLabel` as before.
 */
export function HabitChecks({ value, onToggle }: HabitChecksProps) {
  const theme = useTheme();
  // Which chip is being long-pressed right now (its bubble is showing).
  const [labelFor, setLabelFor] = useState<HabitKey | null>(null);

  return (
    <View style={styles.row}>
      {HABITS.map(({ key, label }) => {
        const on = value[key];
        const Icon = habitIcon(key);
        // Selected chips invert to the theme's high-contrast color
        // (black in light mode, white in dark mode), matching the primary
        // 保存 / AI button styling.
        const bg = on ? theme.text : theme.backgroundElement;
        const fg = on ? theme.background : theme.textSecondary;
        return (
          <View key={key} style={styles.chipWrap}>
            {labelFor === key && (
              <LabelBubble label={label} anchorWidth={36} anchorHeight={36} />
            )}
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel={label}
              accessibilityHint={`${label} の習慣を切り替える`}
              accessibilityState={{ checked: on }}
              onPress={() => onToggle(key)}
              // Long-press = peek the label, never toggle (Pressable skips
              // onPress when onLongPress has fired).
              onLongPress={() => setLabelFor(key)}
              delayLongPress={250}
              onPressOut={() => setLabelFor(null)}
              // hitSlop keeps the 44pt touch target the smaller chip gave up.
              hitSlop={4}
              style={[styles.chip, { backgroundColor: bg }]}>
              <Icon size={16} color={fg} strokeWidth={2} />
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
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
