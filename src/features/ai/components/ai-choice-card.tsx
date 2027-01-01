import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { retryWithNewAi } from '@/features/auto-summary/sync';
import { describeError } from '@/features/notion/describe-error';
import { useTheme } from '@/hooks/use-theme';
import { AiError } from '@/lib/ai-error';
import { useDeviceAiAvailability, type AiAvailability } from '@/lib/on-device-ai';

import { loadClaudeKey } from '../claude-key';
import { forgetClaudeKey, switchToClaude, switchToDevice, useAiProvider } from '../provider';

const DEVICE_NOTES: Record<AiAvailability, string> = {
  available: '書いたことはiPhoneの外に出ません。料金もかかりません。',
  notEnabled:
    'iPhoneの設定で「Apple Intelligence」をオンにすると使えます。書いたことはiPhoneの外に出ません。',
  notReady: 'iPhoneがAIの準備をしています。終わると使えるようになります。',
  unsupported: 'このiPhoneには、使えるAIが入っていません。',
};

/** Which AI writes the summaries and drafts. */
export function AiChoiceCard() {
  const theme = useTheme();
  const provider = useAiProvider();
  const onDevice = useDeviceAiAvailability();
  const [hasKey, setHasKey] = useState<boolean>();
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    void loadClaudeKey()
      .catch(() => null)
      .then((key) => setHasKey(key !== null));
  }, []);

  if (provider === undefined || hasKey === undefined) return null;

  const chooseDevice = async () => {
    setAsking(false);
    if (provider === 'device') return;
    await switchToDevice();
    void retryWithNewAi();
  };

  const confirmForget = () => {
    Alert.alert('APIキーを消す', 'このiPhoneからキーを消し、Claudeを使うのをやめます。', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '消す',
        style: 'destructive',
        onPress: async () => {
          await forgetClaudeKey();
          setHasKey(false);
          void retryWithNewAi();
        },
      },
    ]);
  };

  const needsKey = provider === 'claude' && !hasKey;
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <View accessibilityRole="radiogroup" style={styles.options}>
        <Option
          title={onDevice === 'unsupported' ? '使わない' : 'このiPhoneのAI'}
          note={DEVICE_NOTES[onDevice]}
          selected={provider === 'device'}
          onPress={() => void chooseDevice()}
        />
        <Option
          title="Claude（自分のAPIキー）"
          note="iPhoneのAIより大きなモデルです。書いたことをAnthropicへ送り、料金がかかります。"
          selected={provider === 'claude'}
          onPress={() => setAsking(provider === 'device')}
        />
      </View>

      {(asking || needsKey) && (
        <ClaudeConsent
          hasKey={hasKey}
          onAgreed={() => {
            setHasKey(true);
            setAsking(false);
            void retryWithNewAi();
          }}
        />
      )}

      {hasKey && (
        <View style={styles.keyRow}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
            APIキーは、このiPhoneのキーチェーンに保存してあります。
          </ThemedText>
          <Pressable
            onPress={confirmForget}
            accessibilityRole="button"
            style={[styles.button, { backgroundColor: theme.background }]}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              キーを消す
            </ThemedText>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function Option({
  title,
  note,
  selected,
  onPress,
}: {
  title: string;
  note: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${title}。${note}`}
      style={({ pressed }) => [styles.option, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={styles.flex}>
        <ThemedText style={styles.title}>{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {note}
        </ThemedText>
      </View>
      <View style={styles.check}>
        {selected && <Check size={18} color={theme.accent} strokeWidth={2.5} />}
      </View>
    </Pressable>
  );
}

/**
 * Everything to know before the journal leaves the phone, right above the
 * button that lets it. Keep it in step with what `generate()` sends.
 */
const TERMS = [
  ['送るもの', 'まとめる日や週に書いたこと（気分・習慣・DIARYを含む）、カレンダーの予定、設定に書いたAIへの希望や指示。写真やファイルは送りません。'],
  ['送り先', 'Claudeを作っている米国の会社、Anthropic。このiPhoneから直接送り、Nikkiの開発者には届きません。'],
  ['送るとき', '「まとめる」や「AIで下書き」を押したとき。「毎日自動でまとめる」がオンなら、毎日自動でも送ります。'],
  ['送ったあと', '30日残り、そのあと消えます。規約違反が疑われたものは最長2年残り、Anthropicの担当者が読むことがあります。AIの学習には使われません。'],
  ['料金', '使った分を、キーの持ち主がAnthropicに払います。'],
] as const;

const KEYS_URL = 'https://platform.claude.com/settings/keys';
const PRIVACY_URL = 'https://www.anthropic.com/legal/privacy';

function ClaudeConsent({ hasKey, onAgreed }: { hasKey: boolean; onAgreed: () => void }) {
  const theme = useTheme();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const agree = async () => {
    setBusy(true);
    setError(null);
    try {
      await switchToClaude(key.trim() || null);
      onAgreed();
    } catch (reason) {
      const mistyped = reason instanceof AiError && reason.code === 'badKey' && key.trim() !== '';
      setError(
        mistyped
          ? 'このAPIキーは使えませんでした。コピーし直して、もう一度お試しください。'
          : describeError(reason),
      );
      setBusy(false);
    }
  };

  const link = { color: theme.accent, textDecorationLine: 'underline' } as const;
  return (
    <View style={[styles.consent, { borderTopColor: theme.background }]}>
      {TERMS.map(([label, text]) => (
        <View key={label}>
          <ThemedText type="smallBold">{label}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {text}
          </ThemedText>
        </View>
      ))}
      <ThemedText
        type="small"
        accessibilityRole="link"
        style={link}
        onPress={() => void Linking.openURL(PRIVACY_URL)}>
        Anthropicのプライバシーポリシー
      </ThemedText>

      {!hasKey && (
        <>
          <ThemedText type="small">
            <ThemedText
              type="smallBold"
              accessibilityRole="link"
              style={link}
              onPress={() => void Linking.openURL(KEYS_URL)}>
              Claude Console
            </ThemedText>
            でAPIキーを作り、下に貼ってください。キーはこのiPhoneのキーチェーンにだけ保存します。
          </ThemedText>
          <TextInput
            value={key}
            onChangeText={setKey}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="sk-ant-…"
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel="ClaudeのAPIキー"
            style={[styles.input, { color: theme.text, backgroundColor: theme.background }]}
          />
        </>
      )}
      {error && (
        <ThemedText type="small" style={{ color: theme.danger }} selectable>
          {error}
        </ThemedText>
      )}
      <PillButton
        label="同意してClaudeを使う"
        disabled={!hasKey && key.trim() === ''}
        busy={busy}
        onPress={() => void agree()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  card: {
    borderRadius: Spacing.two,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  options: {
    gap: Spacing.three,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  check: {
    width: 18,
  },
  title: {
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 24,
  },
  consent: {
    gap: Spacing.three,
    paddingTop: Spacing.three,
    borderTopWidth: 1,
  },
  input: {
    padding: Spacing.three,
    borderRadius: Radius.sm,
    fontSize: 16,
  },
  keyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  button: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
  },
});
