import { useIsFocused, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { DayDrawer } from '@/features/journal/components/day-drawer';
import { describeError } from '@/features/notion/describe-error';
import { useTheme } from '@/hooks/use-theme';

import type { SearchableText } from '../find';
import { useJournalSearch } from '../use-journal-search';
import { ResultRow } from './result-row';

const formatDay = (date: string) => {
  const [year, month, day] = date.split('-').map(Number);
  return `${year}年${month}月${day}日`;
};

/** What was found for the words in the search field, and how complete that is. */
export function SearchResults({ query }: { query: string }) {
  const theme = useTheme();
  const router = useRouter();
  const search = useJournalSearch(query, useIsFocused());
  const { terms, results, searching, unreadUpTo, readMore, error } = search;
  const [openDate, setOpenDate] = useState<string | null>(null);

  const open = useCallback(
    ({ kind, date }: SearchableText) => {
      if (kind === 'day') setOpenDate(date);
      else router.navigate({ pathname: '/reflect', params: { week: date } });
    },
    [router],
  );

  const spinner = <ActivityIndicator size="small" color={theme.textSecondary} />;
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
        onEndReached={search.showMore}
        ListHeaderComponent={
          <View style={styles.header}>
            {error && (
              <View style={[styles.notice, { backgroundColor: theme.accentSoft }]}>
                <ThemedText type="small">
                  {describeError(error)}
                  {search.hasTexts && '前に読み込んだ分から探しています。'}
                </ThemedText>
                <PillButton
                  size="small"
                  variant="secondary"
                  label="もう一度読み込む"
                  onPress={search.retry}
                />
              </View>
            )}
            {terms.length === 0 ? (
              <ThemedText themeColor="textSecondary" style={styles.message}>
                日記と投稿、ふりかえりの本文から探せます
              </ThemedText>
            ) : results.length > 0 ? (
              <View style={styles.count}>
                <ThemedText type="small" themeColor="textSecondary">
                  {results.length}件{search.hasMore && '以上'}
                </ThemedText>
                {searching && spinner}
              </View>
            ) : searching ? (
              <View style={styles.message}>{spinner}</View>
            ) : (
              <ThemedText themeColor="textSecondary" style={styles.message}>
                「{query.trim()}」は見つかりませんでした。
              </ThemedText>
            )}
          </View>
        }
        ListFooterComponent={
          terms.length > 0 && unreadUpTo ? (
            <View style={styles.footer}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
                {formatDay(unreadUpTo)}以前の本文は、まだ探していません。
              </ThemedText>
              <PillButton
                size="small"
                variant="secondary"
                label={
                  readMore.progress
                    ? `読み込み中（${readMore.progress.done} / ${readMore.progress.total}）`
                    : 'もっと前も読み込む'
                }
                disabled={readMore.busy}
                onPress={readMore.start}
              />
            </View>
          ) : null
        }
      />
      <DayDrawer date={openDate} onClose={() => setOpenDate(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.five,
    gap: 12,
  },
  header: {
    gap: 12,
  },
  count: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  footer: {
    alignItems: 'center',
    gap: 12,
    paddingTop: Spacing.three,
  },
  centered: {
    textAlign: 'center',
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
