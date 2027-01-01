import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { AiChoiceCard } from '@/features/ai/components/ai-choice-card';
import { WritingStyleCard } from '@/features/ai/components/writing-style-card';
import { useAiAvailability } from '@/features/ai/generate';
import { AutoSummaryCard } from '@/features/auto-summary/components/auto-summary-card';
import {
  clearCustomPrompt,
  loadCustomPrompt,
  saveCustomPrompt,
} from '@/features/settings/prompt-storage';
import { useJournalFeatures } from '@/features/storage/use-journal-home';
import { useTheme } from '@/hooks/use-theme';

/** Which AI to use and, once there is one, how it should summarize a day. */
export function AiSection() {
  const availability = useAiAvailability();
  return (
    <>
      <View style={styles.section}>
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
          AI
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          1日のまとめと、週のふりかえりの下書きに使います。なくても、すべて自分で書けます。
        </ThemedText>
        <AiChoiceCard />
      </View>
      {availability === 'available' && (
        <>
          <View style={styles.section}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
              文章の書き方
            </ThemedText>
            <WritingStyleCard />
          </View>
          <SummaryPromptSection />
        </>
      )}
    </>
  );
}

/** How the day should be summarized, for people who want their own wording. */
function SummaryPromptSection() {
  const theme = useTheme();
  const hasDiary = useJournalFeatures().diary;
  const [prompt, setPrompt] = useState('');
  const [loaded, setLoaded] = useState<string>(''); // last persisted value

  useEffect(() => {
    loadCustomPrompt().then((p) => {
      const text = p ?? '';
      setPrompt(text);
      setLoaded(text);
    });
  }, []);

  const dirty = prompt !== loaded;

  const handleSave = async () => {
    await saveCustomPrompt(prompt);
    setLoaded(prompt);
    Alert.alert('保存しました', '次に1日をまとめるときから、この指示を使います。');
  };

  const handleReset = async () => {
    Alert.alert('デフォルトに戻す', 'カスタムプロンプトを削除してデフォルトに戻しますか？', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: async () => {
          await clearCustomPrompt();
          setPrompt('');
          setLoaded('');
        },
      },
    ]);
  };

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
        1日のまとめ
      </ThemedText>
      {hasDiary && <AutoSummaryCard />}
      <ThemedText type="small" themeColor="textSecondary">
        AIへの指示を、全部自分で書くこともできます。書くと、1日のまとめでは「文章の書き方」の代わりに、この指示だけを使います。空欄なら標準の指示を使います。
      </ThemedText>

      <TextInput
        multiline
        textAlignVertical="top"
        value={prompt}
        onChangeText={setPrompt}
        placeholder="例: あなたは日記の編集者です。本文からその日のハイライトを短い日記にまとめます…"
        placeholderTextColor={theme.textSecondary}
        style={[
          styles.input,
          { color: theme.text, backgroundColor: theme.backgroundElement },
        ]}
      />

      <View style={styles.row}>
        <Pressable
          onPress={handleSave}
          disabled={!dirty}
          accessibilityRole="button"
          style={[
            styles.button,
            {
              backgroundColor: dirty ? theme.backgroundSelected : theme.backgroundElement,
              opacity: dirty ? 1 : 0.5,
              flex: 1,
            },
          ]}>
          <ThemedText type="smallBold" themeColor={dirty ? 'text' : 'textSecondary'}>
            保存
          </ThemedText>
        </Pressable>
        <Pressable
          onPress={handleReset}
          accessibilityRole="button"
          style={[styles.button, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            デフォルトに戻す
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
  sectionLabel: {
    textTransform: 'uppercase',
  },
  input: {
    minHeight: 280,
    padding: Spacing.three,
    borderRadius: Spacing.two,
    fontSize: 14,
    lineHeight: 22,
    fontFamily: 'ui-monospace',
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  button: {
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.four,
    borderRadius: Spacing.two,
    alignItems: 'center',
  },
});
