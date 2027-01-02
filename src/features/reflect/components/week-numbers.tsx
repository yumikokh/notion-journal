import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';

import type { WeekFacts } from '../week-facts';
import { Section } from './section';

type Props = { title: string; facts: WeekFacts; doneTasks: number };

/** What the week can be proud of in numbers; what there was none of is left out. */
export function WeekNumbers({ title, facts, doneTasks }: Props) {
  const numbers = [
    { label: '記録', count: facts.recordedDays, unit: '日' },
    { label: '投稿', count: facts.posts, unit: '' },
    { label: '写真', count: facts.photos.length, unit: '' },
    { label: '完了タスク', count: doneTasks, unit: '' },
  ].filter(({ count }) => count > 0);
  return (
    <Section title={title}>
      <View style={styles.numbers}>
        {numbers.map(({ label, count, unit }) => (
          <View
            key={label}
            style={styles.number}
            accessible
            accessibilityLabel={`${label} ${count}${unit}`}>
            <ThemedText style={styles.value}>
              {count}
              {unit}
            </ThemedText>
            <ThemedText style={styles.label} themeColor="textSecondary">
              {label}
            </ThemedText>
          </View>
        ))}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  numbers: {
    flexDirection: 'row',
    paddingVertical: 14,
  },
  number: {
    flex: 1,
  },
  value: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '600',
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
  },
});
