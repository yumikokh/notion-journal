import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Width of the transparent strip that carries the bubble. Yoga clamps an
 * absolutely-positioned child's measured width to its parent, so a bubble
 * rendered inside a 36pt chip would truncate after one character — the strip
 * is explicitly wider (room for ~20 characters) and centers the pill within
 * itself.
 */
const WRAP_W = 260;

type LabelBubbleProps = {
  label: string;
  /** Size of the control the bubble floats above, to center on it. */
  anchorWidth: number;
  anchorHeight: number;
};

/**
 * Small floating label shown above a compact control while it is pressed.
 * Render it inside the anchor view; it is absolutely positioned and ignores
 * touches, so it never affects layout or interaction.
 */
export function LabelBubble({ label, anchorWidth, anchorHeight }: LabelBubbleProps) {
  const theme = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[
        styles.wrap,
        { bottom: anchorHeight + Spacing.one, left: (anchorWidth - WRAP_W) / 2 },
      ]}>
      <View style={[styles.bubble, { backgroundColor: theme.text }]}>
        <ThemedText
          type="small"
          style={[styles.text, { color: theme.background }]}
          numberOfLines={1}>
          {label}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    width: WRAP_W,
    alignItems: 'center',
    zIndex: 1,
  },
  bubble: {
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.two,
    paddingVertical: 3,
  },
  text: {
    fontSize: 12,
    lineHeight: 16,
  },
});
