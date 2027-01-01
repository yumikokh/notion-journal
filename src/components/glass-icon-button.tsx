import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from './themed-text';

/** Liquid glass needs iOS 26+; older systems get solid-color fallbacks. */
const glassOk = isLiquidGlassAvailable();

/** What the system uses for the buttons in a navigation bar. */
export const GLASS_BUTTON_SIZE = 44;

type IconAction = {
  icon: LucideIcon;
  /** Read out, since there are no words to see. */
  label: string;
  onPress: () => void;
  /** Shows a spinner in place of the icon and blocks presses. */
  busy?: boolean;
  disabled?: boolean;
};

/** A round button floating over the content: back, close and the like. */
export function GlassIconButton({
  onDark = false,
  style,
  ...action
}: IconAction & {
  /** For a button over a photo, whatever the phone is set to. */
  onDark?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme(onDark ? 'dark' : undefined);
  return (
    <GlassView
      glassEffectStyle="regular"
      isInteractive
      colorScheme={onDark ? 'dark' : 'auto'}
      pointerEvents={action.disabled || action.busy ? 'none' : 'auto'}
      style={[
        styles.round,
        !glassOk && { backgroundColor: theme.backgroundSelected },
        style,
      ]}>
      <IconPress {...action} color={theme.text} />
    </GlassView>
  );
}

/** A word instead of an icon, next to those. */
export function GlassTextButton({
  label,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <GlassView
      glassEffectStyle="regular"
      isInteractive
      style={[styles.capsule, !glassOk && { backgroundColor: theme.backgroundSelected }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [styles.word, { opacity: pressed ? 0.6 : 1 }]}>
        <ThemedText type="smallBold">{label}</ThemedText>
      </Pressable>
    </GlassView>
  );
}

/** Related buttons sharing one piece of glass, as in a navigation bar. */
export function GlassIconGroup({ actions }: { actions: IconAction[] }) {
  const theme = useTheme();
  return (
    <GlassView
      glassEffectStyle="regular"
      isInteractive
      style={[styles.capsule, styles.group, !glassOk && { backgroundColor: theme.backgroundSelected }]}>
      {actions.map((action) => (
        <IconPress key={action.label} {...action} color={theme.text} />
      ))}
    </GlassView>
  );
}

function IconPress({
  icon: Icon,
  label,
  onPress,
  busy = false,
  disabled = false,
  color,
}: IconAction & { color: string }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      style={({ pressed }) => [
        styles.press,
        { opacity: disabled ? 0.3 : pressed ? 0.6 : 1 },
      ]}>
      {busy ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        <Icon size={20} color={color} strokeWidth={2} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: {
    width: GLASS_BUTTON_SIZE,
    height: GLASS_BUTTON_SIZE,
    borderRadius: GLASS_BUTTON_SIZE / 2,
  },
  capsule: {
    height: GLASS_BUTTON_SIZE,
    borderRadius: GLASS_BUTTON_SIZE / 2,
  },
  group: {
    flexDirection: 'row',
    paddingHorizontal: 2,
  },
  word: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  press: {
    width: GLASS_BUTTON_SIZE,
    height: GLASS_BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
