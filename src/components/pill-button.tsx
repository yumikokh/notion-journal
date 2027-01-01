import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { LucideIcon } from 'lucide-react-native';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useSoftFill, useTheme } from '@/hooks/use-theme';

import { ThemedText } from './themed-text';

/** Liquid glass needs iOS 26+; older systems get solid-color fallbacks. */
const glassOk = isLiquidGlassAvailable();

type PillButtonProps = {
  label: string;
  onPress: () => void;
  /** The one thing to do here, something else to do, or a quiet way out. */
  variant?: 'primary' | 'secondary' | 'plain';
  /** `small` is for the end of a row or inside a card. */
  size?: 'large' | 'small';
  icon?: LucideIcon;
  destructive?: boolean;
  disabled?: boolean;
  /** Shows a spinner in place of the icon and blocks presses. */
  busy?: boolean;
  /** For a button on a dark ground, whatever the phone is set to. */
  onDark?: boolean;
  /** For a button on glass already: glass doesn't go on glass. */
  onGlass?: boolean;
  /** When the label alone doesn't say what it acts on. */
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'link';
  style?: StyleProp<ViewStyle>;
};

/**
 * Every button with words on it. Large ones are glass. Small ones sit on
 * cards, where the system fills buttons with a plain color instead: glass is
 * for what floats above the content, not for what is in it.
 */
export function PillButton({
  label,
  onPress,
  variant = 'primary',
  size = 'large',
  icon: Icon,
  destructive = false,
  disabled = false,
  busy = false,
  onDark = false,
  onGlass = false,
  accessibilityLabel,
  accessibilityRole = 'button',
  style,
}: PillButtonProps) {
  const scheme = onDark ? 'dark' : undefined;
  const theme = useTheme(scheme);
  const softFill = useSoftFill(scheme);
  const small = size === 'small';
  const filled = variant === 'primary' && !disabled;
  const inactive = disabled || busy;
  const usual = filled ? theme.background : theme.text;
  const color = disabled ? theme.textSecondary : destructive ? theme.danger : usual;
  const background = { backgroundColor: filled ? theme.text : softFill };
  const shape = [small ? styles.small : styles.large, style];

  const content = (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      hitSlop={small ? 6 : 0}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: inactive, busy }}
      style={({ pressed }) => [
        styles.content,
        small ? styles.smallContent : styles.largeContent,
        // Only what is on the glass may fade; glass itself stops rendering.
        { opacity: disabled ? 0.5 : pressed ? 0.6 : 1 },
      ]}>
      {busy ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        Icon && <Icon size={small ? 15 : 18} color={color} strokeWidth={2} />
      )}
      <ThemedText
        type={small ? 'smallBold' : 'default'}
        style={[styles.label, { color }]}
        numberOfLines={1}>
        {label}
      </ThemedText>
    </Pressable>
  );

  if (variant === 'plain') return <View style={shape}>{content}</View>;
  if (small || onGlass) return <View style={[shape, background]}>{content}</View>;
  return (
    <GlassView
      glassEffectStyle="regular"
      colorScheme={onDark ? 'dark' : 'auto'}
      isInteractive
      tintColor={filled ? theme.text : undefined}
      // Or the glass would still give way under a finger.
      pointerEvents={inactive ? 'none' : 'auto'}
      style={[shape, !glassOk && background]}>
      {content}
    </GlassView>
  );
}

const styles = StyleSheet.create({
  large: {
    minHeight: 50,
    borderRadius: 25,
  },
  small: {
    minHeight: 34,
    borderRadius: 17,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  largeContent: {
    minHeight: 50,
    paddingHorizontal: 22,
  },
  smallContent: {
    minHeight: 34,
    paddingHorizontal: 14,
  },
  label: {
    fontWeight: '600',
    flexShrink: 1,
  },
});
