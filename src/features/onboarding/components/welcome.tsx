import { CircleCheck } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { TokenForm } from '@/features/notion/components/token-form';
import {
  NotionOAuthCancelledError,
  useNotionConnection,
} from '@/features/notion/use-notion-connection';
import { useStartOnDevice } from '@/features/storage/use-device-journal';
import { useTheme } from '@/hooks/use-theme';
import { isNotionOAuthConfigured } from '@/lib/env';

import { StepHeader } from './step-header';
import { describeError } from '@/features/notion/describe-error';

const PROMISES = [
  '短く、何度でも書ける',
  '保存ボタンなし。電波がなくても書ける',
  '記録はiPhoneか、自分のNotionに残る',
];

/** First launch: what this is, and connecting Notion. */
export function Welcome() {
  const theme = useTheme();
  const { connect } = useNotionConnection();
  const start = useStartOnDevice();
  const [usingToken, setUsingToken] = useState(false);
  const canSignIn = isNotionOAuthConfigured();

  if (usingToken) {
    return (
      <View style={styles.token}>
        <StepHeader title="Notionに接続" onBack={() => setUsingToken(false)} />
        <TokenForm />
      </View>
    );
  }

  return (
    <View style={styles.welcome}>
      <View style={styles.pitch}>
        <ThemedText style={styles.name}>Nikki</ThemedText>
        <ThemedText style={styles.tagline}>その場の気分を、ひとこと。</ThemedText>
        <View style={styles.promises}>
          {PROMISES.map((promise) => (
            <View key={promise} style={styles.promise}>
              <CircleCheck size={22} color={theme.text} strokeWidth={1.8} />
              <ThemedText style={styles.promiseText}>{promise}</ThemedText>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.actions}>
        {connect.error && !(connect.error instanceof NotionOAuthCancelledError) && (
          <ThemedText type="small" style={{ color: theme.danger }} selectable>
            接続できませんでした: {describeError(connect.error)}
          </ThemedText>
        )}
        {start.error && (
          <ThemedText type="small" style={{ color: theme.danger }} selectable>
            はじめられませんでした: {describeError(start.error)}
          </ThemedText>
        )}
        <PillButton
          label="このiPhoneではじめる"
          busy={start.isPending}
          disabled={connect.isPending}
          onPress={() => start.mutate()}
        />
        <PillButton
          variant="outlined"
          label="Notionにつないではじめる"
          disabled={start.isPending}
          busy={connect.isPending}
          onPress={() => (canSignIn ? connect.mutate() : setUsingToken(true))}
        />
        {canSignIn && (
          <Pressable
            onPress={() => setUsingToken(true)}
            accessibilityRole="button"
            hitSlop={8}
            style={styles.tokenLink}>
            <ThemedText type="small" themeColor="textSecondary">
              インテグレーションのトークンで接続
            </ThemedText>
          </Pressable>
        )}
        <ThemedText style={styles.note} themeColor="textSecondary">
          iPhoneではじめても、あとからNotionへ移せます
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  token: {
    gap: 20,
  },
  welcome: {
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: 40,
  },
  pitch: {
    paddingTop: 56,
    gap: 20,
  },
  name: {
    fontSize: 44,
    lineHeight: 52,
    fontWeight: '700',
  },
  tagline: {
    fontSize: 20,
    lineHeight: 30,
  },
  promises: {
    marginTop: 12,
    gap: 12,
  },
  promise: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  promiseText: {
    flex: 1,
  },
  actions: {
    gap: 14,
  },
  tokenLink: {
    alignSelf: 'center',
  },
  note: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
});
