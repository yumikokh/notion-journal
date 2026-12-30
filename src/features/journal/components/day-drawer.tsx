import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Camera, Plus, X, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MarkdownView } from '@/components/markdown-view';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { buildDayCalendarContext } from '@/features/calendar/calendar-context';
import { useDayEvents } from '@/features/calendar/use-day-events';
import { isFeeling } from '@/features/journal/feelings';
import { useDay, useDoneTasks } from '@/features/journal/use-day';
import { useHabits, useNotionMapping } from '@/features/notion/use-notion-connection';
import { outbox } from '@/features/outbox/instance';
import { Composer } from '@/features/today/components/composer';
import { DoneTaskList } from '@/features/today/components/done-tasks';
import { Timeline } from '@/features/today/components/timeline';
import { postsToText } from '@/features/today/post';
import { buildTimeline } from '@/features/today/timeline';
import { usePost } from '@/features/today/use-post';
import { useSummarizeDay } from '@/features/today/use-summarize-day';
import { useTheme } from '@/hooks/use-theme';
import { formatDayHeading, parseDateKey } from '@/lib/date';
import { isSupabaseEnvConfigured } from '@/lib/env';

import { DayCover, useCoverPicker } from './day-cover';
import { DiaryCard } from './diary-card';
import { FeelingChip } from './feeling-chip';
import { HabitChecks } from './habit-checks';

/** Liquid glass needs iOS 26+; older systems get solid-color fallbacks. */
const glassOk = isLiquidGlassAvailable();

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
  const mapping = useNotionMapping()?.daily ?? null;
  const habits = useHabits();
  const { entry, posts, rest, query } = useDay(date);
  const tasks = useDoneTasks(date, entry.taskIds);
  const events = useDayEvents(date).data ?? [];
  const timeline = buildTimeline(posts, events);
  const post = usePost(date);
  const cover = useCoverPicker(date);
  const summarize = useSummarizeDay(date);
  const [adding, setAdding] = useState(false);

  const written = [postsToText(posts), rest].filter((text) => text.trim() !== '').join('\n\n');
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

  const pageId = entry.notionPageId;
  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.topBar, { borderBottomColor: theme.backgroundElement }]}>
            <View style={styles.titleRow}>
              {entry.icon?.type === 'emoji' && (
                <ThemedText style={styles.titleIcon}>{entry.icon.emoji}</ThemedText>
              )}
              <ThemedText style={styles.title} numberOfLines={1}>
                {formatDayHeading(parseDateKey(date))}
              </ThemedText>
              {isFeeling(entry.feeling) && <FeelingChip feeling={entry.feeling} />}
              {query.isFetching && (
                <ActivityIndicator size="small" color={theme.textSecondary} />
              )}
            </View>
            {!entry.coverUrl && !cover.uploading && (
              <RoundButton icon={Camera} label="カバー写真を選ぶ" onPress={cover.pick} />
            )}
            <RoundButton icon={X} label="閉じる" onPress={onClose} />
          </View>

          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            showsVerticalScrollIndicator={false}>
            <DayCover entry={entry} picker={cover} />

            {query.error && !query.data && (
              <ThemedText type="small" themeColor="textSecondary">
                Notionから読み込めませんでした。
              </ThemedText>
            )}

            {mapping?.properties.diary && (
              <DiaryCard
                date={date}
                value={entry.diary}
                summarize={
                  isSupabaseEnvConfigured()
                    ? { ready: written !== '', busy: summarize.isPending, run: runSummary }
                    : undefined
                }
              />
            )}
            {summarize.error && (
              <ThemedText type="small" style={{ color: theme.danger }} selectable>
                まとめられませんでした: {summarize.error.message}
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
                <Timeline items={timeline} />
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
              <Pressable
                onPress={() => setAdding(true)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.add,
                  { borderColor: theme.backgroundSelected, opacity: pressed ? 0.6 : 1 },
                ]}>
                <Plus size={16} color={theme.text} strokeWidth={2} />
                <ThemedText type="small">この日に追記</ThemedText>
              </Pressable>
            )}
            {pageId && (
              <Pressable
                onPress={() =>
                  void Linking.openURL(`https://www.notion.so/${pageId.replace(/-/g, '')}`)
                }
                accessibilityRole="link"
                hitSlop={8}
                style={styles.open}>
                <ThemedText type="small" themeColor="textSecondary">
                  Notion で開く
                </ThemedText>
              </Pressable>
            )}
          </ScrollView>

          {adding && (
            <Composer
              autoFocus
              showFeelings={Boolean(mapping?.properties.feeling)}
              placeholder="この日のことを書き足す"
              onSubmit={(input) => {
                post(input);
                setAdding(false);
              }}
            />
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
      {cover.modal}
    </ThemedView>
  );
}

type RoundButtonProps = { icon: LucideIcon; label: string; onPress: () => void };

function RoundButton({ icon: Icon, label, onPress }: RoundButtonProps) {
  const theme = useTheme();
  return (
    <GlassView
      glassEffectStyle="regular"
      isInteractive
      style={[styles.glass, !glassOk && { backgroundColor: theme.backgroundElement }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={8}
        style={styles.glassInner}>
        <Icon size={16} color={theme.textSecondary} strokeWidth={2} />
      </Pressable>
    </GlassView>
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
  title: {
    flexShrink: 1,
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '700',
  },
  glass: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  glassInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: Spacing.four,
    paddingTop: 20,
    paddingBottom: 28,
    gap: 20,
  },
  section: {
    gap: 6,
  },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderWidth: 1,
    borderRadius: 999,
  },
  open: {
    alignSelf: 'center',
  },
});
