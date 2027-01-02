import { ThemedText } from '@/components/themed-text';
import { FEELING_EMOJI, FEELING_LABELS, type Feeling } from '@/features/journal/feelings';

type FeelingEmojiProps = {
  feeling: Feeling;
  size?: number;
  /** Set it to the text's own when the emoji sits beside text. */
  lineHeight?: number;
};

/** A mood, wherever one is shown. */
export function FeelingEmoji({
  feeling,
  size = 18,
  lineHeight = Math.ceil(size * 1.3),
}: FeelingEmojiProps) {
  return (
    <ThemedText
      accessibilityLabel={`気分: ${FEELING_LABELS[feeling]}`}
      style={{ fontSize: size, lineHeight }}>
      {FEELING_EMOJI[feeling]}
    </ThemedText>
  );
}
