import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { SubScreen } from '@/components/sub-screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { customPrompt, saveCustomPrompt } from '@/features/settings/prompt-storage';
import { useJournalFeatures } from '@/features/storage/use-journal-home';
import { useStoredValue } from '@/lib/stored-value';

import { DayPromptCard } from '../components/day-prompt-card';
import { RulesCard } from '../components/rules-card';
import { StyleCard } from '../components/style-card';
import { useAiProvider } from '../provider';
import { saveWritingStyle, useWritingStyle, type WritingStyle } from '../writing-style';

/** Everything about how the AI writes: tone, length, own rules, own instructions. */
export function WritingStyleScreen() {
  const provider = useAiProvider();
  const style = useWritingStyle();
  const prompt = useStoredValue(customPrompt);
  const hasDiary = useJournalFeatures().diary;

  if (!provider || !style || prompt === undefined) return <SubScreen>{null}</SubScreen>;

  const change = (next: Partial<WritingStyle>) => void saveWritingStyle({ ...style, ...next });
  return (
    <SubScreen>
      <ThemedText type="small" themeColor="textSecondary">
        {provider === 'claude' ? '1日のまとめと、週のまとめを' : '1日のまとめを'}
        、AIがどう書くかを決めます。
      </ThemedText>
      <Section title="文体と長さ">
        <StyleCard style={style} provider={provider} onChange={change} />
        {hasDiary && prompt !== null && (
          <ThemedText type="small" themeColor="textSecondary">
            いま1日のまとめには、いちばん下の「1日のまとめの指示」だけを使っています。
          </ThemedText>
        )}
      </Section>
      <Section title="自分のルール">
        <RulesCard
          initialRules={style.rules}
          provider={provider}
          onChange={(rules) => change({ rules })}
        />
      </Section>
      {hasDiary && (
        <Section title="1日のまとめの指示">
          <DayPromptCard
            initialPrompt={prompt ?? ''}
            onChange={(next) => void saveCustomPrompt(next)}
          />
        </Section>
      )}
    </SubScreen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
        {title}
      </ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
});
