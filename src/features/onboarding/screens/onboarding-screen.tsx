import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/themed-view';
import { useNotionCredentials } from '@/features/notion/use-notion-connection';

import { ChooseDatabase } from '../components/choose-database';
import { Welcome } from '../components/welcome';

/**
 * Shown until there is a journal to write to. The step follows from what is
 * already set up, so quitting halfway (or reinstalling, which keeps the
 * Keychain) picks up in the right place.
 */
export function OnboardingScreen() {
  const { bottom } = useSafeAreaInsets();
  const connected = Boolean(useNotionCredentials());
  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}>
          {connected ? <ChooseDatabase /> : <Welcome />}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 28,
    paddingTop: 24,
  },
});
