import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useOutbox } from '@/features/outbox/instance';
import { useTheme } from '@/hooks/use-theme';
import { isNotionOAuthConfigured } from '@/lib/env';

import {
  NotionOAuthCancelledError,
  useNotionConnection,
  useNotionCredentials,
  useNotionMapping,
} from '../use-notion-connection';
import { useSaveMapping } from '../use-notion-setup';
import { MappingEditor } from './mapping-editor';
import { TokenForm } from './token-form';
import { describeError } from '../describe-error';

/** Notion in Settings: the connection, and which columns the app uses. */
export function NotionSection() {
  const mapping = useNotionMapping();
  const save = useSaveMapping();
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        Notion
      </ThemedText>
      <ConnectionCard />
      {mapping && <MappingEditor mapping={mapping} onChange={(next) => void save(next)} />}
    </View>
  );
}

function ConnectionCard() {
  const theme = useTheme();
  const credentials = useNotionCredentials();
  const { connect, disconnect } = useNotionConnection();
  const { operations, needsReconnect } = useOutbox();
  const [tokenOpen, setTokenOpen] = useState(false);
  if (!credentials) return null;

  const reconnect = () => {
    if (credentials.authType === 'oauth' && isNotionOAuthConfigured()) connect.mutate();
    else setTokenOpen((open) => !open);
  };

  const confirmDisconnect = () => {
    const unsent =
      operations.length > 0
        ? `まだNotionに送れていない記録が${operations.length}件あります。端末に残し、次に決めた日記の置き場所へ保存します。\n\n`
        : '';
    Alert.alert(
      'Notionとの接続を解除',
      `${unsent}この端末から接続の情報とデータベースの設定を消します。Notionの中身はそのままです。`,
      [
        { text: 'キャンセル', style: 'cancel' },
        { text: '解除', style: 'destructive', onPress: () => disconnect.mutate() },
      ],
    );
  };

  const error = connect.error ?? disconnect.error;
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <ThemedText>{credentials.workspaceName ?? 'Notion'}</ThemedText>
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={needsReconnect && { color: theme.danger }}>
            {needsReconnect ? '接続が切れています' : '接続済み'}
          </ThemedText>
        </View>
        {connect.isPending || disconnect.isPending ? (
          <ActivityIndicator color={theme.textSecondary} />
        ) : (
          <>
            <SmallButton label="つなぎ直す" onPress={reconnect} />
            <SmallButton label="解除" onPress={confirmDisconnect} />
          </>
        )}
      </View>
      {tokenOpen && <TokenForm onConnected={() => setTokenOpen(false)} />}
      {error && !(error instanceof NotionOAuthCancelledError) && (
        <ThemedText type="small" style={{ color: theme.danger }} selectable>
          {describeError(error)}
        </ThemedText>
      )}
    </View>
  );
}

function SmallButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      hitSlop={6}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: theme.background, opacity: pressed ? 0.6 : 1 },
      ]}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  section: {
    gap: Spacing.two,
  },
  card: {
    borderRadius: Radius.sm,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  button: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.sm,
  },
});
