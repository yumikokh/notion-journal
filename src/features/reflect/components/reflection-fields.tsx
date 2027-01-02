import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { REFLECTION_FIELD_KEYS, hasAnyField, type ReflectionFields } from '../weekly-reflection';
import { FieldLabel } from './field-label';

/** What the user once wrote about a week, to be read only. */
export function ReflectionFieldList({
  title,
  fields,
}: {
  title?: string;
  fields: ReflectionFields;
}) {
  const theme = useTheme();
  if (!hasAnyField(fields)) return null;
  return (
    <View style={styles.list}>
      {title && <ThemedText type="smallBold">{title}</ThemedText>}
      {REFLECTION_FIELD_KEYS.filter((key) => fields[key].trim() !== '').map((key) => (
        <View key={key} style={styles.field}>
          <FieldLabel field={key} />
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText selectable>{fields[key]}</ThemedText>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 16,
  },
  field: {
    gap: 8,
  },
  card: {
    padding: 16,
    borderRadius: Radius.card,
    borderCurve: 'continuous',
  },
});
