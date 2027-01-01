import { useLocalSearchParams, useRootNavigationState, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenContainer } from '@/components/screen-container';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useJournalRange } from '@/features/journal/use-journal-range';
import { useTheme } from '@/hooks/use-theme';
import { useTodayKey } from '@/hooks/use-today-key';
import { parseDateKey } from '@/lib/date';

import { ReflectionEditor } from '../components/reflection-editor';
import { SavedReflection } from '../components/saved-reflection';
import { WeekInsights } from '../components/week-insights';
import { WeekPicker } from '../components/week-picker';
import { useWeeklyReflection } from '../use-weekly-reflection';
import {
  listRecentWeeks,
  listWeeksSince,
  reachBack,
  relativeWeekLabel,
  type WeekRange,
} from '../week-range';
import { hasSavedReflection } from '../weekly-reflection';

/** Fallback reach when the earliest-entry date is unknown (~2 years). */
const MAX_WEEKS_BACK = 104;

/**
 * Weekly reflection, one week per page — swiped horizontally like the
 * journal list. The range runs from the user's first journal entry to the
 * current week, so the picker's bound is the data itself rather than an
 * arbitrary window.
 */
export function ReflectScreen() {
  const todayKey = useTodayKey();
  const today = useMemo(() => parseDateKey(todayKey), [todayKey]);

  // Resolve the range before mounting the pager — its page indices must not
  // shift underneath the FlatList once rendered.
  const journalRange = useJournalRange();
  const { week } = useLocalSearchParams<{ week?: string }>();
  // Kept after the pager has cleared it from the URL, or the weeks would
  // shrink back under it.
  const [asked, setAsked] = useState(week);
  if (week && week !== asked) setAsked(week);
  /** Oldest → newest; the last entry is the current week. */
  const weeks = useMemo(
    () =>
      reachBack(
        journalRange.data
          ? listWeeksSince(journalRange.data, today)
          : listRecentWeeks(today, MAX_WEEKS_BACK + 1),
        asked,
        today,
      ),
    [journalRange.data, today, asked],
  );

  if (journalRange.isLoading) {
    return (
      <ScreenContainer>
        <View style={styles.empty}>
          <ActivityIndicator />
        </View>
      </ScreenContainer>
    );
  }

  // Keyed by both ends so a late change (backfilled history, a new week
  // starting) remounts the pager instead of shifting indices under it.
  return (
    <ReflectPager
      key={`${weeks[0].start}/${weeks[weeks.length - 1].start}`}
      weeks={weeks}
      today={today}
    />
  );
}

/** The swipeable pager over a fixed, already-resolved list of weeks. */
function ReflectPager({ weeks, today }: { weeks: WeekRange[]; today: Date }) {
  const [pageIndex, setPageIndex] = useState(weeks.length - 1);
  const [pageWidth, setPageWidth] = useState(0);
  const pagerRef = useRef<FlatList<WeekRange>>(null);

  const goTo = useCallback(
    (index: number, animated: boolean) => {
      const clamped = Math.max(0, Math.min(weeks.length - 1, index));
      setPageIndex(clamped);
      pagerRef.current?.scrollToIndex({ index: clamped, animated });
    },
    [weeks.length],
  );

  // `/reflect?week=YYYY-MM-DD` (the Monday), from a search result. Taken over
  // into the pager and then cleared, as the calendar does with its `date`.
  const { week } = useLocalSearchParams<{ week?: string }>();
  const router = useRouter();
  const navReady = Boolean(useRootNavigationState()?.key);
  useEffect(() => {
    if (!navReady || !week) return;
    const index = weeks.findIndex(({ start }) => start === week);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL is the external system here.
    if (index >= 0) goTo(index, false);
    router.setParams({ week: undefined });
  }, [navReady, week, weeks, goTo, router]);

  // Keep the header in sync when the user swipes instead of using buttons.
  const onMomentumScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (pageWidth <= 0) return;
      const index = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
      setPageIndex(Math.max(0, Math.min(weeks.length - 1, index)));
    },
    [pageWidth, weeks.length],
  );

  const renderPage = useCallback(
    ({ item, index }: { item: WeekRange; index: number }) => (
      <WeekPage range={item} today={today} width={pageWidth} active={index === pageIndex} />
    ),
    [today, pageWidth, pageIndex],
  );

  return (
    // Custom shell without horizontal padding: the pager must span the full
    // screen width so pages flip edge-to-edge; each page carries its own
    // inner padding instead.
    <ThemedView style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <WeekPicker weeks={weeks} index={pageIndex} today={today} onSelect={goTo} />
        </View>

        <View
          style={styles.pagerContainer}
          onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}>
          {pageWidth > 0 && (
            <FlatList
              ref={pagerRef}
              horizontal
              pagingEnabled
              data={weeks}
              keyExtractor={(w) => w.start}
              renderItem={renderPage}
              keyboardShouldPersistTaps="handled"
              getItemLayout={(_, index) => ({
                length: pageWidth,
                offset: pageWidth * index,
                index,
              })}
              initialScrollIndex={pageIndex}
              onMomentumScrollEnd={onMomentumScrollEnd}
              showsHorizontalScrollIndicator={false}
              initialNumToRender={1}
              maxToRenderPerBatch={2}
              windowSize={3}
            />
          )}
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

type WeekPageProps = {
  range: WeekRange;
  today: Date;
  width: number;
  /** Whether this is the page on screen. */
  active: boolean;
};

/** One swipeable page: a week's reflection, saved or still to be written. */
function WeekPage({ range, today, width, active }: WeekPageProps) {
  const theme = useTheme();
  // The shell's SafeAreaView only covers the top edge (the pager spans the
  // full width/height), so the scroll content must clear the floating tab
  // bar itself: on a tab, the bottom inset includes it.
  const insets = useSafeAreaInsets();
  const { reflection, pending, query } = useWeeklyReflection(range);
  const [editing, setEditing] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const isSaved = pending !== null || hasSavedReflection(reflection);

  return (
    <View style={{ width }}>
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + Spacing.four },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => void query.refetch()}
            tintColor={theme.textSecondary}
          />
        }>
        {query.isLoading && !pending ? (
          <View style={styles.center}>
            <ActivityIndicator color={theme.text} />
          </View>
        ) : isSaved && !editing ? (
          <SavedReflection
            reflection={reflection}
            unsent={Boolean(pending?.error)}
            onEdit={() => setEditing(true)}
          />
        ) : (
          <ReflectionEditor
            range={range}
            saved={reflection}
            canSave={query.data !== undefined}
            isCurrentWeek={relativeWeekLabel(range, today) === '今週'}
            active={active}
            cancellable={isSaved}
            onDone={() => {
              setEditing(false);
              // The result is shorter than the form, so stay at its top.
              scrollRef.current?.scrollTo({ y: 0, animated: false });
            }}
          />
        )}

        {/* The week's raw data sits underneath as its evidence. */}
        <WeekInsights range={range} today={today} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
  },
  pagerContainer: {
    flex: 1,
  },
  scroll: {
    paddingTop: Spacing.two,
    gap: Spacing.four,
    // Page-local padding — the pager itself spans the full screen width.
    // (Bottom padding is added inline from the safe-area insets.)
    paddingHorizontal: Spacing.four,
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  center: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.five,
  },
});
