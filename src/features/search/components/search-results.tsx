import { useIsFocused, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { DayDrawer } from '@/features/journal/components/day-drawer';
import { describeError } from '@/features/notion/describe-error';
import { useTheme } from '@/hooks/use-theme';

import { findTexts, searchTerms, type SearchableText } from '../find';
import { useJournalTexts } from '../use-journal-texts';
import { ResultRow } from './result-row';

/** Catching up on fewer pages than this is over before it could be read about. */
const WORTH_MENTIONING = 10;

/** What was found for the words in the search field, and how complete that is. */
export function SearchResults({ query }: { query: string }) {
  const theme = useTheme();
  const router = useRouter();
  const { texts, loading, refresh, progress } = useJournalTexts(useIsFocused());
  const terms = useMemo(() => searchTerms(query), [query]);
  const results = useMemo(() => findTexts(texts, terms), [texts, terms]);
  const [openDate, setOpenDate] = useState<string | null>(null);

  const open = useCallback(
    ({ kind, date }: SearchableText) => {
      if (kind === 'day') setOpenDate(date);
      else router.navigate({ pathname: '/reflect', params: { week: date } });
    },
    [router],
  );

  const reading = progress !== null && progress.total >= WORTH_MENTIONING;
  /** Nothing to look through yet, and the first texts are on their way. */
  const starting = texts.length === 0 && !reading && (loading || refresh.isFetching);

  return (
    <>
      <FlatList
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        data={results}
        keyExtractor={(result) => `${result.kind}/${result.date}`}
        renderItem={({ item }) => <ResultRow result={item} terms={terms} onPress={open} />}
        ListHeaderComponent={
          <View style={styles.header}>
            {reading && (
              <View style={styles.reading}>
                <ActivityIndicator size="small" color={theme.textSecondary} />
                <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                  Notionから読み込み中（{progress.done} / {progress.total}
                  ）。読み終えた分から探しています。
                </ThemedText>
              </View>
            )}
            {refresh.isError && !refresh.isFetching && (
              <View style={[styles.notice, { backgroundColor: theme.accentSoft }]}>
                <ThemedText type="small">
                  {describeError(refresh.error)}
                  {texts.length > 0 && '前に読み込んだ分から探しています。'}
                </ThemedText>
                <PillButton
                  size="small"
                  variant="secondary"
                  label="もう一度読み込む"
                  onPress={() => void refresh.refetch()}
                />
              </View>
            )}
            {starting ? (
              <ActivityIndicator color={theme.textSecondary} style={styles.message} />
            ) : terms.length === 0 ? (
              <ThemedText themeColor="textSecondary" style={styles.message}>
                日記と投稿、ふりかえりの本文から探せます
              </ThemedText>
            ) : results.length === 0 ? (
              <ThemedText themeColor="textSecondary" style={styles.message}>
                「{query.trim()}」は見つかりませんでした。
              </ThemedText>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                {results.length}件
              </ThemedText>
            )}
          </View>
        }
      />
      <DayDrawer date={openDate} onClose={() => setOpenDate(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.five,
    gap: 12,
  },
  header: {
    gap: 12,
  },
  reading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  notice: {
    borderRadius: Radius.card,
    borderCurve: 'continuous',
    padding: Spacing.three,
    gap: 12,
    alignItems: 'flex-start',
  },
  message: {
    textAlign: 'center',
    paddingTop: Spacing.five,
  },
});
