import { StyleSheet, View } from 'react-native';

import { ChoiceChip } from '@/components/choice-chip';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { AiProvider } from '@/lib/ai-error';

import { sampleDay } from '../writing-samples';
import {
  LENGTHS,
  LENGTH_LABELS,
  TONES,
  TONE_LABELS,
  usableStyle,
  type Length,
  type Tone,
  type WritingStyle,
} from '../writing-style';

const TONE_OPTIONS: [Tone | null, string][] = [
  [null, 'おまかせ'],
  ...TONES.map((tone): [Tone, string] => [tone, TONE_LABELS[tone]]),
];
const [SHORT, LONG] = LENGTHS;
const LENGTH_OPTIONS: [Length | null, string][] = [
  [SHORT, LENGTH_LABELS[SHORT]],
  [null, 'ふつう'],
  [LONG, LENGTH_LABELS[LONG]],
];

type Props = {
  style: WritingStyle;
  provider: AiProvider;
  onChange: (next: Partial<WritingStyle>) => void;
};

/** Tone and length, with how a day would read. Only offers what the chosen AI can follow. */
export function StyleCard({ style, provider, onChange }: Props) {
  const theme = useTheme();
  const shown = usableStyle(style, provider);
  const canUse = <K extends 'tone' | 'length'>(key: K, value: WritingStyle[K]) =>
    usableStyle({ ...style, [key]: value }, provider)[key] === value;

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <Choice
        label="文体"
        options={TONE_OPTIONS.filter(([tone]) => canUse('tone', tone))}
        selected={shown.tone}
        onSelect={(tone) => onChange({ tone })}
      />
      <Choice
        label="長さ"
        options={LENGTH_OPTIONS.filter(([length]) => canUse('length', length))}
        selected={shown.length}
        onSelect={(length) => onChange({ length })}
      />
      <View style={[styles.sample, { backgroundColor: theme.background }]}>
        <ThemedText type="smallBold" themeColor="textSecondary">
          1日のまとめの例
        </ThemedText>
        <ThemedText type="small">{sampleDay(shown)}</ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {provider === 'claude'
          ? '1日のまとめと、週のまとめの両方に使います。「おまかせ」は「だ・である」です。'
          : 'このiPhoneのAIは、選んだとおりに書かないこともあります。Claudeにすると「話しことば」と「くわしく」も選べます。'}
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
  return (
    <View style={styles.choice}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.chips}>
        {options.map(([value, text]) => (
          <ChoiceChip
            key={text}
            label={text}
            selected={value === selected}
            onPress={() => onSelect(value)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.card,
    borderCurve: 'continuous',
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
  sample: {
    padding: Spacing.three,
    borderRadius: Radius.field,
    borderCurve: 'continuous',
    gap: Spacing.one,
  },
});
