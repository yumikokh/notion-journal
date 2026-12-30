import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from './themed-text';

type PillButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'filled' | 'outlined';
  icon?: LucideIcon;
  disabled?: boolean;
  /** Shows a spinner in place of the icon and blocks presses. */
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Full-height rounded action button, solid for the main action. */
export function PillButton({
  label,
  onPress,
  variant = 'filled',
  icon: Icon,
  disabled = false,
  busy = false,
  style,
}: PillButtonProps) {
  const theme = useTheme();
  const filled = variant === 'filled';
  const color = filled ? theme.background : theme.text;
  const inactive = disabled || busy;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy }}
      style={({ pressed }) => [
        styles.button,
        { borderColor: theme.text, backgroundColor: filled ? theme.text : 'transparent' },
        { opacity: disabled ? 0.3 : pressed ? 0.7 : 1 },
        style,
      ]}>
      {busy ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        Icon && <Icon size={16} color={color} strokeWidth={2} />
      )}
      <ThemedText style={[styles.label, { color }]} numberOfLines={1}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 52,
    paddingHorizontal: 24,
    borderRadius: 999,
    borderWidth: 1,
  },
  label: {
    fontWeight: '700',
    flexShrink: 1,
  },
});
