import { useState } from 'react';
import { Linking, StyleSheet, TextInput, View } from 'react-native';

import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { useNotionConnection } from '../use-notion-connection';
import { describeError } from '../describe-error';

const INTEGRATIONS_URL = 'https://www.notion.so/profile/integrations';

/** Connect with a token from an integration the user made themselves. */
export function TokenForm({ onConnected }: { onConnected?: () => void }) {
  const theme = useTheme();
  const { connectToken } = useNotionConnection();
  const [token, setToken] = useState('');
  const connect = () => connectToken.mutate(token, { onSuccess: onConnected });

  return (
    <View style={styles.form}>
      <View style={styles.steps}>
        <ThemedText type="small">
          1.{' '}
          <ThemedText
            type="smallBold"
            accessibilityRole="link"
            style={{ color: theme.accent, textDecorationLine: 'underline' }}
            onPress={() => void Linking.openURL(INTEGRATIONS_URL)}>
            Notionのインテグレーション設定
          </ThemedText>
          で、「内部」のインテグレーションを作る
        </ThemedText>
        <ThemedText type="small">
          2. 日記のデータベース（これから作る場合は、置き場所にするページ）を開き、右上の「…」→「接続」で、作ったインテグレーションを追加する。ふりかえりやタスクのデータベースも同じように追加する
        </ThemedText>
        <ThemedText type="small">3. インテグレーションのシークレットをコピーして、下に貼る</ThemedText>
      </View>
      <TextInput
        value={token}
        onChangeText={setToken}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        // The keyboard covers the button on a small screen.
        returnKeyType="go"
        enablesReturnKeyAutomatically
        onSubmitEditing={connect}
        placeholder="ntn_…"
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel="インテグレーションのシークレット"
        style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSelected }]}
      />
      {connectToken.error && (
        <ThemedText type="small" style={{ color: theme.danger }} selectable>
          接続できませんでした: {describeError(connectToken.error)}
        </ThemedText>
      )}
      <PillButton
        label="接続"
        disabled={token.trim() === ''}
        busy={connectToken.isPending}
        onPress={connect}
      />
      <ThemedText type="small" themeColor="textSecondary">
        シークレットはこの端末のキーチェーンにだけ保存します。
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: Spacing.three,
  },
  steps: {
    gap: Spacing.two,
  },
  input: {
    padding: Spacing.three,
    borderRadius: Radius.field,
    borderCurve: 'continuous',
    fontSize: 16,
  },
});
