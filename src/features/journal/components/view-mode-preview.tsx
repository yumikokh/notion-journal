import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import type { CalendarViewMode } from '@/features/journal/calendar-prefs';
import { habitIcon } from '@/features/journal/habit-icons';
import { notionChipColor } from '@/features/notion/colors';
import { useTheme } from '@/hooks/use-theme';

const SKY = { light: ['#BFD7E8', '#F4DCC6'], dark: ['#4B6480', '#B28470'] } as const;

type ViewModePreviewProps = {
  mode: CalendarViewMode;
  /** Names of the habits the mode shows. */
  habits: string[];
  scheme: 'light' | 'dark';
};

/** A day of the calendar in small, laid out as the mode would show it. */
export function ViewModePreview({ mode, habits, scheme }: ViewModePreviewProps) {
  const theme = useTheme();
  const ink = mode.showCover ? '#ffffff' : theme.text;
  const [sky, horizon] = SKY[scheme];
  return (
    <View style={[styles.day, { backgroundColor: theme.background }]}>
      {mode.showCover && (
        <View
          style={[
            StyleSheet.absoluteFill,
            { experimental_backgroundImage: `linear-gradient(to bottom, ${sky}, ${horizon})` },
          ]}>
          <View style={styles.sun} />
          <View style={[styles.hill, styles.farHill]} />
          <View style={[styles.hill, styles.nearHill]} />
        </View>
      )}
      <ThemedText style={[styles.date, { color: ink }]}>12</ThemedText>
      {mode.showMark && (
        <View style={[styles.feeling, { backgroundColor: notionChipColor('pink', scheme).text }]} />
      )}
      <View style={styles.content}>
        {habits.length > 0 && (
          <View style={styles.habits}>
            {habits.slice(0, 3).map((name) => {
              const Icon = habitIcon(name);
              return (
                <View key={name} style={styles.habit}>
                  <Icon size="100%" color={ink} strokeWidth={2.2} />
                </View>
              );
            })}
          </View>
        )}
        {mode.showDiary &&
          LINE_WIDTHS.map((width) => (
            <View
              key={width}
              style={[
                styles.line,
                { width, backgroundColor: ink, opacity: mode.showCover ? 0.9 : 0.35 },
              ]}
            />
          ))}
      </View>
    </View>
  );
}

const LINE_WIDTHS = ['100%', '86%', '58%'] as const;

const styles = StyleSheet.create({
  day: {
    aspectRatio: 0.8,
    borderRadius: 13,
    borderCurve: 'continuous',
    overflow: 'hidden',
    padding: 8,
  },
  sun: {
    position: 'absolute',
    // Clear of the date, the feeling and the diary.
    top: '34%',
    left: '45%',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  hill: {
    position: 'absolute',
    aspectRatio: 1,
    borderRadius: 200,
  },
  farHill: {
    width: '130%',
    top: '62%',
    left: '20%',
    backgroundColor: '#8FA890',
  },
  nearHill: {
    width: '150%',
    top: '72%',
    right: '15%',
    backgroundColor: '#66866F',
  },
  date: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
  },
  feeling: {
    position: 'absolute',
    top: 11,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  content: {
    flex: 1,
    justifyContent: 'flex-end',
    gap: 5,
  },
  habits: {
    flexDirection: 'row',
    gap: 3,
  },
  habit: {
    // Three of them fit the smallest card as well.
    flex: 1,
    maxWidth: 13,
    aspectRatio: 1,
  },
  line: {
    height: 4,
    borderRadius: 2,
  },
});
