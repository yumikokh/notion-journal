import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FeelingEmoji } from '@/features/journal/components/feeling-emoji';
import { FEELING_LABELS } from '@/features/journal/feelings';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { weekdayOf } from '@/lib/date';

import { habitColor } from '../habit-color';
import type { WeekDay, WeekFacts, WeekHabit } from '../week-facts';
import { Section } from './section';

/** Seven days of moods and habits, side by side. */
export function WeekTable({ facts: { days, habits } }: { facts: WeekFacts }) {
  const hasMoods = days.some(({ feeling }) => feeling !== null);
  if (!hasMoods && habits.length === 0) return null;
  const title = [hasMoods && '気分', habits.length > 0 && '習慣'].filter(Boolean).join('と');
  return (
    <Section title={title}>
      <View style={styles.table}>
        <View style={styles.row} accessible={false} importantForAccessibility="no-hide-descendants">
          <View style={styles.name} />
          {days.map(({ date }) => (
            <ThemedText key={date} style={[styles.cell, styles.weekday]} themeColor="textSecondary">
              {weekdayOf(date)}
            </ThemedText>
          ))}
          {habits.length > 0 && <View style={styles.count} />}
        </View>
        {hasMoods && <MoodRow days={days} hasCounts={habits.length > 0} />}
        {habits.map((habit, index) => (
          <HabitRow
            key={habit.key}
            habit={habit}
            index={index}
            days={days}
            isFirst={index === 0 && !hasMoods}
          />
        ))}
      </View>
    </Section>
  );
}

function MoodRow({ days, hasCounts }: { days: WeekDay[]; hasCounts: boolean }) {
  const spoken = days
    .flatMap(({ date, feeling }) =>
      feeling ? [`${weekdayOf(date)}曜は${FEELING_LABELS[feeling]}`] : [],
    )
    .join('、');
  return (
    <View style={styles.row} accessible accessibilityLabel={`気分。${spoken}`}>
      <ThemedText style={styles.name}>気分</ThemedText>
      {days.map(({ date, feeling }) => (
        <View key={date} style={styles.cell}>
          {feeling && <FeelingEmoji feeling={feeling} size={20} />}
        </View>
      ))}
      {hasCounts && <View style={styles.count} />}
    </View>
  );
}

type HabitRowProps = { habit: WeekHabit; index: number; days: WeekDay[]; isFirst: boolean };

function HabitRow({ habit: { name, done, count, before }, index, days, isFirst }: HabitRowProps) {
  const theme = useTheme();
  const color = habitColor(index, useColorScheme() === 'dark' ? 'dark' : 'light');
  const spoken = `${name}、${count}日${before === null ? '' : `。先週は${before}日`}`;
  return (
    <View
      accessible
      accessibilityLabel={spoken}
      style={[styles.row, !isFirst && [styles.line, { borderTopColor: theme.backgroundSelected }]]}>
      <ThemedText style={styles.name} numberOfLines={2}>
        {name}
      </ThemedText>
      {days.map(({ date, ahead }, day) => (
        <View key={date} style={styles.cell}>
          {(done[day] || !ahead) && (
            <View
              style={[styles.dot, { backgroundColor: done[day] ? color.text : color.background }]}>
              {done[day] && <Check size={12} color={theme.backgroundElement} strokeWidth={3} />}
            </View>
          )}
        </View>
      ))}
      <View style={styles.count}>
        <ThemedText style={styles.days}>
          <ThemedText style={styles.number}>{count}</ThemedText>日
        </ThemedText>
        {before !== null && (
          <ThemedText style={styles.before} themeColor="textSecondary">
            先週{before}
          </ThemedText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  table: {
    paddingTop: 12,
    paddingBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 42,
  },
  line: {
    borderTopWidth: 1,
  },
  name: {
    width: 76,
    paddingRight: 4,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    textAlign: 'center',
  },
  weekday: {
    fontSize: 13,
    lineHeight: 18,
  },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    width: 48,
    alignItems: 'flex-end',
  },
  days: {
    fontSize: 13,
    lineHeight: 20,
  },
  number: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
  },
  before: {
    fontSize: 12,
    lineHeight: 15,
  },
});
