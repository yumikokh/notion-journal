import { Sparkles } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { outbox } from '@/features/outbox/instance';
import { useTheme } from '@/hooks/use-theme';

const SAVE_DELAY_MS = 1500;

type DiaryCardProps = {
  date: string;
  /** The diary as saved (or waiting in the outbox). */
  value: string;
  /** Whether there is anything to summarize; undefined hides the AI button. */
  summarize?: { ready: boolean; busy: boolean; run: () => void };
};

/** The day in a few sentences: typed by hand, or summarized from the timeline. */
export function DiaryCard({ date, value, summarize }: DiaryCardProps) {
  const theme = useTheme();
  // null while untouched, so a value arriving from Notion or AI shows through.
  const [typed, setTyped] = useState<string | null>(null);
  const unsaved = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commit = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    if (unsaved.current === null) return;
    void outbox.patchDay(date, { diary: unsaved.current });
    unsaved.current = null;
  }, [date]);

  // Closing the sheet mid-sentence must not lose the sentence.
  useEffect(() => commit, [commit]);

  const handleChange = (text: string) => {
    setTyped(text);
    unsaved.current = text;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(commit, SAVE_DELAY_MS);
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.header}>
        <ThemedText style={styles.label} themeColor="textSecondary">
          DIARY
        </ThemedText>
        {summarize && (
          <Pressable
            onPress={summarize.run}
            disabled={!summarize.ready || summarize.busy}
            accessibilityRole="button"
            accessibilityLabel="タイムラインからDIARYをまとめる"
            accessibilityState={{ disabled: !summarize.ready, busy: summarize.busy }}
            hitSlop={12}
            style={({ pressed }) => [
              styles.summarize,
              { opacity: !summarize.ready ? 0.35 : pressed ? 0.6 : 1 },
            ]}>
            {summarize.busy ? (
              <ActivityIndicator size="small" color={theme.textSecondary} />
            ) : (
              <Sparkles size={12} color={theme.textSecondary} strokeWidth={2} />
            )}
            <ThemedText style={styles.summarizeText} themeColor="textSecondary">
              {summarize.busy ? 'まとめ中' : value.trim() ? 'まとめ直す' : 'まとめる'}
            </ThemedText>
          </Pressable>
        )}
      </View>
      <TextInput
        multiline
        scrollEnabled={false}
        value={typed ?? value}
        onChangeText={handleChange}
        onBlur={() => {
          commit();
          setTyped(null);
        }}
        placeholder="この日をひとことで"
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel="DIARY"
        style={[styles.input, { color: theme.text }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.sm,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  summarize: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  summarizeText: {
    fontSize: 12,
    lineHeight: 16,
  },
  input: {
    padding: 0,
    paddingTop: 0,
    fontSize: 15,
    lineHeight: 22,
  },
});
