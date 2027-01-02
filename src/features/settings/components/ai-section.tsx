import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { AiChoiceCard } from '@/features/ai/components/ai-choice-card';
import { useAiAvailability } from '@/features/ai/generate';
import { useAiProvider } from '@/features/ai/provider';
import { describeStyle, useWritingStyle } from '@/features/ai/writing-style';
import { AutoSummaryCard } from '@/features/auto-summary/components/auto-summary-card';
import { useJournalFeatures } from '@/features/storage/use-journal-home';

import { NavRow } from './nav-row';

/** Which AI to use and, once there is one, how and when it writes. */
export function AiSection() {
  const router = useRouter();
  const ready = useAiAvailability() === 'available';
  const provider = useAiProvider();
  const style = useWritingStyle();
  const hasDiary = useJournalFeatures().diary;
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        AI
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        1日のまとめに使います。Claudeにすると、週のまとめにも使います。なくても日記は書けます。
      </ThemedText>
      <AiChoiceCard />
      {ready && (
        <>
          <NavRow
            label="文章の書き方"
            value={style && provider && describeStyle(style, provider)}
            onPress={() => router.push('/writing-style')}
          />
          {hasDiary && <AutoSummaryCard />}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
});
