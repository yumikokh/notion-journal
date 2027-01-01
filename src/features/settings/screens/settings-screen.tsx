import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenContainer } from '@/components/screen-container';
import { ThemedText } from '@/components/themed-text';
import { Palettes, Spacing } from '@/constants/theme';
import { usePalette } from '@/features/settings/palette-context';
import { GoogleSection } from '@/features/calendar/components/google-section';
import { ReminderSection } from '@/features/notifications/components/reminder-section';
import { NotionSection } from '@/features/notion/components/notion-section';
import { AiSection } from '@/features/settings/components/ai-section';
import { NavRow } from '@/features/settings/components/nav-row';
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
  const { bottom } = useSafeAreaInsets(); // includes the tab bar

  return (
    <ScreenContainer>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottom + Spacing.four }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}>
        <ThemedText type="subtitle">設定</ThemedText>

        <View style={styles.section}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            デザイン
          </ThemedText>
          <NavRow
            label="テーマ"
            value={Palettes[palette].label}
            marker={<View style={[styles.paletteDot, { backgroundColor: theme.accent }]} />}
            onPress={() => router.push('/design')}
          />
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
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    gap: Spacing.four,
  },
  section: {
    gap: Spacing.two,
  },
  paletteDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
});
