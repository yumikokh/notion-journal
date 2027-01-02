import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { useSoftFill, useTheme } from '@/hooks/use-theme';

import { ThemedText } from './themed-text';

type ChoiceChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** `radio`: one of several. `switch`: on or off by itself. */
  role?: 'radio' | 'switch';
  icon?: LucideIcon;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** One choice as a capsule, filled when chosen. The same wherever there are chips. */
export function ChoiceChip({
  label,
  selected,
  onPress,
  role = 'radio',
  icon: Icon,
  accessibilityLabel = label,
  style,
}: ChoiceChipProps) {
  const theme = useTheme();
  const softFill = useSoftFill();
  const color = selected ? theme.background : theme.text;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole={role}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? theme.text : softFill },
        { opacity: pressed ? 0.7 : 1 },
        style,
      ]}>
      {Icon && <Icon size={15} color={color} strokeWidth={2} />}
      <ThemedText type="smallBold" numberOfLines={1} style={[styles.label, { color }]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
  },
  label: {
    fontWeight: '600',
  },
});
