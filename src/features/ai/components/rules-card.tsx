import { Plus, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { PillButton } from '@/components/pill-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { AiProvider } from '@/lib/ai-error';

import { MAX_RULES, MAX_RULE_LENGTH } from '../writing-style';

type Props = {
  /** As saved when the card first shows; from then on the card has the latest. */
  initialRules: string[];
  provider: AiProvider;
  onChange: (rules: string[]) => void;
};

/** The user's own rules, one per row. Edited in place, and saved while typing. */
export function RulesCard({ initialRules, provider, onChange }: Props) {
  const theme = useTheme();
  const nextId = useRef(initialRules.length);
  const [rows, setRows] = useState(() => initialRules.map((text, id) => ({ id, text })));
  /** The row just added, which should take the keyboard. */
  const [added, setAdded] = useState<number | null>(null);

  const update = (next: typeof rows) => {
    setRows(next);
    onChange(next.map(({ text }) => text.trim()).filter((text) => text !== ''));
  };
  const remove = (id: number) => update(rows.filter((row) => row.id !== id));
  const add = () => {
    const id = nextId.current++;
    setAdded(id);
    setRows([...rows.filter(({ text }) => text.trim() !== ''), { id, text: '' }]);
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="small" themeColor="textSecondary">
        {provider === 'claude'
          ? '1日のまとめと、週の下書きの両方で守ります。文体や長さと合わないときは、ルールを優先します。'
          : 'このiPhoneのAIはルールを守れないので、Claudeを選んだときだけ使います。先に書いておくこともできます。'}
      </ThemedText>
      {rows.map(({ id, text }, index) => (
        <View key={id} style={[styles.row, { backgroundColor: theme.background }]}>
          <TextInput
            autoFocus={id === added}
            multiline
            scrollEnabled={false}
            submitBehavior="blurAndSubmit"
            returnKeyType="done"
            maxLength={MAX_RULE_LENGTH}
            value={text}
            onChangeText={(next) =>
              update(rows.map((row) => (row.id === id ? { id, text: next } : row)))
            }
            onBlur={() => {
              if (text.trim() === '') remove(id);
            }}
            placeholder="例: 自分のことは「ぼく」と書く"
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel={`ルール${index + 1}`}
            style={[styles.input, { color: theme.text }]}
          />
          <Pressable
            onPress={() => remove(id)}
            accessibilityRole="button"
            accessibilityLabel={`ルール${index + 1}を消す`}
            style={({ pressed }) => [styles.remove, { opacity: pressed ? 0.5 : 1 }]}>
            <X size={18} color={theme.textSecondary} strokeWidth={2} />
          </Pressable>
        </View>
      ))}
      {rows.length < MAX_RULES ? (
        <PillButton
          size="small"
          variant="secondary"
          icon={Plus}
          label="ルールを足す"
          onPress={add}
          style={styles.add}
        />
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          ルールは{MAX_RULES}件までです。
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.card,
    borderCurve: 'continuous',
    padding: Spacing.three,
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.field,
    borderCurve: 'continuous',
  },
  input: {
    flex: 1,
    minHeight: 44,
    paddingLeft: Spacing.three,
    paddingTop: 11,
    paddingBottom: 11,
    fontSize: 16,
    lineHeight: 22,
  },
  remove: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: {
    alignSelf: 'flex-start',
    marginTop: Spacing.one,
  },
});
