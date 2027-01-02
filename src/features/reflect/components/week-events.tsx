import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { FeelingEmoji } from '@/features/journal/components/feeling-emoji';
import { FEELINGS, FEELING_LABELS } from '@/features/journal/feelings';
import { useTheme } from '@/hooks/use-theme';
import { weekdayOf } from '@/lib/date';

import { isWorthDigesting, type WeekDigest } from '../week-digest';
import { isHard, type WeekItem } from '../week-items';
import { Disclosure } from './disclosure';
import { Section } from './section';

type Written = Pick<WeekItem, 'date' | 'text'>;
type Props = { digest: WeekDigest | null; items: WeekItem[] };

/** What happened: by topic from the AI, or else in the words it was written. */
export function WeekEvents({ digest, items }: Props) {
  const theme = useTheme();
  if (items.length === 0) return null;
  const rows = digest ? topicRows(digest, items) : writtenRows(items);
  return (
    <Section title="できごと">
      {rows.map((row, index) => (
        <View
          key={index}
          style={index > 0 && [styles.line, { borderTopColor: theme.backgroundSelected }]}>
          {row}
        </View>
      ))}
    </Section>
  );
}

const keyOf = ({ date, text }: Written) => `${date} ${text}`;

function topicRows({ topics }: WeekDigest, items: WeekItem[]) {
  const told = new Set(topics.flatMap((topic) => topic.items.map(keyOf)));
  // Written since, or passed over by the AI. Either way it isn't to vanish.
  const rest = items.filter((item) => !isHard(item) && !told.has(keyOf(item)));
  const hard = items.filter(isHard);
  const rows = topics.map(({ title, text, items: sources }) => (
    <Disclosure
      key={title}
      summary={
        <>
          <ThemedText style={styles.title} themeColor="textSecondary">
            {title}
          </ThemedText>
          <ThemedText style={styles.text}>{text}</ThemedText>
        </>
      }>
      <WrittenList items={sources} inset />
    </Disclosure>
  ));
  if (rest.length > 0) {
    rows.push(
      <Disclosure
        key="rest"
        summary={
          <ThemedText style={styles.title} themeColor="textSecondary">
            そのほか {rest.length}件
          </ThemedText>
        }>
        <WrittenList items={rest} inset />
      </Disclosure>,
    );
  }
  if (hard.length > 0) {
    rows.push(<OwnWords key="hard" title="しんどかった日（書いたまま）" items={hard} />);
  }
  return rows;
}

function writtenRows(items: WeekItem[]) {
  const hasMoods = items.some(({ feeling }) => feeling !== null);
  if (!hasMoods || !isWorthDigesting(items)) {
    return [<OwnWords key="all" title="書いたこと" items={items} />];
  }
  return [...FEELINGS, null].flatMap((feeling) => {
    const group = items.filter((item) => item.feeling === feeling);
    if (group.length === 0) return [];
    const title = feeling ? FEELING_LABELS[feeling] : '気分をつけていないもの';
    return [
      <OwnWords
        key={title}
        title={title}
        emoji={feeling && <FeelingEmoji feeling={feeling} size={15} />}
        items={group}
      />,
    ];
  });
}

function OwnWords({
  title,
  emoji,
  items,
}: {
  title: string;
  emoji?: React.ReactNode;
  items: Written[];
}) {
  return (
    <View style={styles.own}>
      <View style={styles.heading}>
        {emoji}
        <ThemedText style={styles.title} themeColor="textSecondary">
          {title}
        </ThemedText>
      </View>
      <WrittenList items={items} />
    </View>
  );
}

function WrittenList({ items, inset = false }: { items: Written[]; inset?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.list, inset && [styles.inset, { backgroundColor: theme.background }]]}>
      {items.map(({ date, text }, index) => (
        <View key={index} style={styles.item}>
          <ThemedText style={styles.weekday} themeColor="textSecondary">
            {weekdayOf(date)}
          </ThemedText>
          <ThemedText style={styles.words} selectable>
            {text}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    borderTopWidth: 1,
  },
  title: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  text: {
    fontSize: 16,
    lineHeight: 26,
  },
  own: {
    paddingVertical: 12,
    gap: 6,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  list: {
    gap: 8,
  },
  inset: {
    padding: 12,
    marginBottom: 12,
    borderRadius: Radius.field,
    borderCurve: 'continuous',
  },
  item: {
    flexDirection: 'row',
    gap: 8,
  },
  weekday: {
    width: 20,
    fontSize: 14,
    lineHeight: 23,
  },
  words: {
    flex: 1,
    fontSize: 15,
    lineHeight: 23,
  },
});
