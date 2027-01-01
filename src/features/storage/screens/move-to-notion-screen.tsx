import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MappingEditor } from '@/features/notion/components/mapping-editor';
import { TokenForm } from '@/features/notion/components/token-form';
import { describeError } from '@/features/notion/describe-error';
import type { NotionMapping } from '@/features/notion/mapping-config';
import {
  NotionOAuthCancelledError,
  useNotionConnection,
  useNotionCredentials,
  useNotionMapping,
} from '@/features/notion/use-notion-connection';
import { useSaveMapping } from '@/features/notion/use-notion-setup';
import { ChooseDatabase } from '@/features/onboarding/components/choose-database';
import { StepHeader } from '@/features/onboarding/components/step-header';
import { useTheme } from '@/hooks/use-theme';
import { isNotionOAuthConfigured } from '@/lib/env';

import { openDeviceStore } from '../device-db';
import { readDeviceJournal, withoutPlace } from '../move-to-notion';
import { useMoveToNotion } from '../use-device-journal';

/**
 * From this device to Notion: connect, choose a database, copy. The step
 * follows from what is already set up, so it can be left and picked up again.
 */
export function MoveToNotionScreen() {
  const router = useRouter();
  const connected = Boolean(useNotionCredentials());
  const mapping = useNotionMapping();
  const { bottom } = useSafeAreaInsets();
  const step = !connected ? 'connect' : mapping?.daily ? 'move' : 'choose';
  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}>
          {step === 'connect' && <ConnectStep onBack={() => router.back()} />}
          {step === 'choose' && (
            <>
              <ChooseDatabase doneLabel="次へ" />
              <PillButton variant="secondary" label="あとにする" onPress={() => router.back()} />
            </>
          )}
          {step === 'move' && mapping && (
            <MoveStep mapping={mapping} onLeave={() => router.back()} />
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function ConnectStep({ onBack }: { onBack: () => void }) {
  const theme = useTheme();
  const { connect } = useNotionConnection();
  return (
    <>
      <StepHeader
        title="Notionへ移す"
        description="このiPhoneの記録をNotionへ写し、これからの日記もNotionに書きます。"
        onBack={onBack}
      />
      {connect.error && !(connect.error instanceof NotionOAuthCancelledError) && (
        <ThemedText type="small" style={{ color: theme.danger }} selectable>
          接続できませんでした: {describeError(connect.error)}
        </ThemedText>
      )}
      {isNotionOAuthConfigured() ? (
        <PillButton
          label="Notionに接続"
          busy={connect.isPending}
          onPress={() => connect.mutate()}
        />
      ) : (
        <TokenForm />
      )}
    </>
  );
}

function MoveStep({ mapping, onLeave }: { mapping: NotionMapping; onLeave: () => void }) {
  const theme = useTheme();
  const save = useSaveMapping();
  const { move, progress } = useMoveToNotion();
  const journal = useQuery({
    queryKey: ['device-journal'],
    queryFn: async () => readDeviceJournal(await openDeviceStore()),
    staleTime: 0,
  });
  const missing = journal.data ? withoutPlace(journal.data, mapping) : [];

  const start = () =>
    move.mutate(undefined, {
      onSuccess: () => {
        onLeave();
        Alert.alert('Notionへ移しました', 'これからの日記はNotionに残ります。');
      },
    });

  return (
    <>
      {/* Anything written elsewhere during the copy would be left behind. */}
      <Stack.Screen options={{ gestureEnabled: !move.isPending }} />
      <StepHeader
        title="Notionへ移す"
        description={`「${mapping.daily?.dataSourceName}」に${journal.data?.days.length ?? 0}日分の記録を写します。Notionにすでに書いてあることは変えません。`}
        onBack={move.isPending ? undefined : onLeave}
      />
      {!move.isPending && (
        <MappingEditor mapping={mapping} onChange={(next) => void save(next)} />
      )}
      {missing.length > 0 && !move.isPending && (
        <View style={styles.note}>
          <ThemedText type="smallBold">Notionに置き場所がないもの</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {missing.join('、')}は写しません。写したいときは、上で列を選んでください。習慣は、同じ名前のチェックボックスがNotionにあれば写せます。
          </ThemedText>
        </View>
      )}
      {move.error && (
        <ThemedText type="small" style={{ color: theme.danger }} selectable>
          途中で止まりました。もう一度押すと、続きから写します。{describeError(move.error)}
        </ThemedText>
      )}
      {move.isPending && (
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          写しています… {progress ? `${progress.done}/${progress.total}` : ''}
          {'\n'}終わるまで、アプリを開いたままにしてください。
        </ThemedText>
      )}
      <PillButton
        label="移す"
        busy={move.isPending}
        disabled={!journal.data}
        onPress={start}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 28,
    paddingTop: 24,
    gap: 20,
  },
  note: {
    gap: 4,
  },
  center: {
    textAlign: 'center',
  },
});
