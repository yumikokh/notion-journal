import { ArrowUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FEELINGS, FEELING_LABELS, type Feeling } from '@/features/journal/feelings';
import { useFeelingColors } from '@/features/journal/use-feeling-colors';
import { useTheme } from '@/hooks/use-theme';

type ComposerProps = {
  /** False when the user's database has no mood column. */
  showFeelings: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  onSubmit: (post: { feeling: Feeling | null; text: string }) => void;
};

/**
 * One-line composer: a mood, a few words, or both. Sending clears it at
 * once — the post is already safe on the device by then.
 */
export function Composer({
  showFeelings,
  placeholder = 'いまの気分は？',
  autoFocus = false,
  onSubmit,
}: ComposerProps) {
  const theme = useTheme();
  const chipColor = useFeelingColors();
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  const [text, setText] = useState('');
  const ready = feeling !== null || text.trim() !== '';

  const submit = () => {
    if (!ready) return;
    onSubmit({ feeling, text: text.trim() });
    setFeeling(null);
    setText('');
  };

  return (
    <View style={[styles.root, { borderTopColor: theme.backgroundElement }]}>
      {showFeelings && (
        <View style={styles.feelings}>
          {FEELINGS.map((option) => {
            const selected = option === feeling;
            const chip = chipColor(option);
            return (
              <Pressable
                key={option}
                onPress={() => setFeeling(selected ? null : option)}
                accessibilityRole="button"
                accessibilityLabel={`気分 ${FEELING_LABELS[option]}`}
                accessibilityState={{ selected }}
                hitSlop={{ top: 6, bottom: 6 }}
                style={[
                  styles.feeling,
                  { backgroundColor: selected ? chip.background : theme.backgroundElement },
                ]}>
                <ThemedText
                  style={[
                    styles.feelingText,
                    { color: selected ? chip.text : theme.textSecondary },
                    selected && styles.feelingTextSelected,
                  ]}>
                  {option}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      )}
      <View style={styles.inputRow}>
        <TextInput
          multiline
          autoFocus={autoFocus}
          value={text}
          onChangeText={setText}
          placeholder={placeholder}
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel="投稿の本文"
          style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
        />
        <Pressable
          onPress={submit}
          disabled={!ready}
          accessibilityRole="button"
          accessibilityLabel="投稿する"
          accessibilityState={{ disabled: !ready }}
          style={({ pressed }) => [
            styles.send,
            {
              backgroundColor: ready ? theme.text : theme.backgroundSelected,
              opacity: pressed ? 0.7 : 1,
            },
          ]}>
          <ArrowUp size={20} color={theme.background} strokeWidth={2.5} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 8,
  },
  feelings: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 16,
  },
  feeling: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 5,
    borderRadius: 8,
  },
  feelingText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
  },
  feelingTextSelected: {
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 16,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 130,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 9,
    paddingBottom: 9,
    fontSize: 16,
    lineHeight: 22,
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
