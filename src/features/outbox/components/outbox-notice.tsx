import { useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { outbox, useOutbox } from '../instance';
import type { Operation } from '../outbox';

function describe(operation: Operation): string {
  switch (operation.kind) {
    case 'post':
      return `${operation.date} の投稿`;
    case 'day':
      return `${operation.date} の気分・習慣・日記`;
    case 'reflection':
      return `${operation.weekStart} の週のふりかえり`;
  }
}

function askAboutRejected(rejected: Operation[]) {
  const details = rejected.map((op) => `・${describe(op)}\n${op.error ?? ''}`).join('\n');
  Alert.alert(
    'Notionに受け付けられませんでした',
    `データベースの列を変えた場合は、設定で対応づけを直してからもう一度送ってください。\n\n${details}`,
    [
      { text: 'もう一度送る', onPress: () => void outbox.flush({ retryAll: true }) },
      {
        text: '送らずに消す',
        style: 'destructive',
        onPress: () => rejected.forEach((op) => void outbox.discard(op.id)),
      },
      { text: '閉じる', style: 'cancel' },
    ],
  );
}

/**
 * Shown only when writes are stuck on something the user has to fix. Being
 * offline isn't one of those: it resolves itself, so it stays quiet.
 */
export function OutboxNotice() {
  const theme = useTheme();
  const router = useRouter();
  const { operations, needsReconnect } = useOutbox();
  const rejected = operations.filter((op) => op.rejected);
  if (!needsReconnect && rejected.length === 0) return null;

  return (
    <Pressable
      onPress={() => (needsReconnect ? router.navigate('/settings') : askAboutRejected(rejected))}
      accessibilityRole="button"
      style={[styles.notice, { backgroundColor: theme.accentSoft }]}>
      <ThemedText type="smallBold">
        {needsReconnect
          ? 'Notionとの接続が切れています'
          : `Notionに届いていない記録が${rejected.length}件あります`}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {needsReconnect
          ? '設定からつなぎ直すと、端末に残っている記録を送ります'
          : 'タップして確認'}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  notice: {
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
});
