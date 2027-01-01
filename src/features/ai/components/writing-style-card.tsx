import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { useAiProvider } from '../provider';
import {
  MAX_WISH_LENGTH,
  loadWritingStyle,
  saveWritingStyle,
  usableStyle,
  type Length,
  type Tone,
  type WritingStyle,
} from '../writing-style';

const TONES: [Tone | null, string][] = [
  [null, 'おまかせ'],
  ['polite', 'です・ます'],
  ['plain', 'だ・である'],
  ['casual', '話しことば'],
];
const LENGTHS: [Length | null, string][] = [
  ['short', '短め'],
  [null, 'ふつう'],
  ['long', 'くわしく'],
];

/** How the AI should write. Only offers what the chosen AI can follow. */
export function WritingStyleCard() {
  const theme = useTheme();
  const provider = useAiProvider();
  const [style, setStyle] = useState<WritingStyle | null>(null);

  useEffect(() => {
    void loadWritingStyle().then(setStyle);
  }, []);

  if (!style || !provider) return null;

  const change = (next: Partial<WritingStyle>) => {
    const changed = { ...style, ...next };
    setStyle(changed);
    void saveWritingStyle(changed);
  };

  const shown = usableStyle(style, provider);
  const canUse = <K extends 'tone' | 'length'>(key: K, value: WritingStyle[K]) =>
    usableStyle({ ...style, [key]: value }, provider)[key] === value;

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <Choice
        label="文体"
        options={TONES.filter(([tone]) => canUse('tone', tone))}
        selected={shown.tone}
        onSelect={(tone) => change({ tone })}
      />
      <Choice
        label="長さ"
        options={LENGTHS.filter(([length]) => canUse('length', length))}
        selected={shown.length}
        onSelect={(length) => change({ length })}
      />
      {provider === 'claude' ? (
        <View style={styles.choice}>
          <ThemedText type="smallBold">ほかの希望</ThemedText>
          <TextInput
            multiline
            textAlignVertical="top"
            value={style.wish}
            onChangeText={(wish) => change({ wish })}
            maxLength={MAX_WISH_LENGTH}
            placeholder="例: 自分のことは「ぼく」と書く。食べたものは必ず入れる。"
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel="文章の書き方の、ほかの希望"
            style={[styles.input, { color: theme.text, backgroundColor: theme.background }]}
          />
        </View>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          このiPhoneのAIは、選んだとおりに書かないこともあります。Claudeにすると、くわしい文章や話しことばも選べて、ほかの希望も言葉で頼めます。
        </ThemedText>
      )}
      <ThemedText type="small" themeColor="textSecondary">
        1日のまとめと、週のふりかえりの下書きに使います。「おまかせ」は、まとめが「だ・である」、下書きが「です・ます」です。
      </ThemedText>
    </View>
  );
}

function Choice<T extends string | null>({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string;
  options: [T, string][];
  selected: T;
  onSelect: (value: T) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.choice}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.chips}>
        {options.map(([value, text]) => {
          const checked = value === selected;
          return (
            <Pressable
              key={text}
              onPress={() => onSelect(value)}
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              accessibilityLabel={text}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: checked ? theme.text : theme.background },
                { opacity: pressed ? 0.7 : 1 },
              ]}>
              <ThemedText
                type="smallBold"
                style={{ color: checked ? theme.background : theme.textSecondary }}>
                {text}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.two,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  choice: {
    gap: Spacing.two,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    borderRadius: 999,
  },
  input: {
    minHeight: 88,
    padding: Spacing.three,
    borderRadius: Radius.sm,
    fontSize: 16,
  },
});
