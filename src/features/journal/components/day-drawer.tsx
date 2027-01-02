import { Camera, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassIconButton } from '@/components/glass-icon-button';
import { MarkdownView } from '@/components/markdown-view';
import { PillButton } from '@/components/pill-button';
import { SheetKeyboardView } from '@/components/sheet-keyboard-view';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAiAvailability } from '@/features/ai/generate';
import { buildDayCalendarContext } from '@/features/calendar/calendar-context';
import { useDayEvents } from '@/features/calendar/use-day-events';
import { isFeeling } from '@/features/journal/feelings';
import { dayText, useDay, useDoneTasks } from '@/features/journal/use-day';
import { describeError } from '@/features/notion/describe-error';
import { useHabits, useJournalFeatures, useJournalHome } from '@/features/storage/use-journal-home';
import { outbox } from '@/features/outbox/instance';
import { Composer } from '@/features/today/components/composer';
import { DoneTaskList } from '@/features/today/components/done-tasks';
import { Timeline } from '@/features/today/components/timeline';
import { buildTimeline } from '@/features/today/timeline';
import { usePost } from '@/features/today/use-post';
import { useSummarizeDay } from '@/features/today/use-summarize-day';
import { useTheme } from '@/hooks/use-theme';
import { useTodayKey } from '@/hooks/use-today-key';
import { formatDayHeading, parseDateKey } from '@/lib/date';

import { DayCover, useCoverPicker } from './day-cover';
import { DiaryCard } from './diary-card';
import { FeelingEmoji } from './feeling-emoji';
import { HabitChecks } from './habit-checks';

type DayDrawerProps = {
  /** Date key (YYYY-MM-DD) of the day being viewed. `null` closes the drawer. */
  date: string | null;
  onClose: () => void;
};

/** One day from the calendar, as an iOS page sheet. */
export function DayDrawer({ date, onClose }: DayDrawerProps) {
  return (
    <Modal
      visible={date !== null}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      {date !== null && <DayDrawerContent date={date} onClose={onClose} />}
    </Modal>
  );
}

/**
 * A day read back: its summary, habits, finished tasks and timeline. What
 * can be changed here is changed in place and sent on its own; the page's
 * text is only ever added to.
 */
