import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/themed-view';

type ScreenContainerProps = {
  children: ReactNode;
};

/**
 * Shared screen shell: themed background, clear of the status bar. Content
 * runs on behind the glass tab bar; scrolled to its end, it has to clear it.
 * Side padding is the content's too, so that a drag in the margin scrolls.
 */
export function ScreenContainer({ children }: ScreenContainerProps) {
  return (
    <ThemedView style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>{children}</SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
});
