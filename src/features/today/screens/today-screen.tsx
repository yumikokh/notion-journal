import { useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useDayEvents } from '@/features/calendar/use-day-events';
import { HabitChecks } from '@/features/journal/components/habit-checks';
import { useDay, useDoneTasks } from '@/features/journal/use-day';
import { useHabits, useJournalFeatures, useJournalHome } from '@/features/storage/use-journal-home';
import { OutboxNotice } from '@/features/outbox/components/outbox-notice';
import { outbox } from '@/features/outbox/instance';
import { useTheme } from '@/hooks/use-theme';
import { useTodayKey } from '@/hooks/use-today-key';
import { formatDayHeading, parseDateKey } from '@/lib/date';

import { Composer } from '../components/composer';
import { DoneTasksBar } from '../components/done-tasks';
import { Timeline } from '../components/timeline';
import { buildTimeline } from '../timeline';
import { usePost } from '../use-post';

/**
 * The launch screen: today's timeline with the composer right under it, so
 * writing something down is the first thing the app offers. There is no
 * save button; everything goes through the outbox.
 */
export function TodayScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const todayKey = useTodayKey();
  const scrollRef = useRef<ScrollView>(null);

  const { feelings } = useJournalFeatures();
  const home = useJournalHome();
  const habits = useHabits();
  const { entry, posts, query } = useDay(todayKey);
  const tasks = useDoneTasks(todayKey, entry.taskIds);
  const events = useDayEvents(todayKey);
  const post = usePost(todayKey);
  const timeline = buildTimeline(posts, events.data ?? []);

  // The composer floats over the timeline. It rides on the keyboard, and
  // rests above the tab bar when there is none.
  const [composerHeight, setComposerHeight] = useState(0);
  const keyboard = useAnimatedKeyboard();
  const composerStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.max(keyboard.height.value, insets.bottom) }],
  }));
  /** Lets the last post scroll clear of it. */
  const spacerStyle = useAnimatedStyle(() => ({
    height: composerHeight + Math.max(keyboard.height.value, insets.bottom),
  }));
  // Only a new post glides in. The keyboard changes the length on every
  // frame, and has to be kept up with.
  const posted = useRef(false);

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          // New posts land at the bottom; keep them in view.
          onContentSizeChange={() => {
            scrollRef.current?.scrollToEnd({ animated: posted.current });
            posted.current = false;
          }}
          onLayout={() => scrollRef.current?.scrollToEnd({ animated: false })}
          refreshControl={
            <RefreshControl
              refreshing={false}
              onRefresh={() => {
                void outbox.flush({ retryAll: true });
                void query.refetch();
              }}
              tintColor={theme.textSecondary}
            />
          }>
          <View style={styles.titleRow}>
            <ThemedText style={styles.title}>{formatDayHeading(parseDateKey(todayKey))}</ThemedText>
            {query.isFetching && <ActivityIndicator size="small" color={theme.textSecondary} />}
          </View>

          <OutboxNotice />

          {habits.length > 0 && (
            <View style={styles.habitRow}>
              <View style={styles.flex}>
                <HabitChecks
                  habits={habits}
                  value={entry.habits}
                  onToggle={(key, checked) =>
                    void outbox.patchDay(todayKey, { habits: { [key]: checked } })
                  }
                />
              </View>
              <ThemedText style={styles.habitCount} themeColor="textSecondary">
                習慣 {habits.filter(({ key }) => entry.habits[key]).length}/{habits.length}
              </ThemedText>
            </View>
          )}

          <DoneTasksBar tasks={tasks} />

          {timeline.length > 0 ? (
            <Timeline date={todayKey} items={timeline} />
          ) : query.error ? (
            <ThemedText type="small" themeColor="textSecondary">
              {home === 'device'
                ? '記録を読み込めませんでした。アプリを開き直してみてください。'
                : 'Notionから読み込めませんでした。このまま書けます（つながったら送ります）。'}
            </ThemedText>
          ) : (
            !query.isLoading && (
              <ThemedText type="small" themeColor="textSecondary">
                まだ何もありません。いまの気分をひとことどうぞ。
              </ThemedText>
            )
          )}
          <Animated.View style={spacerStyle} />
        </ScrollView>

        <Animated.View
          style={[styles.composer, composerStyle]}
          onLayout={(event) => setComposerHeight(event.nativeEvent.layout.height)}>
          <Composer
            showFeelings={feelings}
            onSubmit={(input) => {
              posted.current = true;
              post(input);
            }}
          />
        </Animated.View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.four,
    paddingTop: 12,
    gap: 12,
  },
  composer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    fontSize: 28,
    lineHeight: 40,
    fontWeight: '700',
  },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  habitCount: {
    fontSize: 13,
    lineHeight: 18,
  },
});
