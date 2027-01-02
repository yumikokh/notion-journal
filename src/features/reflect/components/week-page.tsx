import { useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react-native';
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MarkdownView } from '@/components/markdown-view';
import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { describeError } from '@/features/notion/describe-error';
import { useJournalFeatures, useJournalHome } from '@/features/storage/use-journal-home';
import { useTheme } from '@/hooks/use-theme';
import { toDateKey } from '@/lib/date';
import { queryKeys } from '@/lib/query-keys';

import { useLeftoverDraft } from '../use-reflection-draft';
import { useWeek } from '../use-week';
import { useWeekDigest, type ShownDigest } from '../use-week-digest';
import { useWeeklyReflection } from '../use-weekly-reflection';
import { relativeWeekLabel, type WeekRange } from '../week-range';
import { hasAnyField, splitBody } from '../weekly-reflection';
import { Disclosure } from './disclosure';
import { ReflectionFieldList } from './reflection-fields';
import { WeekEvents } from './week-events';
import { WeekNumbers } from './week-numbers';
import { WeekPhotos } from './week-photos';
import { WeekTable } from './week-table';

type Props = {
  range: WeekRange;
  today: Date;
  width: number;
  /** Whether this is the page on screen (its neighbours are mounted too). */
  active: boolean;
};

/** One week put together on a page, without anything to fill in. */
export function WeekPage({ range, today, width, active }: Props) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  // The shell's SafeAreaView only covers the top edge (the pager spans the
  // full width/height), so the scroll content must clear the floating tab
  // bar itself: on a tab, the bottom inset includes it.
  const insets = useSafeAreaInsets();
  const canKeep = useJournalFeatures().reflectionFields !== null;
  const { reflection, pending, query } = useWeeklyReflection(range, canKeep);
  const isKnown = !canKeep || pending !== null || query.data !== undefined;
  const week = useWeek(range, toDateKey(today), active);
  const shown = useWeekDigest({
    range,
    today,
    active,
    week,
    reflection: isKnown ? reflection : undefined,
  });
  const draft = useLeftoverDraft(range.start);
  const pageId = useJournalHome() === 'notion' ? reflection.notionPageId : null;

  const { facts, items } = week;
  const { summary, rest } = shown.hasOwnPage
    ? splitBody(reflection.bodyMarkdown)
    : { summary: '', rest: '' };
  const isThisWeek = relativeWeekLabel(range, today) === '今週';
  const isEmpty = facts.recordedDays === 0;

  return (
    <View style={{ width }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + Spacing.four }]}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => {
              void queryClient.invalidateQueries({ queryKey: queryKeys.reflection(range.start) });
              void queryClient.invalidateQueries({ queryKey: queryKeys.allMonths });
              void queryClient.invalidateQueries({ queryKey: queryKeys.allBodies });
            }}
            tintColor={theme.textSecondary}
          />
        }>
        {week.isLoading || query.isLoading ? (
          <ActivityIndicator color={theme.text} style={styles.loading} />
        ) : (
          <>
            {summary !== '' ? (
              <MarkdownView>{summary}</MarkdownView>
            ) : isEmpty ? (
              <ThemedText themeColor="textSecondary" style={styles.nothing}>
                {isThisWeek
                  ? '今週は、まだ何も書いていません。書くと、ここにまとまります。'
                  : 'この週は、何も書いていません。'}
              </ThemedText>
            ) : (
              <Lead shown={shown} />
            )}

            {pending?.error && (
              <ThemedText type="small" themeColor="textSecondary">
                まだ保存できていません。つながると、自動で送ります。
              </ThemedText>
            )}
            <ReflectionFieldList fields={reflection} />
            {hasAnyField(draft) && (
              <ReflectionFieldList title="保存していなかった下書き" fields={draft} />
            )}

            {facts.photos.length > 0 && <WeekPhotos photos={facts.photos} />}
            {!isEmpty && <WeekTable facts={facts} />}
            {summary === '' && !shown.isAsking && (
              <WeekEvents digest={shown.digest} items={items} />
            )}
            {!isEmpty && (
              <WeekNumbers
                title={isThisWeek ? '今週の数字' : 'この週の数字'}
                facts={facts}
                doneTasks={week.doneTasks}
              />
            )}

            {rest !== '' && (
              <Disclosure summary={<ThemedText type="smallBold">ページの本文</ThemedText>}>
                <MarkdownView>{rest}</MarkdownView>
              </Disclosure>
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
                style={styles.open}
              />
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** The week in a few sentences, and what is going on with the AI. */
function Lead({ shown: { lead, isAsking, problem, ask } }: { shown: ShownDigest }) {
  const theme = useTheme();
  if (isAsking) {
    return (
      <View style={styles.asking}>
        <ActivityIndicator size="small" color={theme.textSecondary} />
        <ThemedText themeColor="textSecondary">AIがまとめています…</ThemedText>
      </View>
    );
  }
  return (
    <View style={styles.leadBlock}>
      <ThemedText style={styles.lead} lineBreakStrategyIOS="push-out" selectable>
        {lead}
      </ThemedText>
      {problem && (
        <ThemedText type="small" themeColor="textSecondary" selectable>
          {problem === 'useless'
            ? 'この週は、AIではまとめられませんでした。書いたことをそのまま並べています。'
            : `AIでまとめられませんでした。${describeError(problem)}`}
        </ThemedText>
      )}
      {ask && (
        <PillButton
          size="small"
          variant="secondary"
          icon={Sparkles}
          label={problem ? 'もう一度まとめる' : 'AIでまとめる'}
          onPress={ask}
          style={styles.ask}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingTop: Spacing.two,
    gap: Spacing.four,
    // Page-local padding — the pager itself spans the full screen width.
    // (Bottom padding is added inline from the safe-area insets.)
    paddingHorizontal: 20,
  },
  loading: {
    paddingVertical: Spacing.five,
  },
  nothing: {
    paddingVertical: Spacing.five,
    textAlign: 'center',
  },
  asking: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 68,
  },
  leadBlock: {
    gap: 12,
  },
  lead: {
    fontSize: 20,
    lineHeight: 34,
    fontWeight: '600',
  },
  ask: {
    alignSelf: 'flex-start',
  },
  open: {
    alignSelf: 'center',
  },
});
