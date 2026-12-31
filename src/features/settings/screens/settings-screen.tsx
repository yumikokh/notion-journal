import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ScreenContainer } from '@/components/screen-container';
import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, Palettes, Spacing } from '@/constants/theme';
import { usePalette } from '@/features/settings/palette-context';
import { GoogleSection } from '@/features/calendar/components/google-section';
import { ReminderSection } from '@/features/notifications/components/reminder-section';
import { NotionSection } from '@/features/notion/components/notion-section';
import { AiSection } from '@/features/settings/components/ai-section';
import { DeviceSection } from '@/features/storage/components/device-section';
import { HabitsSection } from '@/features/storage/components/habits-section';
import { useJournalHome } from '@/features/storage/use-journal-home';
import { useTheme } from '@/hooks/use-theme';
import { isGoogleConfigured } from '@/lib/env';

export function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { palette } = usePalette();
  const home = useJournalHome();

  return (
    <ScreenContainer>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}>
        <ThemedText type="subtitle">設定</ThemedText>

        <View style={styles.section}>
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
            デザイン
          </ThemedText>
          <Pressable
            onPress={() => router.push('/design')}
            accessibilityRole="button"
            accessibilityLabel="デザインを選ぶ"
            style={({ pressed }) => [
              styles.navRow,
              { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.7 : 1 },
            ]}>
            <ThemedText>テーマ</ThemedText>
            <View style={styles.navValue}>
              <View style={[styles.paletteDot, { backgroundColor: theme.accent }]} />
              <ThemedText type="small" themeColor="textSecondary">
                {Palettes[palette].label}
              </ThemedText>
              <ChevronRight size={16} color={theme.textSecondary} strokeWidth={1.8} />
            </View>
          </Pressable>
        </View>

        <ReminderSection />

        {home === 'device' ? (
          <>
            <HabitsSection />
            <DeviceSection />
          </>
        ) : (
          <NotionSection />
        )}

        {isGoogleConfigured() && <GoogleSection />}

        <AiSection />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingVertical: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.four,
  },
  section: {
    gap: Spacing.two,
  },
  sectionLabel: {
    textTransform: 'uppercase',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  navValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  paletteDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
});