export function DayDrawerContent({ date, onClose }: { date: string; onClose: () => void }) {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  const features = useJournalFeatures();
  const inNotion = useJournalHome() === 'notion';
  const habits = useHabits();
  const { entry, posts, rest, query } = useDay(date);
  const tasks = useDoneTasks(date, entry.taskIds);
  const events = useDayEvents(date).data ?? [];
  const timeline = buildTimeline(posts, events);
  const post = usePost(date);
  const cover = useCoverPicker(date);
  const summarize = useSummarizeDay(date);
  const canSummarize = useAiAvailability() === 'available';
  const [adding, setAdding] = useState(false);

  const written = dayText({ posts, rest });
  const runSummary = () => {
    const run = () =>
      summarize.mutate({
        bodyText: written,
        calendarContext: buildDayCalendarContext(events) || undefined,
      });
    if (entry.diary.trim() === '') return run();
    Alert.alert('DIARYをまとめ直す', 'いまの文章を、新しいまとめで置き換えます。', [
      { text: 'キャンセル', style: 'cancel' },
      { text: '置き換える', style: 'destructive', onPress: run },
    ]);
  };

  const isThisYear = date.slice(0, 4) === useTodayKey().slice(0, 4);
  const pageId = inNotion ? entry.notionPageId : null;
  return (
    <ThemedView style={styles.flex}>
      <SheetKeyboardView>
        <View style={[styles.topBar, { borderBottomColor: theme.backgroundElement }]}>
          <View style={styles.titleRow}>
            {entry.icon?.type === 'emoji' && (
              <ThemedText style={styles.titleIcon}>{entry.icon.emoji}</ThemedText>
            )}
            <View style={styles.titleTexts}>
              {!isThisYear && (
                <ThemedText type="small" themeColor="textSecondary" style={styles.year}>
                  {date.slice(0, 4)}年
                </ThemedText>
              )}
              <ThemedText style={styles.title} numberOfLines={1}>
                {formatDayHeading(parseDateKey(date))}
              </ThemedText>
            </View>
            {isFeeling(entry.feeling) && (
              // Beside the date, not the year above it.
              <View style={styles.titleFeeling}>
                <FeelingEmoji feeling={entry.feeling} size={22} lineHeight={32} />
              </View>
            )}
            {query.isFetching && (
              <ActivityIndicator size="small" color={theme.textSecondary} />
            )}
          </View>
          {!entry.coverUrl && !cover.uploading && (
            <GlassIconButton icon={Camera} label="カバー写真を選ぶ" onPress={cover.browse} />
          )}
          <GlassIconButton icon={X} label="閉じる" onPress={onClose} />
        </View>

        <ScrollView
          // Runs on to the sheet's own edge, unless the composer is below it.
          style={!adding && { marginBottom: -bottom }}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: 28 + (adding ? 0 : bottom) },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}>
          <DayCover entry={entry} loaded={query.data !== undefined} picker={cover} />

          {query.error && !query.data && (
            <ThemedText type="small" themeColor="textSecondary">
              {inNotion ? 'Notionから読み込めませんでした。' : '記録を読み込めませんでした。'}
            </ThemedText>
          )}

          {features.diary && (
            <DiaryCard
              date={date}
              value={entry.diary}
              summarize={
                canSummarize
                  ? { ready: written !== '', busy: summarize.isPending, run: runSummary }
                  : undefined
              }
            />
          )}
          {summarize.error && (
            <ThemedText type="small" style={{ color: theme.danger }} selectable>
              まとめられませんでした: {describeError(summarize.error)}
            </ThemedText>
          )}

          {habits.length > 0 && (
            <HabitChecks
              size={40}
              habits={habits}
              value={entry.habits}
              onToggle={(key, checked) =>
                void outbox.patchDay(date, { habits: { [key]: checked } })
              }
            />
          )}

          {tasks.length > 0 && (
            <View style={styles.section}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                やったこと
              </ThemedText>
              <DoneTaskList tasks={tasks} />
            </View>
          )}

          {timeline.length > 0 && (
            <View>
              <ThemedText type="smallBold" themeColor="textSecondary">
                タイムライン
              </ThemedText>
              <Timeline date={date} items={timeline} />
            </View>
          )}

          {rest.trim() !== '' && (
            <View style={styles.section}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                本文
              </ThemedText>
              <MarkdownView>{rest}</MarkdownView>
            </View>
          )}

          {!adding && (
            <PillButton
              variant="secondary"
              icon={Plus}
              label="この日に追記"
              onPress={() => setAdding(true)}
            />
          )}
          {pageId && (
            <PillButton
              size="small"
              variant="plain"
              accessibilityRole="link"
              label="Notion で開く"
              onPress={() =>
                void Linking.openURL(`https://www.notion.so/${pageId.replace(/-/g, '')}`)
              }
            />
          )}
        </ScrollView>

        {adding && (
          <Composer
            autoFocus
            showFeelings={features.feelings}
            placeholder="この日のことを書き足す"
            onSubmit={(input) => {
              post(input);
              setAdding(false);
            }}
          />
        )}
      </SheetKeyboardView>
      {cover.modal}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingTop: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  titleIcon: {
    fontSize: 20,
    lineHeight: 32,
  },
  titleFeeling: {
    alignSelf: 'flex-end',
  },
  titleTexts: {
    flexShrink: 1,
  },
  year: {
    lineHeight: 16,
  },
  title: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: Spacing.four,
    paddingTop: 20,
    gap: 20,
  },
  section: {
    gap: 6,
  },
});
