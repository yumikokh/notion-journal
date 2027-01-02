import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import type { CalendarViewMode } from '@/features/journal/calendar-prefs';
import { FEELING_EMOJI } from '@/features/journal/feelings';
import { habitIcon } from '@/features/journal/habit-icons';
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
      <View style={styles.header}>
        <ThemedText style={[styles.date, { color: ink }]}>12</ThemedText>
        {habits.slice(0, 2).map((name) => {
          const Icon = habitIcon(name);
          return (
            <View key={name} style={styles.habit}>
              <Icon size="100%" color={ink} strokeWidth={2.2} />
            </View>
          );
        })}
      </View>
      {mode.showDiary ? (
        <View style={styles.diary}>
          {LINE_WIDTHS.map((width, i) => (
            <View key={width} style={styles.lineRow}>
              {i === 0 && mode.showMark && (
                <ThemedText style={styles.inlineFeeling}>{FEELING}</ThemedText>
              )}
              <View
                style={[
                  styles.line,
                  i > 0 && { maxWidth: width },
                  { backgroundColor: ink, opacity: mode.showCover ? 0.9 : 0.35 },
                ]}
              />
            </View>
          ))}
        </View>
      ) : (
        mode.showMark && (
          <View style={mode.showCover ? styles.feelingOverCover : styles.feelingAlone}>
            <ThemedText style={mode.showCover ? styles.smallFeeling : styles.largeFeeling}>
              {FEELING}
            </ThemedText>
          </View>
        )
      )}
    </View>
  );
}

const FEELING = FEELING_EMOJI['(^^)'];
const LINE_WIDTHS = ['100%', '94%', '86%', '58%'] as const;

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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  date: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
  },
  habit: {
    // Both of them fit beside the date on the smallest card as well.
    flex: 1,
    maxWidth: 11,
    aspectRatio: 1,
  },
  diary: {
    flex: 1,
    justifyContent: 'flex-end',
    gap: 5,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  line: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  inlineFeeling: {
    fontSize: 10,
    lineHeight: 14,
    // Takes no more height than the line beside it.
    marginVertical: -5,
  },
  feelingAlone: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  largeFeeling: {
    fontSize: 22,
    lineHeight: 28,
  },
  feelingOverCover: {
    position: 'absolute',
    right: 6,
    bottom: 5,
  },
  smallFeeling: {
    fontSize: 13,
    lineHeight: 17,
  },
});
