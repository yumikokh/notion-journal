import { Image } from 'expo-image';
import { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import type { MonthCell } from '@/features/journal/build-month-grid';
import type { CalendarViewMode } from '@/features/journal/calendar-prefs';
import { coverImageSource } from '@/features/journal/cover-image';
import {
  DATE_HEIGHT,
  DATE_WIDTH,
  DIARY_LINE_HEIGHT,
  DIARY_PADDING_TOP,
  HABIT_SLOT,
  diaryLines,
} from '@/features/journal/day-cell-layout';
import { FEELING_EMOJI, isFeeling } from '@/features/journal/feelings';
import { habitIcon } from '@/features/journal/habit-icons';
import { useMonthEntries } from '@/features/journal/use-month-entries';
import { notionChipColor } from '@/features/notion/colors';
import type { MonthEntry } from '@/features/notion/types';
import { useTheme } from '@/hooks/use-theme';
import { getJapaneseHoliday } from '@/lib/holidays';

/**
 * Fixed vertical metrics for one month section. The screen's FlatList
 * computes `getItemLayout` from these + the measured cell height, so any
 * change here must keep `monthSectionHeight` in sync with what actually
 * renders (heights are set explicitly below — nothing may grow content).
 */
export const MONTH_HEADER_HEIGHT = 44;
export const MONTH_BOTTOM_GAP = 12;

export function monthSectionHeight(weeksCount: number, cellHeight: number): number {
  return MONTH_HEADER_HEIGHT + weeksCount * cellHeight + MONTH_BOTTOM_GAP;
}

type MonthSectionProps = {
  year: number;
  /** 0-indexed month to match the JavaScript Date constructor. */
  month: number;
  weeks: MonthCell[][];
  cellWidth: number;
  cellHeight: number;
  mode: CalendarViewMode;
  todayKey: string;
  scheme: 'light' | 'dark';
  onDayPress: (dateKey: string) => void;
};

/**
 * One month inside the continuous vertical calendar: a small month label
 * followed by the month's week rows. Fetches its own entries so months
 * load lazily as they scroll into the FlatList render window.
 */
export const MonthSection = memo(function MonthSection({
  year,
  month,
  weeks,
  cellWidth,
  cellHeight,
  mode,
  todayKey,
  scheme,
  onDayPress,
}: MonthSectionProps) {
  const theme = useTheme();
  const yearMonth = `${year}-${String(month + 1).padStart(2, '0')}`;
  const entries = useMonthEntries(yearMonth);

  const entryByDate = new Map<string, MonthEntry>();
  entries.data?.forEach((e) => entryByDate.set(e.date, e));

  return (
    <View style={{ height: monthSectionHeight(weeks.length, cellHeight) }}>
      <View style={styles.monthHeader}>
        {/* Quieter than the screen's fixed header (which tracks the visible
            month) so the two don't read as a duplicated title. */}
        <ThemedText type="smallBold" themeColor="textSecondary">
          {year}年{month + 1}月
        </ThemedText>
        {entries.isLoading && (
          <ActivityIndicator size="small" color={theme.textSecondary} />
        )}
        {entries.error && !entries.data && (
          <Pressable onPress={() => entries.refetch()} accessibilityLabel="再読み込み">
            <ThemedText type="small" style={{ color: theme.danger }}>
              読み込めませんでした（タップで再試行）
            </ThemedText>
          </Pressable>
        )}
      </View>
      {weeks.map((week) => (
        <View key={week[0].dateKey} style={styles.weekRow}>
          {week.map((cell) =>
            cell.inMonth ? (
              <DayCell
                key={cell.dateKey}
                cell={cell}
                entry={entryByDate.get(cell.dateKey) ?? null}
                isToday={cell.dateKey === todayKey}
                cellWidth={cellWidth}
                cellHeight={cellHeight}
                mode={mode}
                scheme={scheme}
                onPress={onDayPress}
              />
            ) : (
              // Adjacent-month day: rendered blank — the neighboring month
              // section owns it, so repeating it here would read as a duplicate.
              <View key={cell.dateKey} style={{ width: cellWidth, height: cellHeight }} />
            ),
          )}
        </View>
      ))}
    </View>
  );
});

type DayCellProps = {
  cell: MonthCell;
  entry: MonthEntry | null;
  isToday: boolean;
  cellWidth: number;
  cellHeight: number;
  mode: CalendarViewMode;
  scheme: 'light' | 'dark';
  onPress: (dateKey: string) => void;
};

function DayCell({
  cell,
  entry,
  isToday,
  cellWidth,
  cellHeight,
  mode,
  scheme,
  onPress,
}: DayCellProps) {
  const theme = useTheme();
  const dayOfWeek = cell.date.getDay();
  const isHoliday = getJapaneseHoliday(cell.date) !== null;
  const cover = mode.showCover && entry?.coverUrl ? entry.coverUrl : null;
  const habits = shownHabits(entry, mode);
  const mark = mode.showMark ? dayMark(entry, scheme) : null;
  const diary = mode.showDiary ? (entry?.diary ?? '').trim() : '';
  const pageImage =
    mode.showMark && !mark && entry?.icon?.type === 'external' ? entry.icon.url : null;

  const dateColor = cover
    ? '#ffffff'
    : isHoliday || dayOfWeek === 0
      ? theme.holiday
      : dayOfWeek === 6
        ? theme.saturday
        : theme.text;

  return (
    <Pressable
      onPress={() => onPress(cell.dateKey)}
      accessibilityRole="button"
      accessibilityLabel={`${cell.date.getMonth() + 1}月${cell.date.getDate()}日`}
      style={({ pressed }) => [
        { width: cellWidth, height: cellHeight, padding: 1.5 },
        pressed && { opacity: 0.6 },
      ]}>
      <View style={styles.cellInner}>
        {cover && (
          <>
            <Image
              source={coverImageSource(cover)}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={120}
              recyclingKey={cell.dateKey}
            />
            <View style={styles.coverDim} />
          </>
        )}
        {/* The habits start beside the date, and only take more height
            when there are too many of them. */}
        <View style={styles.cellHeader} accessibilityElementsHidden>
          <View style={[styles.dateBadge, isToday && { backgroundColor: theme.accent }]}>
            <ThemedText
              type="small"
              style={[
                styles.dateNumber,
                { color: isToday ? theme.background : dateColor },
                cover && !isToday && styles.dateNumberOverCover,
              ]}>
              {cell.date.getDate()}
            </ThemedText>
          </View>
          {habits.map((name) => {
            const Icon = habitIcon(name);
            return (
              <View key={name} style={styles.habitSlot}>
                <Icon size={11} color={cover ? '#ffffff' : theme.accent} strokeWidth={2} />
              </View>
            );
          })}
          {pageImage && (
            <View style={styles.habitSlot}>
              <Image source={pageImage} style={styles.pageImage} />
            </View>
          )}
        </View>
        {/* The mood opens the diary, as it opens a post. With no diary to
            open it stands by itself: large, or in the corner of a photo. */}
        {mode.showDiary
          ? (mark || diary !== '') && (
              <ThemedText
                numberOfLines={diaryLines(
                  cellWidth,
                  cellHeight,
                  habits.length + (pageImage ? 1 : 0),
                )}
                ellipsizeMode="tail"
                style={[
                  styles.cellDiary,
                  cover ? styles.cellDiaryOverCover : { color: theme.textSecondary },
                ]}>
                {mark && (
                  <ThemedText style={[styles.inlineMark, { color: mark.color }]}>
                    {`${mark.text} `}
                  </ThemedText>
                )}
                {diary}
              </ThemedText>
            )
          : mark && (
              <View style={cover ? styles.markOverCover : styles.markAlone}>
                <ThemedText
                  style={[
                    cover ? styles.markTextOverCover : styles.markTextAlone,
                    { color: mark.color },
                  ]}>
                  {mark.text}
                </ThemedText>
              </View>
            )}
      </View>
    </Pressable>
  );
}

function shownHabits(entry: MonthEntry | null, mode: CalendarViewMode): string[] {
  return Object.entries(entry?.habits ?? {})
    .filter(([name, done]) => done && (mode.habits === 'all' || mode.habits.includes(name)))
    .map(([name]) => name);
}

/**
 * The day's mood. An option the user has of their own in Notion may be any
 * text, so it is a dot in its color; a page without a mood has its icon.
 */
function dayMark(
  entry: MonthEntry | null,
  scheme: 'light' | 'dark',
): { text: string; color?: string } | null {
  if (isFeeling(entry?.feeling)) return { text: FEELING_EMOJI[entry.feeling] };
  if (entry?.feeling) return { text: '●', color: notionChipColor(entry.feelingColor, scheme).text };
  return entry?.icon?.type === 'emoji' ? { text: entry.icon.emoji } : null;
}

const styles = StyleSheet.create({
  monthHeader: {
    height: MONTH_HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    paddingHorizontal: Spacing.one,
    paddingBottom: Spacing.one,
  },
  weekRow: {
    flexDirection: 'row',
  },
  cellInner: {
    flex: 1,
    borderRadius: Radius.sm,
    overflow: 'hidden',
  },
  coverDim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    // Darker at the top, where the date and the habits are in white.
    experimental_backgroundImage:
      'linear-gradient(to bottom, rgba(0,0,0,0.42), rgba(0,0,0,0.14) 45%)',
  },
  cellHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    // See `day-cell-layout`, which counts on these sizes.
    marginTop: 1,
    marginHorizontal: 1,
  },
  dateBadge: {
    width: DATE_WIDTH,
    height: DATE_HEIGHT,
    borderRadius: DATE_HEIGHT / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitSlot: {
    width: HABIT_SLOT,
    height: HABIT_SLOT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageImage: {
    width: 11,
    height: 11,
    borderRadius: 2,
  },
  dateNumber: {
    fontSize: 12,
    lineHeight: 15,
  },
  dateNumberOverCover: {
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowRadius: 2,
    fontWeight: '700',
  },
  cellDiary: {
    fontSize: 9,
    lineHeight: DIARY_LINE_HEIGHT,
    paddingTop: DIARY_PADDING_TOP,
    paddingHorizontal: 3,
  },
  cellDiaryOverCover: {
    color: '#ffffff',
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowRadius: 2,
  },
  inlineMark: {
    fontSize: 10,
    lineHeight: DIARY_LINE_HEIGHT,
  },
  markAlone: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markTextAlone: {
    fontSize: 22,
    lineHeight: 28,
  },
  markOverCover: {
    position: 'absolute',
    right: 3,
    bottom: 2,
  },
  markTextOverCover: {
    fontSize: 13,
    lineHeight: 17,
  },
});
