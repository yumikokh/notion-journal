import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { FeelingEmoji } from '@/features/journal/components/feeling-emoji';
import { formatWeekLabel, getWeekRange } from '@/features/reflect/week-range';
import { useSoftFill, useTheme } from '@/hooks/use-theme';
import { formatFullDay, parseDateKey } from '@/lib/date';

import { excerpt, type SearchableText } from '../find';

function heading({ kind, date }: SearchableText): string {
  const day = parseDateKey(date);
  return kind === 'day'
    ? formatFullDay(day)
    : `${day.getFullYear()}年 ${formatWeekLabel(getWeekRange(day))} のふりかえり`;
}

type ResultRowProps = {
  result: SearchableText;
  terms: string[];
  onPress: (result: SearchableText) => void;
};

/** One day (or week) that was found, with the words where they appear. */
export function ResultRow({ result, terms, onPress }: ResultRowProps) {
  const theme = useTheme();
  const softFill = useSoftFill();
  const parts = useMemo(() => excerpt(result.text, terms), [result.text, terms]);
  return (
    <Pressable
      onPress={() => onPress(result)}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement },
      ]}>
      <View style={styles.heading}>
        <ThemedText type="smallBold">{heading(result)}</ThemedText>
        {result.feeling && <FeelingEmoji feeling={result.feeling} size={16} lineHeight={20} />}
      </View>
      <ThemedText style={styles.excerpt} numberOfLines={4}>
        {parts.map((part, index) =>
          part.hit ? (
            <Text key={index} style={[styles.hit, { backgroundColor: softFill }]}>
              {part.text}
            </Text>
          ) : (
            part.text
          ),
        )}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    borderRadius: Radius.card,
    borderCurve: 'continuous',
    padding: Spacing.three,
    gap: Spacing.one + 2,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  excerpt: {
    fontSize: 15,
    lineHeight: 23,
  },
  hit: {
    fontWeight: '700',
  },
});
