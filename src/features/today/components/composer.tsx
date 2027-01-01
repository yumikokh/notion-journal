import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { ArrowUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FEELINGS, FEELING_LABELS, type Feeling } from '@/features/journal/feelings';
import { useFeelingColors } from '@/features/journal/use-feeling-colors';
import { useSoftFill, useTheme } from '@/hooks/use-theme';

/** Liquid glass needs iOS 26+; older systems get solid-color fallbacks. */
const glassOk = isLiquidGlassAvailable();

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
  const softFill = useSoftFill();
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
    <GlassView
      glassEffectStyle="regular"
      style={[styles.panel, !glassOk && { backgroundColor: theme.backgroundElement }]}>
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
                hitSlop={{ top: 6, bottom: 3 }}
                style={[
                  styles.feeling,
                  // The ring, because a gray mood alone looks switched off.
                  selected
                    ? { backgroundColor: chip.background, borderColor: chip.text }
                    : { backgroundColor: softFill },
                ]}>
                <ThemedText
                  numberOfLines={1}
                  style={[
                    styles.feelingText,
                    { color: selected ? chip.text : theme.text },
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
          style={[styles.input, { color: theme.text }]}
        />
        <Pressable
          onPress={submit}
          disabled={!ready}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="投稿する"
          accessibilityState={{ disabled: !ready }}
          style={({ pressed }) => [
            styles.send,
            {
              backgroundColor: ready ? theme.text : softFill,
              opacity: pressed ? 0.7 : 1,
            },
          ]}>
          <ArrowUp
            size={20}
            color={ready ? theme.background : theme.textSecondary}
            strokeWidth={2.5}
          />
        </Pressable>
      </View>
    </GlassView>
  );
}

const styles = StyleSheet.create({
  panel: {
    marginHorizontal: 12,
    marginBottom: 8,
    padding: 8,
    gap: 6,
    borderRadius: 28,
    borderCurve: 'continuous',
  },
  feelings: {
    flexDirection: 'row',
    gap: 6,
  },
  feeling: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: 'transparent',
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
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 130,
    paddingHorizontal: 12,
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
