import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ScreenContainer } from '@/components/screen-container';
import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, Palettes, Spacing } from '@/constants/theme';
import { usePalette } from '@/features/settings/palette-context';
import { GoogleSection } from '@/features/calendar/components/google-section';
import { ReminderSection } from '@/features/notifications/components/reminder-section';
import { NotionSection } from '@/features/notion/components/notion-section';
import {
  clearCustomPrompt,
  loadCustomPrompt,
  saveCustomPrompt,
} from '@/features/settings/prompt-storage';
import { useTheme } from '@/hooks/use-theme';
import { isGoogleConfigured, isSupabaseEnvConfigured } from '@/lib/env';

export function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { palette } = usePalette();

  return (
    <ScreenContainer>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}>
        <ThemedText type="subtitle">設定</ThemedText>

        <View style={styles.section}>
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
            デザイン
          </ThemedText>
          <Pressable
            onPress={() => router.push('/design')}
            accessibilityRole="button"
            accessibilityLabel="デザインを選ぶ"
            style={({ pressed }) => [
              styles.navRow,
              { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.7 : 1 },
            ]}>
            <ThemedText>テーマ</ThemedText>
            <View style={styles.navValue}>
              <View style={[styles.paletteDot, { backgroundColor: theme.accent }]} />
              <ThemedText type="small" themeColor="textSecondary">
                {Palettes[palette].label}
              </ThemedText>
              <ChevronRight size={16} color={theme.textSecondary} strokeWidth={1.8} />
            </View>
          </Pressable>
        </View>

        <ReminderSection />

        <NotionSection />

        {isGoogleConfigured() && <GoogleSection />}

        {isSupabaseEnvConfigured() && <SummaryPromptSection />}
      </ScrollView>
    </ScreenContainer>
  );
}

/** How the day should be summarized, for people who want their own wording. */
function SummaryPromptSection() {
  const theme = useTheme();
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
        1日のまとめ方
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        カレンダーの日の画面で「まとめる」を押したときの、AIへの指示です。空欄なら標準の指示を使います。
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
  content: {
    paddingVertical: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.four,
  },
  section: {
    gap: Spacing.two,
  },
  sectionLabel: {
    textTransform: 'uppercase',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  navValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  paletteDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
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
