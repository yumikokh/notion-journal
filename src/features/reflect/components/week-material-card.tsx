import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { FeelingEmoji } from '@/features/journal/components/feeling-emoji';
import { useTheme } from '@/hooks/use-theme';

import type { WeekSummary } from '../week-material';

type Props = {
  title: string;
  summary: WeekSummary;
  doneTasks: number | null;
  eventCount: number | null;
};

/** The week at a glance, shown above the fields to jog the memory. */
export function WeekMaterialCard({ title, summary, doneTasks, eventCount }: Props) {
  const theme = useTheme();
  const stats = [
    { label: '記録', value: `${summary.recordedDays}日` },
    { label: '投稿', value: String(summary.posts) },
    ...(doneTasks === null ? [] : [{ label: '完了タスク', value: String(doneTasks) }]),
    ...(eventCount === null ? [] : [{ label: '予定', value: String(eventCount) }]),
  ];
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText style={styles.title} themeColor="textSecondary">
        {title}
      </ThemedText>
      <View style={styles.stats}>
        {stats.map(({ label, value }) => (
          <View
            key={label}
            style={styles.stat}
            accessible
            accessibilityLabel={`${label} ${value}`}>
            <ThemedText style={styles.value}>{value}</ThemedText>
            <ThemedText style={styles.statLabel} themeColor="textSecondary">
              {label}
            </ThemedText>
          </View>
        ))}
      </View>
      {summary.feelings.length > 0 && (
        <View style={styles.feelings}>
          {summary.feelings.map(({ feeling, count }) => (
            <View key={feeling} style={styles.feeling}>
              <FeelingEmoji feeling={feeling} />
              <ThemedText style={styles.count} themeColor="textSecondary">
                ×{count}
              </ThemedText>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.card,
    borderCurve: 'continuous',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
  },
  title: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  stats: {
    flexDirection: 'row',
  },
  stat: {
    flex: 1,
    gap: 2,
  },
  value: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '600',
  },
  statLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
  feelings: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  feeling: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  count: {
    fontSize: 12,
    lineHeight: 16,
  },
});
