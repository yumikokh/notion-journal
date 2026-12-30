import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FEELING_LABELS, type Feeling } from '@/features/journal/feelings';
import { useFeelingColors } from '@/features/journal/use-feeling-colors';

/** A mood as Notion shows it: a small tinted tag. */
export function FeelingChip({ feeling }: { feeling: Feeling }) {
  const color = useFeelingColors()(feeling);
  return (
    <View
      accessible
      accessibilityLabel={`気分: ${FEELING_LABELS[feeling]}`}
      style={[styles.chip, { backgroundColor: color.background }]}>
      <ThemedText style={[styles.text, { color: color.text }]}>{feeling}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  text: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
});
