import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';

import { REFLECTION_FIELD_COLORS } from '../field-colors';
import { REFLECTION_FIELD_LABELS, type ReflectionFieldKey } from '../weekly-reflection';

export function FieldLabel({ field }: { field: ReflectionFieldKey }) {
  return (
    <View style={[styles.label, { backgroundColor: REFLECTION_FIELD_COLORS[field] }]}>
      <ThemedText style={styles.text}>{REFLECTION_FIELD_LABELS[field]}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  text: {
    color: '#FFFFFF',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
});
