import { useState } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';

import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  /** As saved when the card first shows; from then on the card has the latest. */
  initialPrompt: string;
  onChange: (prompt: string) => void;
};

/** The whole instructions for summarizing a day, for people who want their own. */
export function DayPromptCard({ initialPrompt, onChange }: Props) {
  const theme = useTheme();
  const [prompt, setPrompt] = useState(initialPrompt);

  const change = (next: string) => {
    setPrompt(next);
    onChange(next);
  };

  const confirmReset = () =>
    Alert.alert('標準の指示に戻す', '自分で書いた指示を消します。', [
      { text: 'キャンセル', style: 'cancel' },
      { text: '消す', style: 'destructive', onPress: () => change('') },
    ]);

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="small" themeColor="textSecondary">
        AIへの指示を、最初から最後まで自分で書けます。書いてあるあいだ、1日のまとめではこの指示だけを使い、上の文体・長さ・ルールは使いません。
      </ThemedText>
      <TextInput
        multiline
        scrollEnabled={false}
        textAlignVertical="top"
        value={prompt}
        onChangeText={change}
        placeholder="例: あなたは日記の編集者です。本文からその日のハイライトを短い日記にまとめます…"
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel="1日のまとめの指示"
        style={[styles.input, { color: theme.text, backgroundColor: theme.background }]}
      />
      {prompt.trim() !== '' && (
        <PillButton
          size="small"
          variant="secondary"
          label="標準の指示に戻す"
          onPress={confirmReset}
          style={styles.reset}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.card,
    borderCurve: 'continuous',
    padding: Spacing.three,
    gap: Spacing.three,
  },
  input: {
    minHeight: 120,
    padding: Spacing.three,
    paddingTop: Spacing.three,
    borderRadius: Radius.field,
    borderCurve: 'continuous',
    fontSize: 15,
    lineHeight: 22,
  },
  reset: {
    alignSelf: 'flex-start',
  },
});
